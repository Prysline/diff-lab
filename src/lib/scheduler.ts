let rafId = 0;
let redrawCb: (() => void) | null = null;

/** 由 main.ts 註冊真正的重繪函式（會被排程呼叫） */
export function setRedraw(fn: () => void) {
  redrawCb = fn;
}

/** 排程一次重繪（同一幀只會執行一次） */
export function scheduleDraw() {
  if (!redrawCb) return;
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    try {
      redrawCb && redrawCb();
    } catch {}
  });
}

/** 立即重繪（必要時手動同步刷新） */
export function flushDraw() {
  if (!redrawCb) return;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  redrawCb();
}
