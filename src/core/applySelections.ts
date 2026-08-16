import { Project } from "../types/models";
import {
  collectControlledLayerIds,
  resolveVisibleLayerIds,
} from "../state/visibility";

/** 將共同的可見性解析結果同步回 Layer.visible，供 UI 與持久化使用。 */
export function applySelectionsToLayers(project: Project) {
  const controlled = collectControlledLayerIds(project);
  const resolved = resolveVisibleLayerIds(project);
  const explicit = project.selections.layerVisibility ?? {};

  for (const layer of project.layers) {
    if (controlled.has(layer.id) || layer.id in explicit) {
      layer.visible = resolved.has(layer.id);
    }
  }
}
