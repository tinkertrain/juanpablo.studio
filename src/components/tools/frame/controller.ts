import {
  DEFAULTS,
  FIELDS,
  STORAGE_KEY,
  applicableFields,
  fromQuery,
  hintFor,
  labelFor,
  toQuery,
  type FrameInputs,
  type NumericKey,
  type Toggle,
} from '../../../utils/frame/inputs';
import { formatInput, formatLength, formatThin, parseInput, type Kind, type Unit } from '../../../utils/frame/units';
import { computePlan, type FramePlan } from '../../../utils/frame/plan';
import { matWindow, suggestBorders } from '../../../utils/frame/mat';
import type { Message } from '../../../utils/frame/checks';
import { renderMessages, renderSummary } from './guide/summary';
import { renderMatSection } from './guide/mat';
import { renderLayouts, renderSteps } from './guide/cutting';
import { renderRebate } from './guide/rebate';
import { renderAssembly, renderLeftovers } from './guide/finish';
import { renderParts } from './guide/parts';
import { frame3D } from './three/lazy';

type Choice = 'unit' | 'mode' | 'profile' | 'borderMode' | 'standardSizes';

const CHOICES: readonly Choice[] = ['unit', 'mode', 'profile', 'borderMode', 'standardSizes'];
const TOGGLES: readonly Toggle[] = ['bottomWeight', 'snap', 'glass'];

const SECTIONS: ReadonlyArray<[string, (plan: FramePlan) => string]> = [
  ['summary', renderSummary],
  ['mat', renderMatSection],
  ['layouts', renderLayouts],
  ['steps', renderSteps],
  ['rebate', renderRebate],
  ['assembly', renderAssembly],
  ['leftovers', renderLeftovers],
];

const BORDERS: readonly NumericKey[] = ['borderTop', 'borderSide', 'borderBottom'];
const bordersOf = (i: FrameInputs) => BORDERS.map((key) => i[key]).join();

/** Wait after the last change before writing the URL and storage. */
const SAVE_DELAY = 300;
const ANNOUNCE_DELAY = 700;

const NAMES: Record<string, string> = {
  panel: 'Panel',
  mat: 'Art on paper with passepartout',
  slat: 'flat slat',
  moulding: 'rebated moulding',
};

const unitText = (kind: Kind, unit: Unit) => (unit === 'in' ? 'in' : kind === 'length' ? 'cm' : 'mm');

