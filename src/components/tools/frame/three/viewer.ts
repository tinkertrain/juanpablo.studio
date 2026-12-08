import { Mesh, Raycaster, Vector3 } from 'three';
import type { FramePlan } from '../../../../utils/frame/plan';
import { readColors } from '../../three/common';
import { createStage, placeTag, showTag, type LabelTag } from '../../three/stage';
import {
  buildFrameModel,
  createMaterials,
  DEFAULT_PALETTE,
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
/** Waits for typing to settle, so "7" on the way to "70" does not refit the camera. */
const REFIT_MS = 400;
const PAD = 6;
const GAP = 3;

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

const readPalette = (el: HTMLElement): Palette => readColors(el, VARS, DEFAULT_PALETTE);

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

/** Shows the frame in 3D inside root, or the fallback sentence when WebGL is missing. */
export function openFrameViewer(root: HTMLElement, plan: FramePlan): FrameViewer | null {
  const slider = root.querySelector<HTMLInputElement>('[data-explode]')!;
  const cutBox = root.querySelector<HTMLInputElement>('[data-cut]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const order = root.querySelector<HTMLElement>('[data-order]')!;
  const pictureInput = root.querySelector<HTMLInputElement>('[data-picture]')!;
  const pickLabel = root.querySelector<HTMLElement>('[data-pick-label]')!;
  const sample = root.querySelector<HTMLButtonElement>('[data-sample]')!;
  const pictureError = root.querySelector<HTMLElement>('[data-picture-error]')!;

  const materials = createMaterials();
  const colorize = () => materials.colorize(readPalette(root));
  const view = createStage(root, {
    fov: FOV,
    near: 5,
    far: 50000,
    touchHint: 'Use two fingers to move the frame',
    renderer: { stencil: true },
    draw,
    colorize,
  });
  if (!view) {
    materials.dispose();
    return null;
  }
  const { stage, canvas, renderer, scene, camera, controls, labelBox, signal, requestDraw } = view;
  renderer.localClippingEnabled = true;
  colorize();

  let model: FrameModel | null = null;
  let tags: LabelTag[] = [];
  let side = 1;
  let fitted = 0;
  let refitTimer = 0;
  const amount = () => Number(slider.value);

  /** Pixels the model is moved away from the label column, so the labels cover less of it. */
  let shift = 0;
  function draw(render: () => void) {
    if (shift) camera.setViewOffset(stage.clientWidth, stage.clientHeight, shift, 0, stage.clientWidth, stage.clientHeight);
    else camera.clearViewOffset();
    render();
    const wanted = placeLabels();
    if (Math.abs(wanted - shift) <= 0.5) return false;
    shift = wanted;
    return true;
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
      showTag(tag, !!end);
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
      placeTag(tag, left, tops[slot[k]], start, end);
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
    const labelWidth = Math.max(0, ...tags.map((tag) => tag.el.offsetWidth));
    const distance = view!.distanceToFit(model.extent, direction, labelShift(labelWidth, stage.clientWidth || 4));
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

    tags = view!.labelTags(model.layers.map((layer) => layer.name));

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

  build(plan);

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
  let pictureRequest = 0;
  pictureInput.addEventListener(
    'change',
    async () => {
      const file = pictureInput.files?.[0];
      pictureInput.value = '';
      if (!file) return;
      const request = ++pictureRequest;
      try {
        const image = await readPicture(file);
        if (signal.aborted || request !== pictureRequest) return;
        pictureError.hidden = true;
        showPicture(image);
      } catch {
        if (request === pictureRequest) pictureError.hidden = false;
      }
    },
    { signal },
  );
  sample.addEventListener(
    'click',
    () => {
      pictureRequest++;
      showPicture(null);
    },
    { signal },
  );

  return {
    update(next) {
      build(next);
      requestDraw();
    },
    dispose() {
      clearTimeout(refitTimer);
      view.dispose();
      model?.dispose();
      materials.dispose();
      order.textContent = '';
      pickLabel.textContent = 'Use your own picture';
      sample.hidden = true;
      pictureError.hidden = true;
    },
  };
}
