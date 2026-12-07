import { describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial } from 'three';
import { computePlan } from '../../../../utils/frame/plan';
import { DEFAULTS, type FrameInputs } from '../../../../utils/frame/inputs';
import { buildFrameModel, createMaterials } from './model';

const cases: Array<Partial<FrameInputs>> = [
  { profile: 'slat', mode: 'panel' },
  { profile: 'slat', mode: 'panel', fillerT: 3 },
  { profile: 'moulding', mode: 'panel' },
  { profile: 'slat', mode: 'mat' },
  { profile: 'moulding', mode: 'mat', artW: 600, artH: 400 },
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

  it('makes the steel metallic and the wood soft', () => {
    const materials = createMaterials();
    expect(materials.steel).toBeInstanceOf(MeshStandardMaterial);
    expect(materials.steel.metalness).toBeGreaterThanOrEqual(0.8);
    expect(materials.wood.roughness).toBeCloseTo(0.7);
    expect(materials.glass.transparent).toBe(true);
    materials.dispose();
  });
});
