import { Project } from "../types/models";

type CtlOpts = {
  onRedraw: () => void; // 畫布內容需要重繪時呼叫（draw(project, ctx)）
  onPersist: () => void; // 需要存檔時呼叫（saveToStorage(project)）
};

function pick<T extends HTMLElement>(...ids: string[]): T | null {
  for (const id of ids) {
    const el = document.getElementById(id) as T | null;
    if (el) return el;
  }
  return null;
}

/** 只在本模組使用的：套用 project.canvas 尺寸到 DOM canvas */
function ensureCanvasSizeDom(canvas: HTMLCanvasElement, project: Project) {
  canvas.width = project.canvas.width;
  canvas.height = project.canvas.height;
}

/** 設定預覽縮放（百分比） */
function setZoomDom(
  canvas: HTMLCanvasElement,
  pct: number,
  zoomLabel?: HTMLElement | null,
  viewport?: HTMLElement | null
) {
  const s = Math.max(0.01, pct / 100);
  canvas.style.transform = `scale(${s})`;
  canvas.style.transformOrigin = "top center";
  if (zoomLabel) zoomLabel.textContent = `${pct}%`;
  if (viewport) viewport.scrollTop = 0; // 頂端對齊
}

/** 初始化尺寸、縮放、背景切換 UI，並與 project 同步 */
export function initCanvasControls(
  project: Project,
  canvas: HTMLCanvasElement,
  opts: CtlOpts
) {
  const $sizePreset = pick<HTMLSelectElement>("canvasSizePreset", "sizePreset");
  const $customWrap = pick<HTMLElement>("canvasCustomSize", "customSize");
  const $wInput = pick<HTMLInputElement>("canvasWidth", "w");
  const $hInput = pick<HTMLInputElement>("canvasHeight", "h");
  const $applySize = pick<HTMLButtonElement>("applyCanvasSize", "applySize");
  const $zoomInput = pick<HTMLInputElement>("previewZoom", "zoom");
  const $zoomLabel = pick<HTMLElement>("previewZoomLabel", "zoomLabel");
  const $viewport = pick<HTMLElement>("previewViewport", "previewWrap");
  const $toggleBG = pick<HTMLButtonElement>("toggleBackground", "toggleBG");
  const $toggleMirror = pick<HTMLButtonElement>("toggleMirrorX", "mirrorX");

  // 初始：套用目前 canvas 尺寸到 DOM
  ensureCanvasSizeDom(canvas, project);

  // 尺寸 preset（含 custom）
  if ($sizePreset) {
    // 初始：若當前尺寸符合選項，就自動選中，否則切 custom 並帶入值
    const currentKey = `${project.canvas.width}x${project.canvas.height}`;
    const hit = Array.from($sizePreset.options).find(
      (opt) => opt.value === currentKey
    );
    if (hit) {
      $sizePreset.value = currentKey;
      if ($customWrap) $customWrap.style.display = "none";
    } else {
      $sizePreset.value = "custom";
      if ($customWrap) $customWrap.style.display = "inline-block";
      if ($wInput) $wInput.value = String(project.canvas.width);
      if ($hInput) $hInput.value = String(project.canvas.height);
    }

    const handler = () => {
      if ($sizePreset.value === "custom") {
        if ($customWrap) $customWrap.style.display = "inline-block";
        return;
      }
      if ($customWrap) $customWrap.style.display = "none";
      const [w, h] = $sizePreset.value.split("x").map((n) => parseInt(n, 10));
      if (!Number.isNaN(w) && !Number.isNaN(h)) {
        project.canvas.width = w;
        project.canvas.height = h;
        ensureCanvasSizeDom(canvas, project);
        opts.onPersist();
        opts.onRedraw();
        // 若剛好符合預設項，切回該項；否則維持 custom
        const key = `${w}x${h}`;
        const match = Array.from($sizePreset.options).find(
          (opt) => opt.value === key
        );
        if (match) {
          $sizePreset.value = key;
          if ($customWrap) $customWrap.style.display = "none";
        } else {
          $sizePreset.value = "custom";
          if ($customWrap) $customWrap.style.display = "inline-block";
          if ($wInput) $wInput.value = String(w);
          if ($hInput) $hInput.value = String(h);
        }
      }
    };
    $sizePreset.onchange = handler;
  }

  // 自訂尺寸套用
  if ($applySize && $wInput && $hInput) {
    $applySize.onclick = () => {
      const w = parseInt($wInput.value, 10) || 800;
      const h = parseInt($hInput.value, 10) || 1200;
      project.canvas.width = w;
      project.canvas.height = h;
      ensureCanvasSizeDom(canvas, project);
      opts.onPersist();
      opts.onRedraw();
    };
  }

  // 預覽縮放
  if ($zoomInput) {
    const init = parseInt($zoomInput.value || "100", 10);
    setZoomDom(canvas, Number.isNaN(init) ? 100 : init, $zoomLabel, $viewport);
    $zoomInput.oninput = () => {
      const pct = parseInt($zoomInput.value || "100", 10);
      setZoomDom(canvas, Number.isNaN(pct) ? 100 : pct, $zoomLabel, $viewport);
    };
  }

  // 背景切換（黑/棋盤）
  if ($toggleBG) {
    $toggleBG.onclick = () => {
      const curr = project.canvas.background || "checker";
      project.canvas.background = curr === "black" ? "checker" : "black";
      opts.onPersist();
      opts.onRedraw();
    };
  }
  // 左右鏡射
  if ($toggleMirror) {
    const sync = () => {
      $toggleMirror.textContent = project.canvas.mirrorX ? "鏡射：開" : "鏡射：關";
    };
    sync();
    $toggleMirror.onclick = () => {
      project.canvas.mirrorX = !project.canvas.mirrorX;
      opts.onPersist();
      opts.onRedraw();
      sync();
    };
  }

  // 對外提供可重用的兩個幫手（若別處也要用）
  return {
    ensureCanvasSize: () => ensureCanvasSizeDom(canvas, project),
    setZoom: (pct: number) => setZoomDom(canvas, pct, $zoomLabel, $viewport),
  };
}
