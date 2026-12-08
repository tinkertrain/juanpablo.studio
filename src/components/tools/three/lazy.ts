/**
 * Wires a tool's "View in 3D" button. three.js loads on the first click,
 * never before. `load` returns null when WebGL is missing, in which case the
 * viewer has already shown its fallback inside the panel.
 *
 * Call `dispose` on `astro:before-swap`, so a client-side navigation away
 * frees the WebGL context and stops any render loop.
 */
export function viewerToggle<V extends { dispose(): void }>(
  root: HTMLElement,
  load: (panel: HTMLElement) => Promise<V | null>,
  canOpen: () => boolean = () => true,
) {
  const button = root.querySelector<HTMLButtonElement>('[data-view-3d]');
  const panel = root.querySelector<HTMLElement>('[data-viewer]');
  const loadError = root.querySelector<HTMLElement>('[data-load-error]');
  const events = new AbortController();
  let viewer: V | null = null;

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
    if (!button || !panel || !canOpen()) return;
    button.disabled = true;
    if (loadError) loadError.hidden = true;
    try {
      panel.hidden = false;
      const opened = await load(panel);
      if (events.signal.aborted) {
        opened?.dispose();
        return;
      }
      viewer = opened;
      setOpen(true);
    } catch (error) {
      close();
      if (loadError) loadError.hidden = false;
      console.error(error);
    } finally {
      button.disabled = false;
    }
  }

  button?.addEventListener('click', () => (panel?.hidden ? open() : close()), {
    signal: events.signal,
  });

  return {
    viewer: () => viewer,
    dispose() {
      events.abort();
      close();
    },
  };
}
