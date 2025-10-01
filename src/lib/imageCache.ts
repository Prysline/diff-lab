const cache = new Map<string, HTMLImageElement>();

/** 預先載入圖片，會等 decode 完成才 resolve */
export async function loadImage(src: string): Promise<HTMLImageElement> {
  if (cache.has(src)) return cache.get(src)!;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.src = src;
  await img.decode().catch(
    () =>
      new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Image load error"));
      })
  );
  cache.set(src, img);
  return img;
}

/** 非同步安全：如果還沒 ready，回傳 undefined，同時啟動載入 */
export function getImageCache(src: string): HTMLImageElement | undefined {
  const hit = cache.get(src);
  if (hit) return hit;
  // 尚未快取 → 觸發載入但不 await
  prime(src);
  return undefined;
}

/** 啟動載入（不等待），常用於 UI 想先暖 cache */
export function prime(src: string) {
  if (cache.has(src)) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  cache.set(src, img);
}

/** 移除特定來源的快取（例如舊的 blob:） */
export function evict(src: string) {
  cache.delete(src);
}

/** 清空所有快取 */
export function clearImageCache() {
  cache.clear();
}
