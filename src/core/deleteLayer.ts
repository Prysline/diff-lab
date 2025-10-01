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

  // parts options 若有 layerIds 也一併剔除
  for (const p of project.parts) {
    p.options.forEach((opt) => {
      if (opt.layerIds)
        opt.layerIds = opt.layerIds.filter((id) => id !== layerId);
    });
  }

  saveToStorage(project);
}
