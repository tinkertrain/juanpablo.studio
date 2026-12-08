import { describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { computePlan } from '../../../../utils/frame/plan';
import { DEFAULTS, type FrameInputs } from '../../../../utils/frame/inputs';
import { fitDistance } from '../../three/common';
import { buildFrameModel, createMaterials } from './model';

const cases: Array<Partial<FrameInputs>> = [
  { profile: 'slat', mode: 'panel' },
  { profile: 'slat', mode: 'panel', fillerT: 3 },
  { profile: 'moulding', mode: 'panel' },
  { profile: 'slat', mode: 'mat' },
  { profile: 'moulding', mode: 'mat', artW: 600, artH: 400 },
  { profile: 'slat', mode: 'mat', glass: false },
];

describe('buildFrameModel', () => {
  it.each(cases)('builds %o with the planned turn buttons and outer size', (over) => {
    const result = computePlan({ ...DEFAULTS, ...over });
    if (!result.ok) throw new Error('plan failed');
    const plan = result.plan;
    const materials = createMaterials();
    const model = buildFrameModel(plan, materials);

    let buttons = 0;
    model.root.traverse((o) => {
      if (o instanceof Mesh && o.name === 'turn button') buttons++;
    });
    expect(buttons).toBe(plan.buttons.total);

    const frame = new Box3().setFromObject(model.layers[0].object);
    expect(frame.max.x - frame.min.x).toBeCloseTo(plan.pieces.w.outer, 3);
    expect(frame.max.y - frame.min.y).toBeCloseTo(plan.pieces.h.outer, 3);

    model.explode(1);
    expect(model.layers.at(-1)!.object.position.z).toBeLessThan(0);
    model.dispose();
    materials.dispose();
  });

  it('gives every layer a label anchor', () => {
    const result = computePlan({ ...DEFAULTS, mode: 'mat' });
    if (!result.ok) throw new Error('plan failed');
    const materials = createMaterials();
    const model = buildFrameModel(result.plan, materials);
    for (const layer of model.layers) expect(layer.anchors.flat().length).toBeGreaterThan(0);
    model.dispose();
    materials.dispose();
  });

  it('cuts away one corner through the frame and the stack', () => {
    const result = computePlan({ ...DEFAULTS, mode: 'mat', profile: 'moulding' });
    if (!result.ok) throw new Error('plan failed');
    const plan = result.plan;
    const materials = createMaterials();
    const model = buildFrameModel(plan, materials);
    const { corner } = model;
    expect(corner.x).toBeLessThan(plan.pocket.w / 2);
    expect(corner.y).toBeLessThan(plan.pocket.h / 2);
    expect(corner.x).toBeGreaterThan(0);
    expect(corner.y).toBeGreaterThan(0);

    materials.cut(corner);
    const planes = materials.wood.clippingPlanes!;
    const removed = (p: Vector3) => planes.every((plane) => plane.distanceToPoint(p) < 0);
    expect(removed(new Vector3(plan.pieces.w.outer / 2, plan.pieces.h.outer / 2, 0))).toBe(true);
    expect(removed(new Vector3(0, 0, 0))).toBe(false);
    expect(removed(new Vector3(plan.pieces.w.outer / 2, 0, 0))).toBe(false);
    expect(materials.wood.clipIntersection).toBe(true);
    expect(materials.glass.clippingPlanes).toBe(planes);
    expect(materials.line.clippingPlanes).toBe(planes);

    const caps: Mesh[] = [];
    model.root.traverse((o) => {
      if (o instanceof Mesh && o.userData.cap && o.parent === model.root) caps.push(o);
    });
    expect(caps.length).toBeGreaterThan(0);
    expect(caps.length % 2).toBe(0);
    expect(caps.every((cap) => (cap.material as MeshStandardMaterial).visible)).toBe(true);
    expect(new Set(caps.map((cap) => cap.renderOrder)).size).toBe(caps.length);
    expect(materials.stencils.flat().every((s) => s.visible)).toBe(true);

    materials.cut(null);
    expect(materials.wood.clippingPlanes).toBeNull();
    expect(caps.some((cap) => (cap.material as MeshStandardMaterial).visible)).toBe(false);
    expect(materials.stencils.flat().some((s) => s.visible)).toBe(false);
    model.dispose();
    materials.dispose();
  });

  it('crops a chosen picture to the art, and goes back to the sample', () => {
    const materials = createMaterials();
    const sample = materials.painting.map;
    const build = (artW: number, artH: number) => {
      const result = computePlan({ ...DEFAULTS, artW, artH });
      if (!result.ok) throw new Error('plan failed');
      buildFrameModel(result.plan, materials).dispose();
    };
    build(300, 300);
    materials.usePicture({ width: 400, height: 200 } as HTMLCanvasElement);
    const picture = materials.painting.map!;
    expect(picture).not.toBe(sample);
    expect(picture.repeat.toArray()).toEqual([0.5, 1]);
    expect(picture.offset.toArray()).toEqual([0.25, 0]);

    build(300, 600);
    expect(picture.repeat.toArray()).toEqual([0.25, 1]);
    build(600, 150);
    expect(picture.repeat.toArray()).toEqual([1, 0.5]);
    expect(picture.offset.toArray()).toEqual([0, 0.25]);

    materials.usePicture(null);
    expect(materials.painting.map).toBe(sample);
    materials.dispose();
  });

  it('leaves out the glass layer when there is no glass', () => {
    const build = (glass: boolean) => {
      const result = computePlan({ ...DEFAULTS, mode: 'mat', glass });
      if (!result.ok) throw new Error('plan failed');
      const materials = createMaterials();
      const model = buildFrameModel(result.plan, materials);
      let glassMeshes = 0;
      model.root.traverse((o) => {
        if (o instanceof Mesh && o.material === materials.glass) glassMeshes++;
      });
      const out = { names: model.layers.map((l) => l.name), glassMeshes, description: model.description };
      model.dispose();
      materials.dispose();
      return out;
    };
    expect(build(true).names).toContain('glass');
    expect(build(true).glassMeshes).toBe(1);
    const noGlass = build(false);
    expect(noGlass.names).toEqual(['frame and sticks', 'passepartout', 'art', 'mounting board', 'backing', 'turn buttons']);
    expect(noGlass.glassMeshes).toBe(0);
    expect(noGlass.description).not.toMatch(/glass/i);
  });

  it.each(cases)('fits %o inside the view at every separation', (over) => {
    const result = computePlan({ ...DEFAULTS, ...over });
    if (!result.ok) throw new Error('plan failed');
    const materials = createMaterials();
    const model = buildFrameModel(result.plan, materials);
    const aspect = 4 / 3;
    const tanY = Math.tan((15 * Math.PI) / 180) * 0.9;
    const tanX = tanY * aspect * 0.7;
    const direction = new Vector3(1, 0.6, 0.85).normalize();
    const camera = new PerspectiveCamera(30, aspect, 1, 1e6);
    camera.position.copy(direction).multiplyScalar(fitDistance(model.extent, direction, tanX, tanY));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    let widest = 0;
    for (const t of [0, 0.4, 1]) {
      model.explode(t);
      model.root.updateMatrixWorld(true);
      const box = new Box3().setFromObject(model.root);
      for (const layer of model.layers) {
        const b = new Box3().setFromObject(layer.object);
        for (const x of [b.min.x, b.max.x])
          for (const y of [b.min.y, b.max.y])
            for (const z of [b.min.z, b.max.z]) {
              const p = new Vector3(x, y, z).project(camera);
              expect(Math.abs(p.x)).toBeLessThanOrEqual(0.7 * 0.9 + 1e-6);
              expect(Math.abs(p.y)).toBeLessThanOrEqual(0.9 + 1e-6);
              widest = Math.max(widest, Math.abs(p.x) / 0.63, Math.abs(p.y) / 0.9);
            }
      }
      expect(box.isEmpty()).toBe(false);
    }
    expect(widest).toBeGreaterThan(0.98);
    model.dispose();
    materials.dispose();
  });

  it('makes the steel metallic and the wood soft', () => {
    const materials = createMaterials();
    expect(materials.steel).toBeInstanceOf(MeshStandardMaterial);
    expect(materials.steel.metalness).toBeGreaterThanOrEqual(0.8);
    expect(materials.wood.roughness).toBeCloseTo(0.7);
    expect(materials.glass.transparent).toBe(true);
    materials.dispose();
  });
});
