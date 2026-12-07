import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PMREMGenerator,
  PerspectiveCamera,
  Raycaster,
  Scene,
  TOUCH,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { FramePlan } from '../../../../utils/frame/plan';
import {
  buildFrameModel,
  createMaterials,
  DEFAULT_PALETTE,
  fitDistance,
  type FrameModel,
  type Layer,
  type Palette,
} from './model';

export interface FrameViewer {
  update(plan: FramePlan): void;
  dispose(): void;
}

/** From the front, to the right and a little above, so the art shows and the layers fan out to the right. */
const VIEW = new Vector3(1, 0.6, 0.85).normalize();
const FOV = 30;
/** A rebuild that changes the model's size by more than this fits the camera again. */
const REFIT = 0.15;
const NUDGE_MS = 1500;
/** Waits for typing to settle, so "7" on the way to "70" does not refit the camera. */
const REFIT_MS = 400;
const PAD = 6;
const GAP = 3;
/** Pixels kept clear between the fitted model and each edge of the stage. */
const MARGIN = 12;
const SVG = 'http://www.w3.org/2000/svg';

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

/** Pixels the model moves away from a label column of this width, in a stage this wide. */
const labelShift = (labelWidth: number, stageWidth: number) => Math.min((labelWidth + PAD) / 2, stageWidth * 0.15);

type Point = { x: number; y: number };

/** Whether segments pq and rs cross, not counting a shared end. */
function crosses(p: Point, q: Point, r: Point, s: Point): boolean {
  const turn = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return turn(p, q, r) * turn(p, q, s) < 0 && turn(r, s, p) * turn(r, s, q) < 0;
}

/** Longest side, in pixels, a chosen picture is scaled down to before it becomes a texture. */
const PICTURE_PX = 2048;

