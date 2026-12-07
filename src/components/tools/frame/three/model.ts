import {
  AlwaysStencilFunc,
  BackSide,
  Box3,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DecrementWrapStencilOp,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
  Group,
  IncrementWrapStencilOp,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  Plane,
  PlaneGeometry,
  ReplaceStencilOp,
  SRGBColorSpace,
  Shape,
  ShapeUtils,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type Side,
  type StencilOp,
} from 'three';
import type { FramePlan } from '../../../../utils/frame/plan';
import { formatLength } from '../../../../utils/frame/units';

export interface Palette {
  wood: Color;
  woodEdge: Color;
  panel: Color;
  steel: Color;
  tape: Color;
  ink: Color;
  muted: Color;
  paper: Color;
}

export const DEFAULT_PALETTE: Palette = {
  wood: new Color('#e8cc9b'),
  woodEdge: new Color('#a7834d'),
  panel: new Color('#93a8e6'),
  steel: new Color('#8a96a6'),
  tape: new Color('#fcd3a6'),
  ink: new Color('#0a2540'),
  muted: new Color('#68798a'),
  paper: new Color('#f8fafc'),
};

const BUTTON_T = 1.5;
const ART_T = 0.3;

/** A small abstract landscape, so the art reads as a painting without loading an image. */
function paintingTexture(): DataTexture {
  const w = 96;
  const h = 72;
  const data = new Uint8Array(w * h * 4);
  const mix = (a: number[], b: number[], t: number) => a.map((v, k) => v + (b[k] - v) * Math.min(1, Math.max(0, t)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const v = y / (h - 1);
      const hills = 0.42 + 0.08 * Math.sin(u * 5.2 + 1.1) + 0.04 * Math.sin(u * 13);
      const field = 0.24 + 0.06 * Math.sin(u * 3.1 + 2.4);
      let c: number[];
      if (v > hills) c = mix([246, 196, 150], [92, 140, 196], (v - hills) / (1 - hills));
      else if (v > field) c = mix([70, 110, 120], [120, 150, 140], (v - field) / (hills - field));
      else c = mix([196, 150, 70], [150, 160, 80], v / field);
      const sun = Math.hypot(u - 0.7, (v - 0.72) * 0.75);
      if (v > hills && sun < 0.07) c = mix(c, [255, 236, 190], 1.4 - sun * 12);
      const grain = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const n = (grain - Math.floor(grain) - 0.5) * 14;
      const k = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) data[k + ch] = Math.max(0, Math.min(255, c[ch] + n));
      data[k + 3] = 255;
    }
  }
  const texture = new DataTexture(data, w, h);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Shared materials, so a rebuild only swaps geometry and a theme change only recolours. */
