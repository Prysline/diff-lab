import { applyPreset } from "../core/presets";
import { saveToStorage } from "../state/storage";
import { Project, SelectionSnapshot } from "../types/models";
import { draw } from "./compositor";

/** 做檔名清潔（中/英/數/底線/連字號保留） */
function nameSafe(s: string) {
  return String(s ?? "").replace(/[^\w\-\u4e00-\u9fa5]+/g, "_");
}

/** 取回「目前狀態快照」，以便匯出後還原 */
function snapshotNow(project: Project) {
  const selections: SelectionSnapshot = JSON.parse(JSON.stringify(project.selections));
  const layers = project.layers.map(L => ({
    id: L.id,
    visible: L.visible,
    opacity: L.opacity,
    blendMode: L.blendMode,
    maskId: L.maskId ?? null,
    maskMode: L.maskMode ?? "alpha",
    maskInvert: L.maskInvert,
    transform: L.transform
  }));
  return { selections, layers };
}

/** 從快照還原 */
function restoreFromSnapshot(project: Project, snap: ReturnType<typeof snapshotNow>) {
  project.selections = snap.selections;
  for (const L of project.layers) {
    const s = snap.layers.find(x => x.id === L.id);
    if (!s) continue;
    L.visible = s.visible;
    L.opacity = s.opacity;
    L.blendMode = s.blendMode;
    L.maskId = s.maskId;
    L.maskMode = s.maskMode;
    L.maskInvert = s.maskInvert;
    L.transform = s.transform;
  }
}

/** 匯出單張 PNG（目前畫面） */
export async function exportSinglePNG(project: Project, canvas: HTMLCanvasElement, fileBase?: string) {
  const ctx = canvas.getContext("2d")!;
  draw(project, ctx);
  const filename = `${nameSafe(fileBase ?? project.meta?.name ?? "image")}_${Date.now()}.png`;

  await new Promise<void>((resolve) => {
    if (canvas.toBlob) {
      canvas.toBlob((b) => {
        if (!b) {
          const a = document.createElement("a");
          a.href = canvas.toDataURL("image/png");
          a.download = filename;
          a.click();
          return resolve();
        }
        const url = URL.createObjectURL(b);
        const a = document.createElement("a");
        a.href = url; a.download = filename; a.click();
        setTimeout(() => { URL.revokeObjectURL(url); resolve(); }, 0);
      }, "image/png");
    } else {
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = filename;
      a.click();
      resolve();
    }
  });
}

/** 匯出所選 Preset 成為連續 PNG 檔案（逐一下載） */
export async function exportPresets(
  project: Project,
  canvas: HTMLCanvasElement,
  presetIds: string[]
) {
  if (!presetIds.length) return;
  const ctx = canvas.getContext("2d")!;
  const original = snapshotNow(project);

  let idx = 1;
  for (const pid of presetIds) {
    const preset = project.presets.find((p) => p.id === pid);
    if (!preset) continue;

    // 套用、重繪
    applyPreset(project, preset);
    draw(project, ctx);

    // 下載
    const filename =
      nameSafe(project.meta?.name || "project") +
      "_" +
      nameSafe(preset.name) +
      "_" +
      String(idx).padStart(2, "0") +
      ".png";

    await new Promise<void>((resolve) => {
      if (canvas.toBlob) {
        canvas.toBlob((b) => {
          if (!b) {
            const a = document.createElement("a");
            a.href = canvas.toDataURL("image/png");
            a.download = filename;
            a.click();
            return resolve();
          }
          const url = URL.createObjectURL(b);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          setTimeout(() => {
            URL.revokeObjectURL(url);
            resolve();
          }, 0);
        }, "image/png");
      } else {
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = filename;
        a.click();
        resolve();
      }
    });

    idx++;
  }

  // 還原狀態與畫面
  restoreFromSnapshot(project, original);
  saveToStorage(project);
  draw(project, ctx);
}
