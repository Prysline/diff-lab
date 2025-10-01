import { Project } from "../types/models";
import { isBlobUrl } from "../lib/blob";

/** 在寫入 LocalStorage 或匯出 JSON 前，將 runtime/ blob 轉為可持久化格式 */
export function serializeProjectForSave(
  srcProject: Project,
  opts: {
    // 從 assets.ts 暴露的記憶體暫存，這裡只讀不改
    layerLastDataURL?: Map<string, string>;
    maskLastDataURL?: Map<string, string>;
  } = {}
): Project {
  const { layerLastDataURL = new Map(), maskLastDataURL = new Map() } = opts;

  // 深拷貝，避免修改記憶體中的 project
  const json: Project = JSON.parse(JSON.stringify(srcProject));

  for (const L of json.layers || []) {
    // 單一來源欄位：imageSrc（你的舊單檔是 L.src，專案化統一成 imageSrc）
    if (isBlobUrl(L.imageSrc)) {
      const dataURL = layerLastDataURL.get(L.id) ?? null;
      (L as any).imageSrc = dataURL; // 轉成 dataURL（可 null）
    }
    // 不寫任何 _img/_blobUrl 到模型
    delete (L as any)._img;
    delete (L as any)._blobUrl;
    delete (L as any).lastDataURL;
  }

  for (const M of json.masks || []) {
    if (isBlobUrl(M.imageSrc)) {
      const dataURL = maskLastDataURL.get(M.id) ?? null;
      (M as any).imageSrc = dataURL;
    }
    delete (M as any)._img;
    delete (M as any)._blobUrl;
    delete (M as any).lastDataURL;
  }

  return json;
}
