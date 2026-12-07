import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  TOUCH,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { FramePlan } from '../../../../utils/frame/plan';
import { buildFrameModel, createMaterials, DEFAULT_PALETTE, type FrameModel, type Palette } from './model';

export interface FrameViewer {
  update(plan: FramePlan): void;
  dispose(): void;
}

/** From the front, to the right and a little above, so the art shows and the layers fan out to the right. */
const VIEW = new Vector3(1, 0.6, 0.85).normalize();
const FOV = 30;
/** Distance in px from a layer's corner up to its label. */
const LIFT = 10;
/** A rebuild that changes the model's size by more than this fits the camera again. */
const REFIT = 0.15;
const NUDGE_MS = 1500;
/** Waits for typing to settle, so "7" on the way to "70" does not refit the camera. */
const REFIT_MS = 400;

const VARS: Record<keyof Palette, string> = {
  wood: '--wood',
  woodEdge: '--wood-edge',
  panel: '--panel',
  steel: '--steel',
  tape: '--tape',
  ink: '--ink',
  muted: '--muted',
  paper: '--titanium-white',
};

/** Resolves the drawing color roles, which are often color-mix(), to colors three can use. */
function readPalette(el: HTMLElement): Palette {
  const probe = document.createElement('span');
  probe.hidden = true;
  el.append(probe);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const palette = { ...DEFAULT_PALETTE };
  for (const key of Object.keys(VARS) as (keyof Palette)[]) {
    probe.style.color = `var(${VARS[key]})`;
    const css = getComputedStyle(probe).color;
    if (!ctx || !css) continue;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    palette[key] = new Color().setRGB(r / 255, g / 255, b / 255, 'srgb');
  }
  probe.remove();
  return palette;
}

function hasWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** Shows the frame in 3D inside root, or the fallback sentence when WebGL is missing. */
export function openFrameViewer(root: HTMLElement, plan: FramePlan): FrameViewer | null {
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const labelBox = root.querySelector<HTMLElement>('[data-labels]')!;
  const nudgeBox = root.querySelector<HTMLElement>('[data-nudge]')!;
  const slider = root.querySelector<HTMLInputElement>('[data-explode]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const fallback = root.querySelector<HTMLElement>('[data-fallback]')!;
  const order = root.querySelector<HTMLElement>('[data-order]')!;

  const show = (supported: boolean) => {
    for (const el of Array.from(root.children) as HTMLElement[]) el.hidden = supported === (el === fallback);
  };
  let renderer: WebGLRenderer;
  try {
    if (!hasWebGL()) throw new Error('No WebGL');
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    show(false);
    return null;
  }
  show(true);

  const events = new AbortController();
  const { signal } = events;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  stage.prepend(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;

  const camera = new PerspectiveCamera(FOV, 4 / 3, 5, 50000);
  scene.add(camera);
  scene.add(new HemisphereLight(0xffffff, 0x6a6458, 0.5));
  const sun = new DirectionalLight(0xffffff, 1.3);
  sun.position.set(-0.6, 1, 0.4);
  camera.add(sun);

  const materials = createMaterials();
  const colorize = () => materials.colorize(readPalette(root));
  colorize();

  const mod = /^(Mac|iPhone|iPad)/.test(navigator.platform) ? '\u2318' : 'Ctrl';
  for (const el of root.querySelectorAll('[data-mod]')) el.textContent = mod;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.zoomToCursor = true;
  controls.touches = { ONE: null, TWO: TOUCH.DOLLY_ROTATE };
  // OrbitControls sets touch-action: none, which would trap a phone's scroll on the canvas.
  canvas.style.touchAction = 'pan-y';

  let model: FrameModel | null = null;
  let labels: HTMLElement[] = [];
  let fitted = 0;
  let refitTimer = 0;
  let frameRequest = 0;
  const amount = () => Number(slider.value);

  function draw() {
    frameRequest = 0;
    controls.update();
    renderer.render(scene, camera);
    placeLabels();
  }

  function requestDraw() {
    if (!frameRequest) frameRequest = requestAnimationFrame(draw);
  }

  const point = new Vector3();
  function placeLabels() {
    if (!model) return;
    const t = amount();
    const opacity = Math.min(1, Math.max(0, (t - 0.3) / 0.25));
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const placed: Array<[number, number, number, number]> = [];
    const hits = (x0: number, y0: number, x1: number, y1: number) =>
      placed.some(([a0, b0, a1, b1]) => x0 < a1 + 4 && x1 + 4 > a0 && y0 < b1 + 2 && y1 + 2 > b0);
    model.layers.forEach((layer, k) => {
      const el = labels[k];
      el.style.opacity = String(opacity);
      if (!opacity) return;
      layer.object.localToWorld(point.copy(layer.anchor)).project(camera);
      const x = ((point.x + 1) / 2) * w;
      const y = ((1 - point.y) / 2) * h;
      const lw = el.offsetWidth;
      const lh = el.offsetHeight;
      let lift = LIFT;
      while (hits(x, y - lift - lh, x + lw, y - lift) && lift < h) lift += lh + 2;
      const fits = x >= 0 && x + lw <= w && y - lift - lh >= 0 && y <= h;
      el.style.visibility = fits ? 'visible' : 'hidden';
      if (!fits) return;
      placed.push([x, y - lift - lh, x + lw, y - lift]);
      el.style.setProperty('--lift', `${lift}px`);
      el.style.transform = `translate(${x}px, ${y - lift - lh}px)`;
    });
  }

  const distanceFor = (radius: number) => (0.95 * radius) / Math.sin(((FOV / 2) * Math.PI) / 180);

  /** Frames the whole model, at its full separation, from direction. */
  function fit(direction: Vector3) {
    if (!model) return;
    fitted = model.radius;
    const distance = distanceFor(fitted);
    controls.minDistance = fitted * 0.2;
    controls.maxDistance = distance * 3;
    controls.target.set(0, 0, 0);
    camera.position.copy(direction).normalize().multiplyScalar(distance);
    controls.update();
  }

  function build(next: FramePlan) {
    const old = model;
    model = buildFrameModel(next, materials);
    model.explode(amount());
    scene.add(model.root);
    if (old) {
      scene.remove(old.root);
      old.dispose();
    }
    canvas.setAttribute('aria-label', model.description);
    order.textContent = `From the front: ${model.layers.map((layer) => layer.name).join(', ')}.`;
    labelBox.replaceChildren(
      ...model.layers.map((layer) => {
        const el = document.createElement('span');
        el.textContent = layer.name;
        return el;
      }),
    );
    labels = Array.from(labelBox.children) as HTMLElement[];
    clearTimeout(refitTimer);
    if (!fitted) fit(VIEW);
    else refitTimer = window.setTimeout(refit, REFIT_MS);
  }

  /** Fits a model that grew or shrank a lot, keeping the angle it is seen from. */
  function refit() {
    if (!model || Math.abs(model.radius / fitted - 1) <= REFIT) return;
    fit(camera.position.clone().sub(controls.target));
    requestDraw();
  }

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestDraw();
  }

  const nudged = new Set<string>();
  let nudgeTimer = 0;
  /** Briefly overlays a gesture hint, once per kind, without stopping the scroll that caused it. */
  function nudge(text: string) {
    if (nudged.has(text)) return;
    nudged.add(text);
    nudgeBox.textContent = text;
    nudgeBox.dataset.shown = '';
    clearTimeout(nudgeTimer);
    nudgeTimer = window.setTimeout(() => delete nudgeBox.dataset.shown, NUDGE_MS);
  }

  build(plan);
  resize();

  controls.addEventListener('change', requestDraw);
  // Captured on the stage so a plain wheel never reaches OrbitControls and the page scrolls instead.
  stage.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) return;
      event.stopPropagation();
      nudge(`Use ${mod} + scroll to zoom`);
    },
    { capture: true, passive: true, signal },
  );
  let touching = 0;
  let mostTouching = 0;
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType !== 'touch') return;
      touching++;
      mostTouching = Math.max(mostTouching, touching);
    },
    { signal },
  );
  const lift = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' || !touching) return;
    if (--touching) return;
    if (mostTouching === 1) nudge('Use two fingers to move the frame');
    mostTouching = 0;
  };
  canvas.addEventListener('pointerup', lift, { signal });
  canvas.addEventListener('pointercancel', lift, { signal });
  canvas.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    },
    { passive: false, signal },
  );
  slider.addEventListener(
    'input',
    () => {
      model?.explode(amount());
      requestDraw();
    },
    { signal },
  );
  reset.addEventListener('click', () => fit(VIEW), { signal });

  const sizes = new ResizeObserver(resize);
  sizes.observe(stage);
  const theme = new MutationObserver(() => {
    colorize();
    requestDraw();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    update(next) {
      build(next);
      requestDraw();
    },
    dispose() {
      cancelAnimationFrame(frameRequest);
      clearTimeout(nudgeTimer);
      clearTimeout(refitTimer);
      delete nudgeBox.dataset.shown;
      events.abort();
      sizes.disconnect();
      theme.disconnect();
      controls.removeEventListener('change', requestDraw);
      controls.dispose();
      model?.dispose();
      materials.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelBox.replaceChildren();
      order.textContent = '';
    },
  };
}
