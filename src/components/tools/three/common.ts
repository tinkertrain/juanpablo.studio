import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  PMREMGenerator,
  ShapeUtils,
  TOUCH,
  Vector2,
  Vector3,
  type Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Soft room lighting, baked into a texture on the GPU. three does not bake it
 * again after a lost WebGL context, so the viewer calls `rebuild` when the
 * context comes back.
 */
export function roomEnvironment(renderer: WebGLRenderer, scene: Scene) {
  let target: WebGLRenderTarget | null = null;
  const rebuild = () => {
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    target?.dispose();
    target = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = target.texture;
  };
  rebuild();
  return { rebuild, dispose: () => target?.dispose() };
}

/** Resolves CSS custom properties, which are often color-mix(), to colors three can use. */
export function readColors<K extends string>(el: HTMLElement, vars: Record<K, string>, fallback: Record<K, Color>): Record<K, Color> {
  const probe = document.createElement('span');
  probe.hidden = true;
  el.append(probe);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const colors = { ...fallback };
  for (const key of Object.keys(vars) as K[]) {
    probe.style.color = `var(${vars[key]})`;
    const css = getComputedStyle(probe).color;
    if (!ctx || !css) continue;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    colors[key] = new Color().setRGB(r / 255, g / 255, b / 255, 'srgb');
  }
  probe.remove();
  return colors;
}

/**
 * Distance from the origin, along direction, for a camera looking at the origin with its up near +Y,
 * at which every point lies within tanX across and tanY up or down of the view axis.
 */
export function fitDistance(points: Vector3[], direction: Vector3, tanX: number, tanY: number): number {
  const back = direction.clone().normalize();
  const right = new Vector3(0, 1, 0).cross(back);
  if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
  right.normalize();
  const up = back.clone().cross(right);
  let distance = 0;
  for (const p of points) {
    const near = p.dot(back);
    distance = Math.max(distance, near + Math.abs(p.dot(right)) / tanX, near + Math.abs(p.dot(up)) / tanY);
  }
  return distance;
}

export type Point = [d: number, z: number];

/**
 * The top piece of a frame with outer half length a and outer edge at y = b, rotated about Z into place.
 * The profile is the cross-section, d measured inward from the outer edge, so every point ends on the 45° mitre.
 */
export function mitredPiece(a: number, b: number, profile: Point[], angle: number): { mesh: BufferGeometry; edges: BufferGeometry } {
  const signed = profile.reduce((s, p, k) => {
    const q = profile[(k + 1) % profile.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const pts = signed < 0 ? [...profile].reverse() : profile;
  const at = (p: Point, end: number) => new Vector3(end * (a - p[0]), b - p[0], p[1]);
  const pos: number[] = [];
  const tri = (p: Vector3, q: Vector3, r: Vector3, out: Vector3) => {
    const n = new Vector3().subVectors(q, p).cross(new Vector3().subVectors(r, p));
    const [s, t] = n.dot(out) < 0 ? [r, q] : [q, r];
    pos.push(p.x, p.y, p.z, s.x, s.y, s.z, t.x, t.y, t.z);
  };
  const lines: number[] = [];
  const seg = (p: Vector3, q: Vector3) => lines.push(p.x, p.y, p.z, q.x, q.y, q.z);

  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length];
    const out = new Vector3(0, -(q[1] - p[1]), -(q[0] - p[0]));
    const [l0, r0, l1, r1] = [at(p, -1), at(p, 1), at(q, -1), at(q, 1)];
    tri(l0, r0, r1, out);
    tri(l0, r1, l1, out);
    seg(l0, r0);
    seg(l0, l1);
    seg(r0, r1);
  });
  const faces = ShapeUtils.triangulateShape(pts.map(([d, z]) => new Vector2(d, z)), []);
  for (const end of [-1, 1]) {
    const out = new Vector3(end, -1, 0);
    for (const [i, j, k] of faces) tri(at(pts[i], end), at(pts[j], end), at(pts[k], end), out);
  }

  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(pos, 3));
  mesh.computeVertexNormals();
  mesh.rotateZ(angle);
  const edges = new BufferGeometry();
  edges.setAttribute('position', new Float32BufferAttribute(lines, 3));
  edges.rotateZ(angle);
  return { mesh, edges };
}

const NUDGE_MS = 1500;

/**
 * Sets up orbit controls that leave the page scrollable: a plain wheel and a one-finger drag scroll the page,
 * and a brief hint, once per kind, names the gesture that moves the model instead.
 * Fills every [data-mod] in root with the platform's zoom modifier key.
 */
export function pageFriendlyControls(root: HTMLElement, stage: HTMLElement, controls: OrbitControls, touchHint: string, signal: AbortSignal) {
  const canvas = controls.domElement as HTMLElement;
  const nudgeBox = root.querySelector<HTMLElement>('[data-nudge]')!;
  const mod = /^(Mac|iPhone|iPad)/.test(navigator.platform) ? '⌘' : 'Ctrl';
  for (const el of root.querySelectorAll('[data-mod]')) el.textContent = mod;

  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.zoomToCursor = true;
  controls.touches = { ONE: null, TWO: TOUCH.DOLLY_ROTATE };
  // OrbitControls sets touch-action: none, which would trap a phone's scroll on the canvas.
  canvas.style.touchAction = 'pan-y';

  const nudged = new Set<string>();
  let nudgeTimer = 0;
  function nudge(text: string) {
    if (nudged.has(text)) return;
    nudged.add(text);
    nudgeBox.textContent = text;
    nudgeBox.dataset.shown = '';
    clearTimeout(nudgeTimer);
    nudgeTimer = window.setTimeout(() => delete nudgeBox.dataset.shown, NUDGE_MS);
  }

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
    if (mostTouching === 1) nudge(touchHint);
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
  signal.addEventListener('abort', () => {
    clearTimeout(nudgeTimer);
    delete nudgeBox.dataset.shown;
  });
}
