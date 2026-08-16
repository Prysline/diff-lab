import { Project, Layer, Mask } from "../types/models";
import { offA, offB } from "./buffers";
import { getImageCache } from "../lib/imageCache";

/** 主渲染：依序繪製所有圖層 */
export function draw(project: Project, ctx: CanvasRenderingContext2D) {
  const { width, height, background, mirrorX } = project.canvas;
  // 重設 transform，避免累積
  ctx.save();
  enableSmoothScaling(ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (mirrorX) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }

  if (background === "black") {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
  }

  const ordered = [...project.layers]
    .filter((l) => l.visible !== false)
    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  const groupMaskCache = new Map<string, HTMLCanvasElement>();

  for (const layer of ordered) {
    // 畫到 offA
    offA.width = width;
    offA.height = height;
    const ax = offA.getContext("2d")!;
    enableSmoothScaling(ax);
    ax.clearRect(0, 0, width, height);
    ax.globalAlpha = layer.opacity ?? 1;
    ax.globalCompositeOperation = layer.blendMode ?? "source-over";

    if (layer.imageSrc) {
      const img = getImageCache(layer.imageSrc);
      if (img && img.complete) {
        ax.drawImage(img, 0, 0, width, height);
      }
    }

    let maskedCanvas: HTMLCanvasElement = offA;

    // 群組遮罩
    if (
      (layer as Layer).maskSource === "group" &&
      Array.isArray((layer as Layer).maskGroups)
    ) {
      const groupMask = buildGroupMask(
        project,
        ordered,
        (layer as Layer).maskGroups!,
        layer.maskMode ?? "alpha",
        layer.id,
        groupMaskCache
      );
      if (groupMask) {
        offB.width = width;
        offB.height = height;
        const bx = offB.getContext("2d")!;
        enableSmoothScaling(bx);
        bx.clearRect(0, 0, width, height);
        bx.drawImage(offA, 0, 0);
        bx.globalCompositeOperation = "destination-in";
        bx.drawImage(groupMask, 0, 0);
        maskedCanvas = offB;
      }
    }

    // 單一遮罩
    else if (layer.maskId) {
      const m = project.masks.find((m) => m.id === layer.maskId);
      if (m?.imageSrc) {
        const maskImg = getImageCache(m.imageSrc);
        if (maskImg && maskImg.complete) {
          offB.width = width;
          offB.height = height;
          const bx = offB.getContext("2d")!;
          enableSmoothScaling(bx);
          bx.clearRect(0, 0, width, height);

          if (layer.maskMode === "luma") {
            bx.drawImage(maskImg, 0, 0, width, height);
            const data = bx.getImageData(0, 0, width, height);
            const d = data.data;
            for (let i = 0; i < d.length; i += 4) {
              let a = Math.round(
                0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
              );
              if (layer.maskInvert) a = 255 - a;
              d[i] = d[i + 1] = d[i + 2] = 255;
              d[i + 3] = a;
            }
            bx.putImageData(data, 0, 0);
            bx.globalCompositeOperation = "source-in";
            bx.drawImage(offA, 0, 0);
          } else {
            bx.drawImage(offA, 0, 0);
            bx.globalCompositeOperation = "destination-in";
            bx.drawImage(maskImg, 0, 0, width, height);
          }
          maskedCanvas = offB;
        }
      }
    }

    // 畫回主畫布
    ctx.globalAlpha = layer.opacity ?? 1;
    ctx.globalCompositeOperation = layer.blendMode ?? "source-over";
    ctx.drawImage(maskedCanvas, 0, 0);
  }

  ctx.globalCompositeOperation = "source-over";
  ctx.restore();
}

/** 群組遮罩組合 */
function buildGroupMask(
  project: Project,
  ordered: Layer[],
  groups: string[],
  mode: "alpha" | "luma",
  excludeId: string,
  cache: Map<string, HTMLCanvasElement>
): HTMLCanvasElement {
  const { width, height } = project.canvas;
  const key = `${mode}|${excludeId}|${groups.slice().sort().join(",")}`;
  if (cache.has(key)) return cache.get(key)!;

  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  const offContext = off.getContext("2d")!;
  enableSmoothScaling(offContext);

  // 把 ordered 中屬於任一指定群組的可見層合成到 off
  const set = new Set(groups.map((s) => s.trim()).filter(Boolean));
  for (const L of ordered) {
    if (!L.group || !set.has(L.group.trim())) continue;
    if (excludeId && L.id === excludeId) continue;
    offContext.globalCompositeOperation = "source-over";
    offContext.globalAlpha = L.opacity ?? 1;

    if (L.imageSrc) {
      const img = getImageCache(L.imageSrc);
      if (img && img.complete) offContext.drawImage(img, 0, 0, width, height);
    } else {
      continue; // ← 不參與，避免整張變白遮罩
    }
  }

  const data = offContext.getImageData(0, 0, width, height);
  const d = data.data;
  if (mode === "luma") {
    for (let i = 0; i < d.length; i += 4) {
      let a = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = a;
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = d[i + 1] = d[i + 2] = 255; // 保留 alpha
    }
  }
  offContext.putImageData(data, 0, 0);

  cache.set(key, off);
  return off;
}

function enableSmoothScaling(ctx: CanvasRenderingContext2D) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
}
