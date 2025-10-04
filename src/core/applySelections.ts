import { Project } from "../types/models";

/**
 * 依據 selections 計算當前哪些圖層該顯示：
 * - 由 parts 選到的 variantIds（single=0/1, multi=0..n）
 * - 再加上「未被任何 part 參照」且 selections.variants[vid] === true 的變體
 * - 對每個啟用變體：
 *   - 顯示 boundLayers
 *   - 對 attachments 逐條看覆寫：selections.attachments?.[vid]?.[layerId] ?? (attachment.enabled ?? true)
 */
export function applySelectionsToLayers(project: Project) {
  // 先把「由連動控制」的層關掉（不動使用者手動調的狀態）
  for (const L of project.layers) {
    if ((L as any)._linked) {
      L.visible = false;
    }
  }

  // 建立 part → variants 的參照集合，用來區分「自由變體」
  const variantsReferencedByParts = new Set<string>();
  for (const part of project.parts) {
    for (const vid of part.variants) variantsReferencedByParts.add(vid);
  }

  // 1) 蒐集：部件選取到的所有 variantIds
  const activeVariantIds = new Set<string>();
  for (const part of project.parts) {
    const cur = project.selections.parts?.[part.id];
    if (part.mode === "single") {
      if (typeof cur === "string" && cur) activeVariantIds.add(cur);
      else if (Array.isArray(cur) && cur[0]) activeVariantIds.add(cur[0]);
    } else {
      if (Array.isArray(cur)) for (const v of cur) activeVariantIds.add(v);
      else if (typeof cur === "string" && cur) activeVariantIds.add(cur);
    }
  }

  // 2) 加入「未被任何 part 參照」且被全域打開的變體
  for (const v of project.variants) {
    if (!variantsReferencedByParts.has(v.id) && project.selections.variants?.[v.id] === true) {
      activeVariantIds.add(v.id);
    }
  }

  // 3) 依啟用變體處理圖層
  const variantsById = new Map(project.variants.map(v => [v.id, v] as const));

  for (const vid of activeVariantIds) {
    const v = variantsById.get(vid);
    if (!v) continue;

    // 顯示 boundLayers
    for (const lid of v.boundLayers || []) {
      const L = project.layers.find(x => x.id === lid);
      if (L) { L.visible = true; (L as any)._linked = true; }
    }

    // 顯示 attachments（看覆寫）
    const aOverride = project.selections.attachments?.[vid] || {};
    for (const a of v.attachments || []) {
      const enabled = (aOverride[a.layerId] !== undefined)
        ? !!aOverride[a.layerId]
        : (typeof (a as any).enabled === "boolean" ? !!(a as any).enabled : true);
      if (!enabled) continue;
      const L = project.layers.find(x => x.id === a.layerId);
      if (L) { L.visible = true; (L as any)._linked = true; }
    }
  }
}