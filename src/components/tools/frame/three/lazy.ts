import type { FramePlan } from '../../../../utils/frame/plan';
import type { FrameViewer } from './viewer';

/** Wires the "View in 3D" button. three.js loads on the first click, never before. */
export function frame3D(root: HTMLElement, latestPlan: () => FramePlan | null) {
  const button = root.querySelector<HTMLButtonElement>('[data-view-3d]');
  const panel = root.querySelector<HTMLElement>('[data-frame-3d]');
  const loadError = root.querySelector<HTMLElement>('[data-load-error]');
  const events = new AbortController();
  let viewer: FrameViewer | null = null;

  function setOpen(open: boolean) {
    if (panel) panel.hidden = !open;
    if (button) {
      button.textContent = open ? 'Hide 3D view' : 'View in 3D';
      button.setAttribute('aria-expanded', String(open));
    }
  }

  function close() {
    viewer?.dispose();
    viewer = null;
    setOpen(false);
  }

  async function open() {
    const plan = latestPlan();
    if (!button || !panel || !plan) return;
    button.disabled = true;
    if (loadError) loadError.hidden = true;
    try {
      const { openFrameViewer } = await import('./viewer');
      if (events.signal.aborted) return;
      panel.hidden = false;
      viewer = openFrameViewer(panel, latestPlan() ?? plan);
      setOpen(true);
    } catch (error) {
      close();
      if (loadError) loadError.hidden = false;
      console.error(error);
    } finally {
      button.disabled = false;
    }
  }

  button?.addEventListener('click', () => (panel?.hidden ? open() : close()), { signal: events.signal });

  return {
    update(plan: FramePlan) {
      viewer?.update(plan);
    },
    dispose() {
      events.abort();
      close();
    },
  };
}
