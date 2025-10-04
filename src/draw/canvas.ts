import { Project } from "../types/models";

export interface CanvasEnv {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  setBackground(mode: Project["canvas"]["background"]): void;
  setViewScale(scale: number): void;
  resize(w: number, h: number): void;
  setZoom(pct: number, viewport: HTMLElement, labelEl: HTMLElement): void;
}

/** 建立畫布環境：處理預覽縮放與背景（不改輸出解析度） */
export function createCanvasEnv(canvas: HTMLCanvasElement, initialBg: Project["canvas"]["background"]): CanvasEnv {
  const context = canvas.getContext("2d")!;
  let viewScale = 1;

  function setBackground(mode: "checker"|"black"|"white") {
    if (mode === "black") {
      canvas.style.background = "#000";
    } else if (mode === "white") {
      canvas.style.background = "#fff";
    } else {
      canvas.style.background = "conic-gradient(#777 0 25%, #999 0 50%, #777 0 75%, #999 0) center/20px 20px";
    }
  }

  function setViewScale(scale: number) {
    viewScale = Math.max(0.1, Math.min(8, scale));
    canvas.style.transform = `scale(${viewScale})`;
    canvas.style.transformOrigin = "top center";
  }

  function resize(w: number, h: number) {
    canvas.width = Math.max(1, Math.floor(w));
    canvas.height = Math.max(1, Math.floor(h));
  }

  function setZoom(pct: number, viewport: HTMLElement, labelEl: HTMLElement) {
    const s = Math.max(0.1, Math.min(8, pct / 100));
    setViewScale(s);
    labelEl.textContent = `${Math.round(s * 100)}%`;
    viewport.scrollTop = 0; // 頂對齊
  }

  setBackground(initialBg);
  setViewScale(1);

  return { canvas, context, setBackground, setViewScale, resize, setZoom };
}
