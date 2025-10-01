import { Layer, Mask } from "../types/models";

/** 暫態狀態：不寫入 Project，只活在記憶體 */
const runtimeImages = new Map<string, HTMLImageElement>(); // id -> Image
const runtimeBlobUrls = new Map<string, string>(); // id -> blob:
const runtimeLayerLastDataURL = new Map<string, string>(); // id -> dataURL
const runtimeMaskLastDataURL = new Map<string, string>(); // id -> dataURL

export const assetsRuntime = {
  runtimeImages,
  runtimeBlobUrls,
  layerLastDataURL: runtimeLayerLastDataURL,
  maskLastDataURL: runtimeMaskLastDataURL,
};

/** 釋放 blob URL，避免記憶體洩漏 */
function revokeBlobUrl(id: string) {
  const url = runtimeBlobUrls.get(id);
  if (url) {
    try {
      URL.revokeObjectURL(url);
    } catch {}
    runtimeBlobUrls.delete(id);
  }
}

/** 專給 compositor 用的取圖工具：若有 runtime Image 優先用 */
export function getRuntimeImage(id: string): HTMLImageElement | undefined {
  return runtimeImages.get(id);
}

/** 載入「圖層」圖片檔：立即使用 blob 顯示，並行生成 dataURL 供持久化 */
export function loadLayerFile(
  L: Layer,
  file: File,
  onInvalidate?: () => void,
  onSaved?: () => void
) {
  // 1) 顯示用 blob URL（馬上可見）
  revokeBlobUrl(L.id);
  const url = URL.createObjectURL(file);
  runtimeBlobUrls.set(L.id, url);
  L.imageSrc = url; // 立即讓畫面改用 blob

  L.visible = true; // 與單檔版一致：載入即顯示

  // 2) 建立即時顯示的 Image
  const img = new Image();
  img.onload = () => {
    runtimeImages.set(L.id, img);
    onInvalidate && onInvalidate(); // 例如觸發 draw()
  };
  img.src = url;

  // 3) 持久化：並行讀取 dataURL，存到 runtime map（不要寫到 L 上）
  const fr = new FileReader();
  fr.onload = () => {
    runtimeLayerLastDataURL.set(L.id, String(fr.result || ""));
    onSaved && onSaved(); // 例如 saveToStorage(project, assetsRuntime)
  };
  fr.readAsDataURL(file);
}

/** 載入「遮罩」圖片檔：邏輯同上 */
export function loadMaskFile(
  M: Mask,
  file: File,
  onInvalidate?: () => void,
  onSaved?: () => void
) {
  revokeBlobUrl(M.id);
  const url = URL.createObjectURL(file);
  runtimeBlobUrls.set(M.id, url);
  M.imageSrc = url;

  const img = new Image();
  img.onload = () => {
    runtimeImages.set(M.id, img);
    onInvalidate && onInvalidate();
  };
  img.src = url;

  const fr = new FileReader();
  fr.onload = () => {
    runtimeMaskLastDataURL.set(M.id, String(fr.result || ""));
    onSaved && onSaved();
  };
  fr.readAsDataURL(file);
}

/** 清除某資產的暫態（例如刪除圖層/遮罩時） */
export function clearAssetRuntime(id: string) {
  revokeBlobUrl(id);
  runtimeImages.delete(id);
  runtimeLayerLastDataURL.delete(id);
  runtimeMaskLastDataURL.delete(id);
}

/** 全清（切換專案或重設時） */
export function clearAllAssetRuntime() {
  for (const id of runtimeBlobUrls.keys()) revokeBlobUrl(id);
  runtimeImages.clear();
  runtimeLayerLastDataURL.clear();
  runtimeMaskLastDataURL.clear();
}
