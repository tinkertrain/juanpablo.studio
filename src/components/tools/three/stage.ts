import {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type WebGLRendererParameters,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fitDistance, pageFriendlyControls, roomEnvironment } from './common';

const SVG = 'http://www.w3.org/2000/svg';
/** Pixels kept clear between the fitted model and each edge of the stage. */
const MARGIN = 12;

export interface StageOptions {
  /** Vertical field of view, in degrees. */
  fov: number;
  near: number;
  far: number;
  touchHint: string;
  renderer?: WebGLRendererParameters;
  /** Draws one frame by calling `render`, and returns true to ask for another. */
  draw: (render: () => void, now: number) => boolean;
  /** Reads the theme's colours into the materials. Runs again when the theme changes. */
  colorize: () => void;
}

export interface LabelTag {
  el: HTMLSpanElement;
  line: SVGLineElement;
  dot: SVGCircleElement;
}

type Point = { x: number; y: number };

export interface Stage {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  labelBox: HTMLElement;
  /** Aborted on dispose, so listeners added with it go away with the stage. */
  signal: AbortSignal;
  requestDraw(): void;
  /** How far along direction the camera must sit to frame extent, leaving sideRoom pixels free left and right. */
  distanceToFit(extent: Vector3[], direction: Vector3, sideRoom?: number): number;
  labelTags(names: string[]): LabelTag[];
  dispose(): void;
}

export function showTag(tag: LabelTag, visible: boolean) {
  for (const el of [tag.el, tag.line, tag.dot]) el.style.visibility = visible ? '' : 'hidden';
}

/** Puts the tag's box at left, top and draws its leader from start to the point it names. */
export function placeTag(tag: LabelTag, left: number, top: number, start: Point, end: Point) {
  tag.el.style.transform = `translate(${left}px, ${top}px)`;
  tag.line.setAttribute('x1', String(start.x));
  tag.line.setAttribute('y1', String(start.y));
  tag.line.setAttribute('x2', String(end.x));
  tag.line.setAttribute('y2', String(end.y));
  tag.dot.setAttribute('cx', String(end.x));
  tag.dot.setAttribute('cy', String(end.y));
}

/**
 * The parts every 3D view shares: renderer, lighting, camera, controls, and
 * their upkeep. Renders only on request, and not while scrolled off screen.
 * Returns null, with the fallback sentence shown, when WebGL is missing.
 */
export function createStage(root: HTMLElement, options: StageOptions): Stage | null {
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const labelBox = root.querySelector<HTMLElement>('[data-labels]')!;
  const fallback = root.querySelector<HTMLElement>('[data-fallback]')!;

  const show = (supported: boolean) => {
    for (const el of Array.from(root.children) as HTMLElement[]) el.hidden = supported === (el === fallback);
  };
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, ...options.renderer });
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
  const environment = roomEnvironment(renderer, scene);
  scene.environmentIntensity = 0.5;

  const camera = new PerspectiveCamera(options.fov, 4 / 3, options.near, options.far);
  scene.add(camera);
  scene.add(new HemisphereLight(0xffffff, 0x6a6458, 0.5));
  const sun = new DirectionalLight(0xffffff, 1.3);
  sun.position.set(-0.6, 1, 0.4);
  camera.add(sun);

  const controls = new OrbitControls(camera, canvas);
  pageFriendlyControls(root, stage, controls, options.touchHint, signal);
  canvas.tabIndex = 0;
  controls.listenToKeyEvents(canvas);

  let frameRequest = 0;
  let onScreen = true;
  const render = () => {
    controls.update();
    renderer.render(scene, camera);
  };
  function draw(now: number) {
    frameRequest = 0;
    if (options.draw(render, now)) requestDraw();
  }
  function requestDraw() {
    if (!frameRequest && onScreen) frameRequest = requestAnimationFrame(draw);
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
  resize();

  controls.addEventListener('change', requestDraw);
  const sizes = new ResizeObserver(resize);
  sizes.observe(stage);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) {
      requestDraw();
    } else {
      cancelAnimationFrame(frameRequest);
      frameRequest = 0;
    }
  });
  visibility.observe(stage);
  const theme = new MutationObserver(() => {
    options.colorize();
    requestDraw();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      environment.rebuild();
      requestDraw();
    },
    { signal },
  );

  return {
    stage,
    canvas,
    renderer,
    scene,
    camera,
    controls,
    labelBox,
    signal,
    requestDraw,
    distanceToFit(extent, direction, sideRoom = 0) {
      const w = stage.clientWidth || 4;
      const h = stage.clientHeight || 3;
      const tanY = Math.tan(((options.fov / 2) * Math.PI) / 180);
      const roomX = Math.max(0.3, 1 - (2 * (MARGIN + sideRoom)) / w);
      const roomY = Math.max(0.3, 1 - (2 * MARGIN) / h);
      return fitDistance(extent, direction, tanY * (w / h) * roomX, tanY * roomY);
    },
    labelTags(names) {
      const svg = document.createElementNS(SVG, 'svg');
      const tags = names.map((name) => {
        const el = document.createElement('span');
        el.textContent = name;
        const line = document.createElementNS(SVG, 'line');
        const dot = document.createElementNS(SVG, 'circle');
        dot.setAttribute('r', '2.5');
        svg.append(line, dot);
        return { el, line, dot };
      });
      labelBox.replaceChildren(svg, ...tags.map((tag) => tag.el));
      return tags;
    },
    dispose() {
      cancelAnimationFrame(frameRequest);
      events.abort();
      sizes.disconnect();
      visibility.disconnect();
      theme.disconnect();
      controls.removeEventListener('change', requestDraw);
      controls.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelBox.replaceChildren();
    },
  };
}
