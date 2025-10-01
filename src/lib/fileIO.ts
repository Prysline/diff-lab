import { Project, Layer, Mask } from "../types/models";
import { revokeIfBlobUrl, isBlobUrl } from "./blob";
import { prime, evict } from "./imageCache";

/** 讓 <input type="file"> 即使重選同一檔也會觸發 change */
export function makeReloadableFileInput(el: HTMLInputElement | null) {
  if (!el) return;
  el.addEventListener(
    "click",
    () => {
      // 重選同檔也能觸發 change
      el.value = "";
    },
    { capture: true }
  );
}

/**
 * 載入圖層檔案：
 * - 立即顯示：指向新的 blob: URL
 * - 持久化：同時讀為 dataURL 寫到 layer.lastDataURL（存檔時會用它替換 blob）
 * - 快取：prime 新的來源；若舊來源是 blob:，會 evict + revoke
 * - callback：完成後可觸發 save/draw
 */
export function loadLayerFile(
  layer: Layer,
  file: File,
  project: Project,
  done?: () => void
) {
  const L: any = layer; // runtime-only 欄位用 any 承接

  // 先撤銷舊 blob（若有）
  revokeIfBlobUrl(L._blobUrl);
  if (layer.imageSrc && isBlobUrl(layer.imageSrc)) {
    evict(layer.imageSrc);
  }

  // 建立新 blob URL 作為即時顯示來源
  const url = URL.createObjectURL(file);
  L._blobUrl = url;
  layer.imageSrc = url;
  layer.visible = true;

  // 暖 cache（非同步 decode 會由 compositor 自行補）
  prime(url);

  // 並行讀 dataURL，供持久化
  const fr = new FileReader();
  fr.onload = () => {
    (layer as any).lastDataURL = fr.result; // serialize 時會優先使用
    done && done();
  };
  fr.readAsDataURL(file);
}

/** 遮罩檔案載入流程與圖層相同 */
export function loadMaskFile(mask: Mask, file: File, done?: () => void) {
  const M: any = mask;

  revokeIfBlobUrl(M._blobUrl);
  if (mask.imageSrc && isBlobUrl(mask.imageSrc)) {
    evict(mask.imageSrc);
  }

  const url = URL.createObjectURL(file);
  M._blobUrl = url;
  mask.imageSrc = url;

  prime(url);

  const fr = new FileReader();
  fr.onload = () => {
    (mask as any).lastDataURL = fr.result;
    done && done();
  };
  fr.readAsDataURL(file);
}