function savedQuery(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** The guide shows the stack message under the cross-section, so the top list leaves it out. */
const withoutStack = (plan: FramePlan) => plan.messages.filter((m) => m !== plan.stack.message);

function store(query: string) {
  try {
    localStorage.setItem(STORAGE_KEY, query);
  } catch {
    // Storage can be blocked or full. The URL still holds the state.
  }
}

function loadState(): FrameInputs {
  const params = new URLSearchParams(location.search);
  if (Object.keys(DEFAULTS).some((key) => params.has(key))) return fromQuery(params);
  const saved = savedQuery();
  return saved === null ? { ...DEFAULTS } : fromQuery(new URLSearchParams(saved));
}

/** Wires the frame form to the guide and returns a cleanup that saves any pending change and removes every listener. */
export function initFrameTool(root: HTMLElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const state = loadState();
  const unparsed = new Set<NumericKey>();
  const path = location.pathname;
  let pending = 0;
  let seeded = bordersOf(DEFAULTS);

  const form = root.querySelector<HTMLFormElement>('form')!;
  const inputs = Array.from(root.querySelectorAll<HTMLInputElement>('input[data-field]'));
  const keyOf = (input: HTMLInputElement) => input.dataset.field as NumericKey;
  const errorOf = new Map(
    inputs.map((input) => [input, root.querySelector<HTMLElement>(`[data-error="${keyOf(input)}"]`)!]),
  );
  const messages = root.querySelector<HTMLElement>('#frame-messages')!;
  const announcer = root.querySelector<HTMLElement>('[data-announce]');
  let announceTimer = 0;
  const output = root.querySelector<HTMLElement>('[data-output]')!;
  const printLine = root.querySelector<HTMLElement>('[data-print]');
  const parts = root.querySelector<HTMLElement>('[data-parts]')!;
  const partsFigs = parts.querySelector<HTMLElement>('[data-parts-figs]')!;
  const sections = SECTIONS.map(([name, render]) => ({
    el: root.querySelector<HTMLElement>(`[data-out="${name}"]`)!,
    render,
  }));
  let result = computePlan(state);
  let lastPlan = result.ok ? result.plan : null;
  const view3d = frame3D(root, () => lastPlan);

  const isShown = (el: Element) => !el.closest('[hidden]');
  const unparsedShown = () => inputs.filter((input) => unparsed.has(keyOf(input)) && isShown(input)).map(keyOf);

  function writeInputs() {
    for (const input of inputs) {
      const key = keyOf(input);
      if (!unparsed.has(key)) input.value = formatInput(state[key], state.unit, FIELDS[key].kind);
    }
  }

  function writeChoices() {
    form.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((radio) => {
      radio.checked = state[radio.name as Choice] === radio.value;
    });
    form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => {
      box.checked = state[box.name as Toggle];
    });
  }

  function writeLabels() {
    root.querySelectorAll<HTMLElement>('[data-unit]').forEach((el) => {
      el.textContent = unitText(el.dataset.unit as Kind, state.unit);
    });
    for (const input of inputs) input.inputMode = state.unit === 'in' ? 'text' : 'decimal';
    root.querySelectorAll<HTMLElement>('[data-label]').forEach((el) => {
      el.textContent = labelFor(el.dataset.label as NumericKey, state.profile);
    });
    root.querySelectorAll<HTMLElement>('[data-hint]').forEach((el) => {
      el.textContent = hintFor(el.dataset.hint as NumericKey, state.profile);
    });
  }

  function writeVisibility() {
    const applies = new Set(applicableFields(state));
    for (const input of inputs) input.closest<HTMLElement>('.field')!.hidden = !applies.has(keyOf(input));
    root.querySelectorAll<HTMLElement>('[data-group]').forEach((el) => {
      const fields = Array.from(el.querySelectorAll<HTMLInputElement>('input[data-field]'));
      el.hidden = !fields.some((input) => applies.has(keyOf(input)));
    });
    const active = new Set<string>([state.borderMode, ...(state.snap ? ['snap'] : [])]);
    root.querySelectorAll<HTMLElement>('[data-only]').forEach((el) => {
      el.hidden = !active.has(el.dataset.only!);
    });
  }

  function writePrintLine() {
    if (!printLine) return;
    const values = inputs.filter(isShown).map((input) => {
      const key = keyOf(input);
      const format = FIELDS[key].kind === 'length' ? formatLength : formatThin;
      return `${labelFor(key, state.profile)} ${format(state[key], state.unit)}`;
    });
    const noGlass = state.mode === 'mat' && !state.glass ? ' without glass' : '';
    printLine.textContent = `${NAMES[state.mode]}${noGlass}, ${NAMES[state.profile]}. ${values.join(', ')}.`;
  }

  function showMessages() {
    const notes: Message[] = unparsedShown().map((field) => ({
      level: 'error',
      field,
      text: state.unit === 'in' ? 'Enter a number, such as 14 1/2 or 14.5.' : 'Enter a number, such as 30.5.',
    }));
    const found = result.ok ? withoutStack(result.plan) : result.errors;
    const all = [...notes, ...found].map((m) =>
      m.level === 'error' && m.field ? { ...m, text: `<strong>${labelFor(m.field, state.profile)}.</strong> ${m.text}` } : m,
    );
    const html = renderMessages(all);
    if (messages.innerHTML !== html) messages.innerHTML = html;
    announce(all.filter((m) => m.level === 'error').length);

    const fieldErrors = new Map<NumericKey, string[]>();
    for (const m of [...notes, ...found]) {
      if (m.level === 'error' && m.field) fieldErrors.set(m.field, [...(fieldErrors.get(m.field) ?? []), m.text]);
    }
    for (const input of inputs) {
      const texts = fieldErrors.get(keyOf(input));
      const error = errorOf.get(input)!;
      error.textContent = texts ? texts.join(' ') : '';
      error.hidden = !texts;
      const hint = `${input.id}-hint`;
      if (texts) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', `${error.id} ${hint}`);
      } else {
        input.removeAttribute('aria-invalid');
        input.setAttribute('aria-describedby', hint);
      }
    }
  }

  /**
   * One short sentence once typing pauses. Announcing the results themselves
   * would read the whole summary, and its interim errors, on every keystroke.
   */
  function announce(errors: number) {
    if (!('ready' in root.dataset)) return; // nothing to announce on page load
    clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      if (!announcer) return;
      announcer.textContent = errors
        ? `${errors} ${errors === 1 ? 'problem' : 'problems'} to fix.`
        : 'Results updated.';
    }, ANNOUNCE_DELAY);
  }

  function showOutput() {
    output.hidden = !result.ok || unparsedShown().length > 0;
    parts.hidden = output.hidden && !lastPlan;
    parts.toggleAttribute('data-stale', output.hidden && !!lastPlan);
  }

  function render() {
    result = computePlan(state);
    if (result.ok) {
      lastPlan = result.plan;
      partsFigs.innerHTML = renderParts(result.plan);
      view3d.update(result.plan);
    }
    showOutput();
    if (result.ok) {
      for (const { el, render: html } of sections) {
        el.innerHTML = html(result.plan);
        el.hidden = el.innerHTML === '';
      }
    }
    showMessages();
    writePrintLine();
  }

  function syncUrl(): string {
    const query = toQuery(state);
    if (location.pathname === path) {
      history.replaceState(history.state, '', `${path}?${query}${location.hash}`);
    }
    return query;
  }

  function persist() {
    clearTimeout(pending);
    pending = 0;
    store(syncUrl());
  }

  function flush() {
    if (pending) persist();
  }

  function update() {
    render();
    clearTimeout(pending);
    pending = window.setTimeout(persist, SAVE_DELAY);
  }

  /** Manual borders count as edited unless they still hold the defaults or the suggestion last copied into them. */
  function bordersEdited() {
    const now = bordersOf(state);
    return BORDERS.some((key) => unparsed.has(key)) || (now !== bordersOf(DEFAULTS) && now !== seeded);
  }

  function copySuggestedBorders() {
    const suggested = suggestBorders(
      matWindow({ w: state.artW, h: state.artH }, state.matOverlap),
      state.bottomWeight,
    );
    state.borderTop = suggested.top;
    state.borderSide = suggested.side;
    state.borderBottom = suggested.bottom;
    seeded = bordersOf(state);
    for (const input of inputs) {
      const key = keyOf(input);
      if (BORDERS.includes(key)) input.value = formatInput(state[key], state.unit, FIELDS[key].kind);
    }
  }

  form.addEventListener('submit', (e) => e.preventDefault(), { signal });
  window.addEventListener('pagehide', flush, { signal });

  form.addEventListener(
    'input',
    (e) => {
      const input = e.target;
      if (!(input instanceof HTMLInputElement) || !input.dataset.field) return;
      const key = keyOf(input);
      const mm = parseInput(input.value, state.unit, FIELDS[key].kind);
      if (mm === null) {
        unparsed.add(key);
        showOutput();
        showMessages();
        return;
      }
      unparsed.delete(key);
      state[key] = mm;
      update();
    },
    { signal },
  );

  form.addEventListener(
    'change',
    (e) => {
      const input = e.target;
      if (!(input instanceof HTMLInputElement)) return;
      if (input.type === 'radio' && CHOICES.includes(input.name as Choice)) {
        const name = input.name as Choice;
        (state as unknown as Record<Choice, string>)[name] = input.value;
        if (name === 'unit') writeInputs();
        if (name === 'borderMode' && input.value === 'manual' && !bordersEdited()) copySuggestedBorders();
        writeLabels();
        writeVisibility();
        update();
      } else if (input.type === 'checkbox' && TOGGLES.includes(input.name as Toggle)) {
        state[input.name as Toggle] = input.checked;
        writeVisibility();
        update();
      }
    },
    { signal },
  );

  writeInputs();
  writeChoices();
  writeLabels();
  writeVisibility();
  render();
  syncUrl();
  root.dataset.ready = '';

  return () => {
    flush();
    clearTimeout(announceTimer);
    controller.abort();
    view3d.dispose();
  };
}