/** Decodes an image file in the browser and scales it down to fit PICTURE_PX. */
async function readPicture(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PICTURE_PX / Math.max(bitmap.width, bitmap.height));
  const image = document.createElement('canvas');
  image.width = Math.max(1, Math.round(bitmap.width * scale));
  image.height = Math.max(1, Math.round(bitmap.height * scale));
  image.getContext('2d')!.drawImage(bitmap, 0, 0, image.width, image.height);
  bitmap.close();
  return image;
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
  const cutBox = root.querySelector<HTMLInputElement>('[data-cut]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const fallback = root.querySelector<HTMLElement>('[data-fallback]')!;
  const order = root.querySelector<HTMLElement>('[data-order]')!;
  const pictureInput = root.querySelector<HTMLInputElement>('[data-picture]')!;
  const pickLabel = root.querySelector<HTMLElement>('[data-pick-label]')!;
  const sample = root.querySelector<HTMLButtonElement>('[data-sample]')!;
  const pictureError = root.querySelector<HTMLElement>('[data-picture-error]')!;

  const show = (supported: boolean) => {
    for (const el of Array.from(root.children) as HTMLElement[]) el.hidden = supported === (el === fallback);
  };
  let renderer: WebGLRenderer;
  try {
    if (!hasWebGL()) throw new Error('No WebGL');
    renderer = new WebGLRenderer({ antialias: true, alpha: true, stencil: true });
  } catch {
    show(false);
    return null;
  }
  show(true);

  const events = new AbortController();
  const { signal } = events;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.localClippingEnabled = true;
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
  let tags: Array<{ el: HTMLElement; line: SVGLineElement; dot: SVGCircleElement }> = [];
  let side = 1;
  let fitted = 0;
  let refitTimer = 0;
  let frameRequest = 0;
  const amount = () => Number(slider.value);

  /** Pixels the model is moved away from the label column, so the labels cover less of it. */
  let shift = 0;
  function draw() {
    frameRequest = 0;
    controls.update();
    if (shift) camera.setViewOffset(stage.clientWidth, stage.clientHeight, shift, 0, stage.clientWidth, stage.clientHeight);
    else camera.clearViewOffset();
    renderer.render(scene, camera);
    const wanted = placeLabels();
    if (Math.abs(wanted - shift) > 0.5) {
      shift = wanted;
      requestDraw();
    }
  }

  function requestDraw() {
    if (!frameRequest) frameRequest = requestAnimationFrame(draw);
  }

  const point = new Vector3();
  const toScreen = (world: Vector3, w: number, h: number) => {
    point.copy(world).project(camera);
    return { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * h, ahead: point.z < 1 };
  };
  const cutAway = (p: Vector3) => !!model && cutBox.checked && p.x > model.corner.x + 0.5 && p.y > model.corner.y + 0.5;

  const ray = new Raycaster();
  let solids: Mesh[] = [];
  const owner = new Map<Mesh, number>();
  /** Whether no solid part of another layer hides p from the camera. */
  function inView(p: Vector3, k: number) {
    const distance = p.distanceTo(camera.position);
    ray.set(camera.position, p.clone().sub(camera.position).divideScalar(distance));
    ray.far = distance - 0.5;
    return !ray.intersectObjects(solids, false).some((hit) => owner.get(hit.object as Mesh) !== k && !cutAway(hit.point));
  }

  /** Stacks the labels in a column at the side the layers fan out to, each with a leader to its layer. */
  function placeLabels(): number {
    if (!model) return 0;
    const opacity = Math.min(1, Math.max(0, (amount() - 0.3) / 0.25));
    labelBox.style.opacity = String(opacity);
    if (!opacity) return 0;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const { layers } = model;

    const centre = (layer: Layer) => {
      const mid = layer.anchors[0].reduce((sum, a) => sum.add(a), new Vector3()).divideScalar(layer.anchors[0].length);
      return toScreen(layer.object.localToWorld(mid), w, h).x;
    };
    const drift = centre(layers[layers.length - 1]) - centre(layers[0]);
    if (Math.abs(drift) > 12) side = Math.sign(drift);

    const shown = layers.flatMap((layer, k) => {
      const tiers = layer.anchors.map((tier) =>
        tier
          .map((a) => layer.object.localToWorld(a.clone()))
          .filter((p) => !cutAway(p))
          .map((p) => ({ p, ...toScreen(p, w, h) }))
          .filter((e) => e.ahead && e.x >= 0 && e.x <= w && e.y >= 0 && e.y <= h)
          .sort((a, b) => side * (b.x - a.x)),
      );
      const end = tiers.flat().find((e) => inView(e.p, k)) ?? tiers.flat().at(0);
      const tag = tags[k];
      for (const el of [tag.el, tag.line, tag.dot]) el.style.visibility = end ? '' : 'hidden';
      return end ? [{ tag, end, height: tag.el.offsetHeight }] : [];
    });
    shown.sort((a, b) => a.end.y - b.end.y);

    const tops: number[] = [];
    let next = PAD;
    shown.forEach(({ end, height }, k) => {
      tops[k] = Math.max(end.y - height / 2, next);
      next = tops[k] + height + GAP;
    });
    let limit = h - PAD;
    for (let k = shown.length - 1; k >= 0; k--) {
      tops[k] = Math.max(PAD, Math.min(tops[k], limit - shown[k].height));
      limit = tops[k] - GAP;
    }

    const width = Math.max(...shown.map(({ tag }) => tag.el.offsetWidth));
    const left = side > 0 ? w - PAD - width : PAD;
    const edge = side > 0 ? left : left + width;
    const slot = shown.map((_, k) => k);
    const leader = (k: number) => [shown[k].end, { x: edge, y: tops[slot[k]] + shown[k].height / 2 }] as const;
    for (let pass = 0, swapped = true; swapped && pass < 20; pass++) {
      swapped = false;
      for (let a = 0; a < shown.length; a++) {
        for (let b = a + 1; b < shown.length; b++) {
          if (!crosses(...leader(a), ...leader(b))) continue;
          [slot[a], slot[b]] = [slot[b], slot[a]];
          swapped = true;
        }
      }
    }

    shown.forEach(({ tag, end }, k) => {
      const [, start] = leader(k);
      tag.el.style.transform = `translate(${left}px, ${tops[slot[k]]}px)`;
      tag.line.setAttribute('x1', String(start.x));
      tag.line.setAttribute('y1', String(start.y));
      tag.line.setAttribute('x2', String(end.x));
      tag.line.setAttribute('y2', String(end.y));
      tag.dot.setAttribute('cx', String(end.x));
      tag.dot.setAttribute('cy', String(end.y));
    });
    return shown.length ? side * opacity * labelShift(width, w) : 0;
  }

  /**
   * Frames every layer at every separation from direction, clear of the edges.
   * The label column can shift the model either way, so room for that shift is kept on both sides.
   */
  function fit(direction: Vector3) {
    if (!model) return;
    fitted = model.radius;
    const w = stage.clientWidth || 4;
    const h = stage.clientHeight || 3;
    const labelWidth = Math.max(0, ...tags.map((tag) => tag.el.offsetWidth));
    const tanY = Math.tan(((FOV / 2) * Math.PI) / 180);
    const roomX = Math.max(0.3, 1 - (2 * (MARGIN + labelShift(labelWidth, w))) / w);
    const roomY = Math.max(0.3, 1 - (2 * MARGIN) / h);
    const distance = fitDistance(model.extent, direction, tanY * (w / h) * roomX, tanY * roomY);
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
    materials.cut(cutBox.checked ? model.corner : null);
    scene.add(model.root);
    if (old) {
      scene.remove(old.root);
      old.dispose();
    }
    canvas.setAttribute('aria-label', model.description);
    order.textContent = `From the front: ${model.layers.map((layer) => layer.name).join(', ')}.`;

    const svg = document.createElementNS(SVG, 'svg');
    tags = model.layers.map((layer) => {
      const el = document.createElement('span');
      el.textContent = layer.name;
      const line = document.createElementNS(SVG, 'line');
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('r', '2.5');
      svg.append(line, dot);
      return { el, line, dot };
    });
    labelBox.replaceChildren(svg, ...tags.map((tag) => tag.el));

    solids = [];
    owner.clear();
    model.layers.forEach((layer, k) =>
      layer.object.traverse((o) => {
        if (!(o instanceof Mesh) || o.material === materials.glass || o.userData.cap) return;
        solids.push(o);
        owner.set(o, k);
      }),
    );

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
  cutBox.addEventListener(
    'change',
    () => {
      materials.cut(cutBox.checked && model ? model.corner : null);
      requestDraw();
    },
    { signal },
  );
  reset.addEventListener('click', () => fit(VIEW), { signal });

  const showPicture = (image: HTMLCanvasElement | null) => {
    materials.usePicture(image, renderer.capabilities.getMaxAnisotropy());
    pickLabel.textContent = image ? 'Use another picture' : 'Use your own picture';
    sample.hidden = !image;
    requestDraw();
  };
  pictureInput.addEventListener(
    'change',
    async () => {
      const file = pictureInput.files?.[0];
      pictureInput.value = '';
      if (!file) return;
      try {
        const image = await readPicture(file);
        if (signal.aborted) return;
        pictureError.hidden = true;
        showPicture(image);
      } catch {
        pictureError.hidden = false;
      }
    },
    { signal },
  );
  sample.addEventListener('click', () => showPicture(null), { signal });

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
      pickLabel.textContent = 'Use your own picture';
      sample.hidden = true;
      pictureError.hidden = true;
    },
  };
}
