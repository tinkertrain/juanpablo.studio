import { describe, expect, it } from 'vitest';
import { Box3, DoubleSide, FrontSide, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { computePlan } from '../../../../utils/frame/plan';
import { DEFAULTS, type FrameInputs } from '../../../../utils/frame/inputs';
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
    expect(materials.wood.side).toBe(DoubleSide);
    expect(materials.glass.clippingPlanes).toBe(planes);
    expect(materials.line.clippingPlanes).toBe(planes);

    materials.cut(null);
    expect(materials.wood.clippingPlanes).toBeNull();
    expect(materials.wood.side).toBe(FrontSide);
    model.dispose();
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

  it('makes the steel metallic and the wood soft', () => {
    const materials = createMaterials();
    expect(materials.steel).toBeInstanceOf(MeshStandardMaterial);
    expect(materials.steel.metalness).toBeGreaterThanOrEqual(0.8);
    expect(materials.wood.roughness).toBeCloseTo(0.7);
    expect(materials.glass.transparent).toBe(true);
    materials.dispose();
  });
});
