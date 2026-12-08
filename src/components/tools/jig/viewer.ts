import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  Shape,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { fitDistance, hasWebGL, mitredPiece, pageFriendlyControls, readColors, type Point } from '../three/common';

export interface JigViewer {
  dispose(): void;
}

/** All sizes in cm. The sandpaper faces +Z, the rail is at the back and the V points back at the sandpaper. */
const BASE = { w: 40, d: 25, t: 1.2 };
const BLOCK = { l: 30, d: 5, h: 5, back: -10 };
const GRIT = 0.1;
const FACE_Z = BLOCK.back + BLOCK.d + GRIT;
const STOP = { leg: 15, t: 1.8, apexZ: FACE_Z + 0.15 };
const MOULDING = { face: 4, depth: 2, rebate: 1, length: 30 };
const TRAVEL = 4;
const STROKE_S = 1.6;
const TURN_S = 1.6;
const LIFT = 5;

const VIEW = new Vector3(-0.45, 1, 0.95).normalize();
const FOV = 30;
const MARGIN = 12;
const LEADER = 28;
const SVG = 'http://www.w3.org/2000/svg';

const VARS = {
  wood: '--wood',
  woodEdge: '--wood-edge',
  sheet: '--sheet',
  base: '--waste',
  grit: '--muted',
  steel: '--steel',
  ink: '--ink',
};
type Palette = Record<keyof typeof VARS, Color>;
const DEFAULT_PALETTE: Palette = {
  wood: new Color('#e8cc9b'),
  woodEdge: new Color('#a7834d'),
  sheet: new Color('#bdb2a3'),
  base: new Color('#dcdfe3'),
  grit: new Color('#68798a'),
  steel: new Color('#8a96a6'),
  ink: new Color('#0a2540'),
};

type Side = 'left' | 'right';
interface Pose {
  x: number;
  z: number;
  turn: number;
}

/**
 * Where the frame side sits for each end: its long outer edge on that face of the V and its mitre on the sandpaper.
 * The right pose turns the other way round, so going from left to right is a quarter turn, not three.
 */