export function createMaterials() {
  const painting = paintingTexture();
  const solids = {
    wood: new MeshStandardMaterial({ roughness: 0.7 }),
    board: new MeshStandardMaterial({ roughness: 0.95 }),
    mount: new MeshStandardMaterial({ roughness: 0.95 }),
    foam: new MeshStandardMaterial({ roughness: 0.9 }),
    panel: new MeshStandardMaterial({ roughness: 0.8 }),
    painting: new MeshStandardMaterial({ map: painting, roughness: 0.85 }),
    paper: new MeshStandardMaterial({ roughness: 0.95 }),
    steel: new MeshStandardMaterial({ metalness: 0.8, roughness: 0.35 }),
    screw: new MeshStandardMaterial({ metalness: 0.8, roughness: 0.3 }),
  };
  const m = {
    ...solids,
    glass: new MeshStandardMaterial({ transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }),
    woodLine: new LineBasicMaterial({ transparent: true, opacity: 0.8 }),
    line: new LineBasicMaterial({ transparent: true, opacity: 0.45 }),
  };
  const cutPlanes = [new Plane(new Vector3(-1, 0, 0)), new Plane(new Vector3(0, -1, 0))];
  let cutting = false;

  const stencilPass = (plane: Plane, side: Side, op: StencilOp) =>
    new MeshBasicMaterial({
      side,
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      stencilWrite: true,
      stencilFunc: AlwaysStencilFunc,
      stencilFail: op,
      stencilZFail: op,
      stencilZPass: op,
      clippingPlanes: [plane],
      visible: false,
    });
  /** Per cut plane, the passes that mark where the plane runs through a solid. */
  const stencils = cutPlanes.map((plane) => [
    stencilPass(plane, BackSide, IncrementWrapStencilOp),
    stencilPass(plane, FrontSide, DecrementWrapStencilOp),
  ]);
  const caps = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const capColor = (source: MeshStandardMaterial, cap: MeshStandardMaterial) => cap.color.copy(source.color).multiplyScalar(0.85);
  /** The flat face drawn where the cut runs through a solid made of source. */
  const capFor = (source: MeshStandardMaterial) => {
    let cap = caps.get(source);
    if (!cap) {
      cap = new MeshStandardMaterial({
        roughness: source.roughness,
        metalness: source.metalness,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: NotEqualStencilFunc,
        stencilFail: ReplaceStencilOp,
        stencilZFail: ReplaceStencilOp,
        stencilZPass: ReplaceStencilOp,
        visible: cutting,
      });
      capColor(source, cap);
      caps.set(source, cap);
    }
    return cap;
  };

  const colorize = (p: Palette) => {
    m.wood.color.copy(p.wood);
    m.glass.color.copy(p.panel).lerp(new Color('#ffffff'), 0.5);
    m.board.color.copy(p.paper);
    m.mount.color.copy(p.paper).lerp(p.tape, 0.3);
    m.foam.color.copy(p.tape);
    m.panel.color.copy(p.panel);
    m.paper.color.copy(p.paper);
    m.steel.color.copy(p.steel);
    m.screw.color.copy(p.steel).lerp(p.ink, 0.4);
    m.woodLine.color.copy(p.woodEdge);
    m.line.color.copy(p.muted);
    for (const [source, cap] of caps) capColor(source, cap);
  };
  colorize(DEFAULT_PALETTE);

  /** Removes the part of every layer beyond corner in x and y, or nothing when corner is null. */
  const cut = (corner: Vector2 | null) => {
    if (corner) {
      cutPlanes[0].constant = corner.x;
      cutPlanes[1].constant = corner.y;
    }
    if (!!corner === cutting) return;
    cutting = !!corner;
    for (const material of Object.values(m)) {
      material.clippingPlanes = cutting ? cutPlanes : null;
      material.clipIntersection = true;
      material.needsUpdate = true;
    }
    for (const material of [...stencils.flat(), ...caps.values()]) material.visible = cutting;
  };

  let picture: CanvasTexture | null = null;
  let artAspect = 1;
  /** Crops the picture to the art's proportions, centred, so it fills the art without stretching. */
  const fitPicture = () => {
    if (!picture) return;
    const { width, height } = picture.image as HTMLCanvasElement;
    const ratio = width / height / artAspect;
    picture.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio));
    picture.offset.set((1 - picture.repeat.x) / 2, (1 - picture.repeat.y) / 2);
  };
  const fitArt = (aspect: number) => {
    artAspect = aspect;
    fitPicture();
  };
  /** Shows image on the art in place of the sample painting, or the sample again when image is null. */
  const usePicture = (image: HTMLCanvasElement | null, anisotropy = 1) => {
    picture?.dispose();
    picture = null;
    if (image) {
      picture = new CanvasTexture(image);
      picture.colorSpace = SRGBColorSpace;
      picture.anisotropy = anisotropy;
      fitPicture();
    }
    m.painting.map = picture ?? painting;
    m.painting.needsUpdate = true;
  };

  return {
    ...m,
    stencils,
    capFor,
    colorize,
    cut,
    fitArt,
    usePicture,
    dispose() {
      painting.dispose();
      picture?.dispose();
      for (const material of [...Object.values(m), ...stencils.flat(), ...caps.values()]) material.dispose();
    },
  };
}

export type Materials = ReturnType<typeof createMaterials>;

type Point = [d: number, z: number];

