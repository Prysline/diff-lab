import { Project } from "../types/models";

/**
 * 依目前 selections 套用到圖層可見度
 * 規則：
 * 1) 先將所有由連動控制的圖層關閉（只關 _linked 的）
 * 2) Part → 選項 layerIds 開啟
 * 3) Variant（啟用者）→ boundLayers 開啟
 * 4) Variant.attachments（enabled=true）→ layerId 開啟
 */
export function applySelectionsToLayers(project: Project) {
  // 1) 關閉由連動控制的圖層
  for (const L of project.layers) {
    if ((L as any)._linked) {
      L.visible = false;
      (L as any)._linked = false;
    }
  }

  // 2) Part 選項的 layerIds
  for (const part of project.parts) {
    const sel = project.selections.parts?.[part.id];
    const selectedOptionIds: string[] =
      part.mode === "single"
        ? typeof sel === "string" && sel
          ? [sel]
          : []
        : Array.isArray(sel)
        ? sel
        : [];

    for (const optId of selectedOptionIds) {
      const opt = part.options.find((o) => o.id === optId);
      if (!opt?.layerIds?.length) continue;
      for (const lid of opt.layerIds) {
        const L = project.layers.find((x) => x.id === lid);
        if (L) {
          L.visible = true;
          (L as any)._linked = true;
        }
      }
    }
  }

  // 3) Variant 啟用狀態
  const isVariantEnabled = (vid: string) => {
    const v = project.variants.find((x) => x.id === vid);
    if (!v) return false;
    const toggled = project.selections.variants?.[vid];
    return typeof toggled === "boolean" ? toggled : !!v.enabled;
  };

  for (const v of project.variants) {
    if (!isVariantEnabled(v.id)) continue;

    // 3-1) boundLayers
    for (const lid of v.boundLayers || []) {
      const L = project.layers.find((x) => x.id === lid);
      if (L) {
        L.visible = true;
        (L as any)._linked = true;
      }
    }

    // 3-2) attachments
    for (const a of v.attachments || []) {
      if (!a.enabled) continue;
      const L = project.layers.find((x) => x.id === a.layerId);
      if (L) {
        L.visible = true;
        (L as any)._linked = true;
      }
    }
  }
}