function poses(): Record<Side, Pose> {
  const reach = Math.SQRT1_2 * (MOULDING.length / 2);
  const tip = STOP.apexZ - FACE_Z;
  return {
    left: { x: tip - reach, z: FACE_Z + reach, turn: (-3 * Math.PI) / 4 },
    right: { x: reach - tip, z: FACE_Z + reach, turn: (-5 * Math.PI) / 4 },
  };
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Shows the sanding jig in 3D inside root, or the fallback sentence when WebGL is missing. */
export function openJigViewer(root: HTMLElement): JigViewer | null {
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const labelBox = root.querySelector<HTMLElement>('[data-labels]')!;
  const fallback = root.querySelector<HTMLElement>('[data-fallback]')!;
  const turnButton = root.querySelector<HTMLButtonElement>('[data-turn]')!;
  const slideBox = root.querySelector<HTMLInputElement>('[data-slide]')!;
  const labelsBox = root.querySelector<HTMLInputElement>('[data-show-labels]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;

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
  canvas.setAttribute(
    'aria-label',
    'The sanding jig in 3D: a base board with a rail at the back, a sanding block that slides along the rail, a V-shaped stop pointing at the sandpaper, and a frame side resting against the stop.',
  );
  stage.prepend(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;

  const camera = new PerspectiveCamera(FOV, 4 / 3, 0.5, 2000);
  scene.add(camera);
  scene.add(new HemisphereLight(0xffffff, 0x6a6458, 0.5));
  const sun = new DirectionalLight(0xffffff, 1.3);
  sun.position.set(-0.6, 1, 0.4);
  camera.add(sun);

  const m = {
    wood: new MeshStandardMaterial({ roughness: 0.7 }),
    moulding: new MeshStandardMaterial({ roughness: 0.6 }),
    sheet: new MeshStandardMaterial({ roughness: 0.9 }),
    base: new MeshStandardMaterial({ roughness: 0.95 }),
    grit: new MeshStandardMaterial({ roughness: 1 }),
    steel: new MeshStandardMaterial({ metalness: 0.8, roughness: 0.3 }),
    woodLine: new LineBasicMaterial({ transparent: true, opacity: 0.8 }),
    line: new LineBasicMaterial({ transparent: true, opacity: 0.45 }),
  };
  const colorize = () => {
    const p = readColors(root, VARS, DEFAULT_PALETTE);
    m.wood.color.copy(p.wood);
    m.moulding.color.copy(p.wood).lerp(p.woodEdge, 0.35);
    m.sheet.color.copy(p.sheet);
    m.base.color.copy(p.base);
    m.grit.color.copy(p.grit).multiplyScalar(0.7);
    m.steel.color.copy(p.steel).lerp(p.ink, 0.4);
    m.woodLine.color.copy(p.woodEdge);
    m.line.color.copy(p.grit);
  };
  colorize();

  const geometries: BufferGeometry[] = [];
  const mesh = (geometry: BufferGeometry, material: Material, line: LineBasicMaterial | null = m.woodLine) => {
    geometries.push(geometry);
    const result = new Mesh(geometry, material);
    if (line) {
      const edges = new EdgesGeometry(geometry, 25);
      geometries.push(edges);
      result.add(new LineSegments(edges, line));
    }
    return result;
  };
  const box = (w: number, h: number, d: number, material: Material, x: number, y: number, z: number, line?: LineBasicMaterial | null) => {
    const result = mesh(new BoxGeometry(w, h, d), material, line);
    result.position.set(x, y, z);
    return result;
  };
  const screw = (x: number, y: number, z: number) => {
    const result = mesh(new CylinderGeometry(0.35, 0.35, 0.08, 16), m.steel, null);
    result.position.set(x, y + 0.04, z);
    return result;
  };

  const jig = new Group();
  scene.add(jig);
  jig.add(box(BASE.w, BASE.t, BASE.d, m.base, 0, -BASE.t / 2, 0, m.line));
  const railZ = BLOCK.back - 0.5;
  jig.add(box(BASE.w, 1, 1, m.wood, 0, 0.5, railZ));
  for (const x of [-18, 0, 18]) jig.add(screw(x, 1, railZ));

  const block = new Group();
  block.add(box(BLOCK.l, BLOCK.h, BLOCK.d, m.wood, 0, BLOCK.h / 2, BLOCK.back + BLOCK.d / 2));
  block.add(box(BLOCK.l, BLOCK.h, GRIT, m.grit, 0, BLOCK.h / 2, FACE_Z - GRIT / 2, null));
  jig.add(block);

  const half = Math.SQRT1_2 * STOP.leg;
  // Drawn in the XY plane with y as -Z, then laid flat so the extrusion rises along +Y.
  const outline = new Shape();
  outline.moveTo(0, -STOP.apexZ);
  outline.lineTo(-half, -(STOP.apexZ + half));
  outline.lineTo(half, -(STOP.apexZ + half));
  outline.closePath();
  const stopGeometry = new ExtrudeGeometry(outline, { depth: STOP.t, bevelEnabled: false });
  stopGeometry.rotateX(-Math.PI / 2);
  const stop = mesh(stopGeometry, m.sheet);
  jig.add(stop);
  for (const z of [STOP.apexZ + 5, STOP.apexZ + 8.5]) jig.add(screw(0, STOP.t, z));

  const { face, depth, rebate, length } = MOULDING;
  const profile: Point[] = [[0, 0], [face, 0], [face, -rebate], [face - rebate, -rebate], [face - rebate, -depth], [0, -depth]];
  const shape = mitredPiece(length / 2, 0, profile, 0);
  for (const g of [shape.mesh, shape.edges]) {
    g.rotateX(-Math.PI / 2);
    g.translate(0, depth, 0);
  }
  const piece = new Group();
  const pieceMesh = new Mesh(shape.mesh, m.moulding);
  pieceMesh.add(new LineSegments(shape.edges, m.woodLine));
  geometries.push(shape.mesh, shape.edges);
  piece.add(pieceMesh);
  jig.add(piece);

  const at = poses();
  let side: Side = 'left';
  const place = (pose: Pose, lift = 0) => {
    piece.position.set(pose.x, lift, pose.z);
    piece.rotation.y = pose.turn;
  };
  place(at[side]);

  /** The box the jig fills with the piece at either end and in the air between, mirrored because the poses are. */
  const bounds = new Box3().setFromObject(jig);
  bounds.max.y += LIFT;
  bounds.max.x = Math.max(bounds.max.x, -bounds.min.x);
  bounds.min.x = -bounds.max.x;
  const centre = bounds.getCenter(new Vector3());
  const extent = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (k) =>
      new Vector3(
        k & 1 ? bounds.max.x : bounds.min.x,
        k & 2 ? bounds.max.y : bounds.min.y,
        k & 4 ? bounds.max.z : bounds.min.z,
      ).sub(centre),
  );

  const parts: Array<{ name: string; object: Group | Mesh; anchor: Vector3 }> = [
    { name: 'rail', object: jig, anchor: new Vector3(-15, 1, railZ) },
    { name: 'sanding block', object: block, anchor: new Vector3(BLOCK.l / 2 - 3, BLOCK.h, BLOCK.back + BLOCK.d / 2) },
    { name: 'V stop', object: jig, anchor: new Vector3(half / 2, STOP.t, STOP.apexZ + half * 0.75) },
    { name: 'frame side', object: piece, anchor: new Vector3(0, depth, face / 2) },
    { name: 'base board', object: jig, anchor: new Vector3(0, 0, BASE.d / 2 - 2) },
  ];
  const svg = document.createElementNS(SVG, 'svg');
  const tags = parts.map((part) => {
    const el = document.createElement('span');
    el.textContent = part.name;
    const line = document.createElementNS(SVG, 'line');
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '2.5');
    svg.append(line, dot);
    return { ...part, el, line, dot };
  });
  labelBox.replaceChildren(svg, ...tags.map((tag) => tag.el));

  const point = new Vector3();
  function placeLabels() {
    labelBox.hidden = !labelsBox.checked;
    if (labelBox.hidden) return;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    for (const tag of tags) {
      point.copy(tag.anchor);
      tag.object.localToWorld(point).project(camera);
      const x = ((point.x + 1) / 2) * w;
      const y = ((1 - point.y) / 2) * h;
      const visible = point.z < 1 && x >= 0 && x <= w && y >= 0 && y <= h;
      for (const el of [tag.el, tag.line, tag.dot]) el.style.visibility = visible ? '' : 'hidden';
      if (!visible) continue;
      const top = Math.max(0, y - LEADER - tag.el.offsetHeight);
      const left = Math.min(Math.max(0, x - tag.el.offsetWidth / 2), w - tag.el.offsetWidth);
      tag.el.style.transform = `translate(${left}px, ${top}px)`;
      tag.line.setAttribute('x1', String(x));
      tag.line.setAttribute('y1', String(y));
      tag.line.setAttribute('x2', String(x));
      tag.line.setAttribute('y2', String(top + tag.el.offsetHeight));
      tag.dot.setAttribute('cx', String(x));
      tag.dot.setAttribute('cy', String(y));
    }
  }

  const controls = new OrbitControls(camera, canvas);
  pageFriendlyControls(root, stage, controls, 'Use two fingers to move the jig', signal);

  function fit() {
    const w = stage.clientWidth || 4;
    const h = stage.clientHeight || 3;
    const tanY = Math.tan(((FOV / 2) * Math.PI) / 180);
    const roomX = Math.max(0.3, 1 - (2 * MARGIN) / w);
    const roomY = Math.max(0.3, 1 - (2 * MARGIN) / h);
    const distance = fitDistance(extent, VIEW, tanY * (w / h) * roomX, tanY * roomY);
    controls.minDistance = distance * 0.2;
    controls.maxDistance = distance * 3;
    controls.target.copy(centre);
    camera.position.copy(VIEW).multiplyScalar(distance).add(centre);
    controls.update();
    requestDraw();
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  slideBox.checked = !reducedMotion.matches;
  let stroke = 0;
  let turning: { from: Side; to: Side; t: number } | null = null;
  let frameRequest = 0;
  let last = 0;

  function advance(dt: number) {
    if (slideBox.checked) {
      stroke += dt / STROKE_S;
      block.position.x = TRAVEL * Math.sin(stroke * 2 * Math.PI);
    }
    if (!turning) return;
    turning.t = Math.min(1, turning.t + dt / TURN_S);
    const { from, to, t } = turning;
    const lift = t < 0.25 ? smooth(t / 0.25) : t > 0.75 ? 1 - smooth((t - 0.75) / 0.25) : 1;
    const u = smooth((t - 0.25) / 0.5);
    const turn = to === 'right' ? lerp(at.left.turn, at.right.turn, u) : lerp(at.right.turn, at.left.turn, u);
    place({ x: lerp(at[from].x, at[to].x, u), z: lerp(at[from].z, at[to].z, u), turn }, LIFT * lift);
    if (t === 1) turning = null;
  }

  function draw(now: number) {
    frameRequest = 0;
    advance(last ? Math.min(0.1, (now - last) / 1000) : 0);
    const moving = slideBox.checked || !!turning;
    last = moving ? now : 0;
    controls.update();
    renderer.render(scene, camera);
    placeLabels();
    if (moving) requestDraw();
  }

  function requestDraw() {
    if (!frameRequest) frameRequest = requestAnimationFrame(draw);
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

  const describe = () => {
    status.textContent = `Sanding the ${side} end, on the ${side} face of the V.`;
  };

  resize();
  fit();
  describe();

  controls.addEventListener('change', requestDraw);
  turnButton.addEventListener(
    'click',
    () => {
      const from = side;
      side = side === 'left' ? 'right' : 'left';
      describe();
      if (reducedMotion.matches) {
        turning = null;
        place(at[side]);
      } else {
        turning = { from: turning ? turning.to : from, to: side, t: turning ? 1 - turning.t : 0 };
      }
      requestDraw();
    },
    { signal },
  );
  slideBox.addEventListener('change', requestDraw, { signal });
  labelsBox.addEventListener('change', requestDraw, { signal });
  reset.addEventListener('click', fit, { signal });

  const sizes = new ResizeObserver(resize);
  sizes.observe(stage);
  const theme = new MutationObserver(() => {
    colorize();
    requestDraw();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    dispose() {
      cancelAnimationFrame(frameRequest);
      events.abort();
      sizes.disconnect();
      theme.disconnect();
      controls.removeEventListener('change', requestDraw);
      controls.dispose();
      for (const g of geometries) g.dispose();
      for (const material of Object.values(m)) material.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelBox.replaceChildren();
      status.textContent = '';
    },
  };
}