/**
 * The top piece of a frame with outer half length a and outer edge at y = b, rotated about Z into place.
 * The profile is the cross-section, d measured inward from the outer edge, so every point ends on the 45° mitre.
 */
function mitredPiece(a: number, b: number, profile: Point[], angle: number): { mesh: BufferGeometry; edges: BufferGeometry } {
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

export interface Layer {
  name: string;
  object: Group;
  /** Points on the layer's edges a label may point at, in the layer's own coordinates, in tiers by preference. */
  anchors: Vector3[][];
}

export interface FrameModel {
  root: Group;
  layers: Layer[];
  /** Outer width, height and assembled depth, in mm. */
  size: Vector3;
  /** Moves each layer back by a growing gap: 0 is assembled, 1 fully apart. */
  explode(t: number): void;
  /** Radius of a sphere around the model at its full separation. */
  radius: number;
  /** Corners of every layer's box, assembled and fully apart, so every separation in between lies inside them. */
  extent: Vector3[];
  /** Where the corner cut starts: everything beyond it in both x and y is removed. */
  corner: Vector2;
  description: string;
  dispose(): void;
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

/** The frame, its stack and its turn buttons from a plan, in mm, centred on the origin with the front facing +Z. */
export function buildFrameModel(plan: FramePlan, m: Materials): FrameModel {
  const i = plan.inputs;
  m.fitArt(i.artW / i.artH);
  const slat = i.profile === 'slat';
  const W = plan.pieces.w.outer;
  const H = plan.pieces.h.outer;
  const f = i.faceW;
  const rest = slat ? i.woodT : Math.max(1, i.woodT - i.rebateD);
  const layers: Layer[] = [];

  const midpoints = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const corners = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  /** Edge midpoints first, then points on a solid face for a layer seen through a window, then corners. */
  const edgePoints = (w: number, h: number, z: number, { cy = 0, solid = true } = {}) => {
    const at = (points: number[][], k: number) => points.map(([sx, sy]) => new Vector3(sx * w * k, cy + sy * h * k, z));
    return solid ? [at(midpoints, 1 / 2), at(midpoints, 1 / 4), at(corners, 1 / 2)] : [at(midpoints, 1 / 2), at(corners, 1 / 2)];
  };
  const addLayer = (name: string, anchors: Vector3[][]) => {
    const object = new Group();
    object.name = name;
    layers.push({ name, object, anchors });
    return object;
  };
  const outline = (mesh: Mesh, material: LineBasicMaterial) => {
    mesh.add(new LineSegments(new EdgesGeometry(mesh.geometry, 25), material));
    return mesh;
  };
  const box = (w: number, h: number, t: number, zFront: number, material: Material | Material[], x = 0, y = 0, line = m.line) => {
    const mesh = new Mesh(new BoxGeometry(w, h, t), material);
    mesh.position.set(x, y, zFront - t / 2);
    return outline(mesh, line);
  };

  const frame = addLayer(slat ? 'frame and sticks' : 'frame', edgePoints(W, H, -i.woodT / 2, { solid: false }));
  const profile: Point[] = slat
    ? [[0, 0], [f, 0], [f, -i.woodT], [0, -i.woodT]]
    : [[0, 0], [f, 0], [f, -rest], [f - i.lip, -rest], [f - i.lip, -i.woodT], [0, -i.woodT]];
  const sides: Array<[number, number, number]> = [
    [W / 2, H / 2, 0],
    [H / 2, W / 2, Math.PI / 2],
    [W / 2, H / 2, Math.PI],
    [H / 2, W / 2, -Math.PI / 2],
  ];
  for (const [a, b, angle] of sides) {
    const piece = mitredPiece(a, b, profile, angle);
    const mesh = new Mesh(piece.mesh, m.wood);
    mesh.name = 'frame piece';
    mesh.add(new LineSegments(piece.edges, m.woodLine));
    frame.add(mesh);
  }

  const pocket = plan.pocket;
  if (plan.sticks) {
    const sw = i.stickW;
    const z = -i.woodT;
    const stick = (w: number, h: number, x: number, y: number) => {
      const mesh = box(w, h, i.stickT, z, m.wood, x, y, m.woodLine);
      mesh.name = 'stick';
      frame.add(mesh);
    };
    stick(sw, plan.sticks.side, -(pocket.w + sw) / 2, 0);
    stick(sw, plan.sticks.side, (pocket.w + sw) / 2, 0);
    stick(plan.sticks.topBottom, sw, 0, (pocket.h + sw) / 2);
    stick(plan.sticks.topBottom, sw, 0, -(pocket.h + sw) / 2);
  }

  const { w: cw, h: ch } = plan.closes;
  let z = -rest;
  const sheet = (name: string, t: number, material: Material | Material[]) => {
    const layer = addLayer(name, edgePoints(cw, ch, z - t / 2));
    layer.add(box(cw, ch, t, z, material));
    z -= t;
    return layer;
  };

  const sheets = {
    glassT: m.glass,
    mountT: m.mount,
    backingT: m.foam,
    panelT: [m.panel, m.panel, m.panel, m.panel, m.painting, m.panel],
    fillerT: m.foam,
  };
  for (const layer of plan.stack.layers) {
    if (layer.key !== 'matT') {
      sheet(layer.name, layer.t, sheets[layer.key]);
    } else if (plan.mat) {
      const { window: win, borders } = plan.mat;
      const shape = new Shape()
        .moveTo(-cw / 2, -ch / 2)
        .lineTo(cw / 2, -ch / 2)
        .lineTo(cw / 2, ch / 2)
        .lineTo(-cw / 2, ch / 2)
        .closePath();
      const y0 = -ch / 2 + borders.bottom;
      const y1 = ch / 2 - borders.top;
      shape.holes.push(new Shape().moveTo(-win.w / 2, y0).lineTo(-win.w / 2, y1).lineTo(win.w / 2, y1).lineTo(win.w / 2, y0).closePath());
      const matGeom = new ExtrudeGeometry(shape, { depth: layer.t, bevelEnabled: false });
      const mat = new Mesh(matGeom, m.board);
      mat.position.z = z - layer.t;
      addLayer(layer.name, edgePoints(cw, ch, z - layer.t / 2, { solid: false })).add(outline(mat, m.line));
      z -= layer.t;

      const cy = (y0 + y1) / 2;
      const artLayer = addLayer('art', edgePoints(i.artW, i.artH, z + ART_T / 2, { cy }));
      artLayer.add(box(i.artW, i.artH, ART_T, z + ART_T, [m.paper, m.paper, m.paper, m.paper, m.painting, m.paper], 0, cy));
    }
  }

  const pocketBack = slat ? -i.woodT - i.stickT : -i.woodT;
  const back = Math.min(pocketBack, z);
  const pivots: Vector3[] = [];
  const buttons = addLayer('turn buttons', [pivots]);
  const r = i.buttonHead / 2;
  const reach = Math.max(0, i.buttonL - i.buttonHead);
  const stadium = new Shape()
    .moveTo(0, -r)
    .lineTo(reach, -r)
    .absarc(reach, 0, r, -Math.PI / 2, Math.PI / 2, false)
    .lineTo(0, r)
    .absarc(0, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  const buttonGeom = new ExtrudeGeometry(stadium, { depth: BUTTON_T, bevelEnabled: false, curveSegments: 8 });
  const buttonEdges = new EdgesGeometry(buttonGeom, 25);
  const screwGeom = new CylinderGeometry(Math.max(1.5, i.screwD), Math.max(1.5, i.screwD), 0.8, 16).rotateX(Math.PI / 2);
  const iw = plan.pieces.w.inner;
  const ih = plan.pieces.h.inner;
  const out = plan.buttons.pivot;
  const place = (x: number, y: number, angle: number) => {
    const mesh = new Mesh(buttonGeom, m.steel);
    mesh.name = 'turn button';
    mesh.position.set(x, y, back - BUTTON_T);
    mesh.rotation.z = angle;
    mesh.add(new LineSegments(buttonEdges, m.line));
    const screw = new Mesh(screwGeom, m.screw);
    screw.position.set(x, y, back - BUTTON_T - 0.4);
    buttons.add(mesh, screw);
    pivots.push(new Vector3(x, y, back - BUTTON_T));
  };
  const { perTopBottom: nT, perSide: nS } = plan.buttons;
  for (let k = 0; k < nT; k++) {
    const x = -iw / 2 + (iw * (k + 0.5)) / nT;
    place(x, ih / 2 + out, -Math.PI / 2);
    place(x, -ih / 2 - out, Math.PI / 2);
  }
  for (let k = 0; k < nS; k++) {
    const y = -ih / 2 + (ih * (k + 0.5)) / nS;
    place(-iw / 2 - out, y, 0);
    place(iw / 2 + out, y, Math.PI);
  }

  const depth = -(back - BUTTON_T);
  const root = new Group();
  root.name = 'frame model';
  for (const layer of layers) root.add(layer.object);
  const gap = Math.max(20, 0.12 * Math.max(W, H), (0.6 * Math.max(W, H)) / (layers.length - 1));
  const spread = gap * (layers.length - 1);
  const cutDepth = f + 0.25 * Math.min(cw, ch);

  const names = layers.slice(1, -1).map((l) => l.name);
  const listed = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  const fl = (mm: number) => formatLength(mm, i.unit);
  const description =
    `3D model of the frame, ${fl(W)} by ${fl(H)} outside, made of four mitred ${slat ? 'flat slats with sticks glued on the back' : 'rebated mouldings'}. ` +
    `Behind it sit the ${listed}, held by ${plan.buttons.total} turn buttons.`;

  const explode = (t: number) => {
    layers.forEach((layer, k) => (layer.object.position.z = -k * gap * t));
    root.position.z = depth / 2 + (spread * t) / 2;
  };
  const extent: Vector3[] = [];
  for (const t of [0, 1]) {
    explode(t);
    root.updateMatrixWorld(true);
    for (const layer of layers) {
      const { min, max } = new Box3().setFromObject(layer.object);
      for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
          for (const z of [min.z, max.z]) extent.push(new Vector3(x, y, z));
        }
      }
    }
  }
  explode(0);

  const corner = new Vector2(W / 2 - cutDepth, H / 2 - cutDepth);
  const span = 4 * (Math.max(W, H) + depth + spread);
  const capFaces = [
    new PlaneGeometry(span, span).rotateY(Math.PI / 2).translate(corner.x, corner.y + span / 2, 0),
    new PlaneGeometry(span, span).rotateX(-Math.PI / 2).translate(corner.x + span / 2, corner.y, 0),
  ];
  const cutThrough: Mesh[] = [];
  for (const layer of layers) {
    layer.object.traverse((o) => {
      if (!(o instanceof Mesh) || o.material === m.glass) return;
      const { max } = new Box3().setFromObject(o);
      if (max.x > corner.x && max.y > corner.y) cutThrough.push(o);
    });
  }
  // Each solid gets its own stencil passes and caps in turn, so one solid's cut cannot fill another's.
  cutThrough.forEach((mesh, k) => {
    const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as MeshStandardMaterial;
    capFaces.forEach((face, p) => {
      const order = 1 + 4 * k + 2 * p;
      for (const material of m.stencils[p]) {
        const pass = new Mesh(mesh.geometry, material);
        pass.renderOrder = order;
        pass.userData.cap = true;
        mesh.add(pass);
      }
      const cap = new Mesh(face, m.capFor(source));
      cap.renderOrder = order + 1;
      cap.frustumCulled = false;
      cap.userData.cap = true;
      cap.onAfterRender = (renderer) => renderer.clearStencil();
      root.add(cap);
    });
  });

  return {
    root,
    layers,
    size: new Vector3(W, H, depth),
    radius: 0.5 * Math.hypot(W, H, depth + spread),
    extent,
    corner,
    explode,
    description,
    dispose() {
      const seen = new Set<BufferGeometry>();
      root.traverse((o: Object3D) => {
        if (o instanceof Mesh || o instanceof LineSegments) seen.add(o.geometry);
      });
      for (const g of seen) g.dispose();
    },
  };
}
