import { Layer, Project } from "../types/models";

/** 根據 selections + 變體 + 部件 + 覆寫，計算最終可見層清單（已排序） */
export function computeVisibleLayers(p: Project): Layer[] {
  const byId = new Map(p.layers.map(l => [l.id, l]));
  const show = new Set<string>();
  const hide = new Set<string>();

  // 1) layerVisibility 覆寫（最高優先）
  const lv = p.selections.layerVisibility ?? {};
  for (const [layerId, v] of Object.entries(lv)) {
    if (v) show.add(layerId); else hide.add(layerId);
  }

  // 2) 變體（boundLayers + attachments）
  for (const v of p.variants) {
    const enabled = p.selections.variants?.[v.id] ?? v.enabled;
    if (!enabled) continue;
    v.boundLayers.forEach(id => show.add(id));
    v.attachments.filter(a => a.enabled).forEach(a => show.add(a.layerId));
  }

  // 3) 部件（單選/複選）
  for (const part of p.parts) {
    const sel = p.selections.parts?.[part.id];
    if (!sel) continue;
    if (part.mode === "single" && typeof sel === "string") {
      const opt = part.options.find(o => o.id === sel);
      opt?.layerIds?.forEach(id => show.add(id));
    } else if (Array.isArray(sel)) {
      sel.forEach(optId => {
        const opt = part.options.find(o => o.id === optId);
        opt?.layerIds?.forEach(id => show.add(id));
      });
    }
  }

  // 4) 圖層自身 visible（若仍未指定）
  p.layers.forEach(l => {
    if (!show.has(l.id) && !hide.has(l.id) && l.visible) show.add(l.id);
  });

  // 套用 hide（任何來源明確隱藏即隱藏）
  hide.forEach(id => show.delete(id));

  // 以 zIndex 排序輸出
  const result = Array.from(show).map(id => byId.get(id)!).filter(Boolean);
  result.sort((a, b) => a.zIndex - b.zIndex);
  return result;
}
