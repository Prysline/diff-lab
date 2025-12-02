import {
  Project,
  Preset,
  LayerOverride,
  SelectionSnapshot,
} from "../types/models";
import { saveToStorage } from "../state/storage";
import { applySelectionsToLayers } from "../core/applySelections";

/** 建立目前狀態的 LayerOverrides（完整快照） */
export function captureLayerOverrides(project: Project): LayerOverride[] {
  return project.layers.map((L) => ({
    id: L.id,
    patch: {
      visible: L.visible,
      opacity: L.opacity,
      blendMode: L.blendMode,
      maskId: L.maskId ?? null,
      maskMode: L.maskMode ?? "alpha",
      maskInvert: L.maskInvert,
      transform: L.transform,
    },
  }));
}

/** 深拷貝 selections，避免共享參考 */
export function cloneSelections(sel: SelectionSnapshot): SelectionSnapshot {
  return JSON.parse(JSON.stringify(sel)) as SelectionSnapshot;
}

/** 擷取目前狀態為一個 Preset 物件（不 push，交由呼叫端決定） */
export function captureCurrentAsPreset(project: Project, name: string): Preset {
  const id = `preset_${Math.random().toString(36).slice(2, 8)}`;
  const selections = cloneSelections(project.selections);
  const layerOverrides = captureLayerOverrides(project);
  return {
    id,
    name,
    selections,
    layerOverrides,
    mirrorX: !!project.canvas.mirrorX,
  };
}

/** 將指定 Preset 套用到 project（不處理 UI、僅資料），並呼叫 applySelectionsToLayers */
export function applyPreset(project: Project, preset: Preset) {
  // 1) 恢復選取狀態
  project.selections = cloneSelections(preset.selections);
  // 1.1) Canvas 鏡射
  if (typeof preset.mirrorX === "boolean") {
    project.canvas.mirrorX = preset.mirrorX;
  }

  // 2) 覆寫圖層參數
  const byId = new Map(project.layers.map((L) => [L.id, L]));
  for (const ov of preset.layerOverrides || []) {
    const L = byId.get(ov.id);
    if (!L) continue;
    Object.assign(L, ov.patch);
  }

  // 3) 依選取狀態套用到圖層可視等（你的模組負責實作）
  applySelectionsToLayers(project);
}

/** 套用並存檔（供 UI 使用） */
export function applyPresetAndSave(project: Project, preset: Preset) {
  applyPreset(project, preset);
  saveToStorage(project);
}
