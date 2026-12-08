import type { FramePlan } from '../../../../utils/frame/plan';
import { viewerToggle } from '../../three/lazy';

export function frame3D(root: HTMLElement, latestPlan: () => FramePlan | null) {
  const toggle = viewerToggle(
    root,
    async (panel) => {
      const { openFrameViewer } = await import('./viewer');
      return openFrameViewer(panel, latestPlan()!);
    },
    () => latestPlan() !== null,
  );

  return {
    update(plan: FramePlan) {
      toggle.viewer()?.update(plan);
    },
    dispose: toggle.dispose,
  };
}
