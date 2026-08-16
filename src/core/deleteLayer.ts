import { Project } from "../types/models";
import { saveToStorage } from "../state/storage";
import { clearAssetRuntime } from "../state/assets";

export function deleteLayer(project: Project, layerId: string) {
  // 釋放暫態資源
  clearAssetRuntime(layerId);

  // 從 layers 移除
  project.layers = project.layers.filter((L) => L.id !== layerId);

  // variants 綁定清理
  for (const v of project.variants) {
    v.boundLayers = (v.boundLayers || []).filter((id) => id !== layerId);
    v.attachments = (v.attachments || []).filter((a) => a.layerId !== layerId);
  }

  for (const attachmentOverrides of Object.values(
    project.selections.attachments
  )) {
    delete attachmentOverrides[layerId];
  }
  delete project.selections.layerVisibility?.[layerId];
  project.selections.layerOverrides = project.selections.layerOverrides?.filter(
    (override) => override.id !== layerId
  );

  for (const preset of project.presets) {
    for (const attachmentOverrides of Object.values(
      preset.selections.attachments
    )) {
      delete attachmentOverrides[layerId];
    }
    delete preset.selections.layerVisibility?.[layerId];
    preset.selections.layerOverrides = preset.selections.layerOverrides?.filter(
      (override) => override.id !== layerId
    );
    preset.layerOverrides = preset.layerOverrides?.filter(
      (override) => override.id !== layerId
    );
    if (preset.layerBindings) delete preset.layerBindings[layerId];
  }

  saveToStorage(project);
}
