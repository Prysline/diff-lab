// src/ui/presets/index.ts
import { Project, Preset } from "../types/models";
import { saveToStorage } from "../state/storage";
import { captureCurrentAsPreset, applyPresetAndSave } from "../core/presets";
import { draw } from "../draw/compositor";
import { bus } from "../lib/bus";

let _project: Project;
let _canvas: HTMLCanvasElement | null = null;

// UI 狀態
let selectedPresetId: string | null = null;
const SELECTED_PRESETS = new Set<string>();

// 可選的匯出 callback（由 main.ts 注入），若未提供則不顯示匯出按鈕或用 fallback
let _onExportSelected: ((ids: string[]) => void) | null = null;

function $(id: string) {
  return document.getElementById(id);
}

/** 初始化（只做一次）：註冊按鈕事件、共用區塊 */
export function initPresetsUI(
  project: Project,
  canvas?: HTMLCanvasElement,
  onExportSelected?: (ids: string[]) => void
) {
  _project = project;
  _canvas = canvas ?? null;
  _onExportSelected = onExportSelected ?? null;

  const $create = $("createPresetFromCurrent") as HTMLButtonElement | null;
  const $name = $("newPresetName") as HTMLInputElement | null;
  const $apply = $("applySelectedPreset") as HTMLButtonElement | null;
  const $rename = $("renameSelectedPreset") as HTMLButtonElement | null;
  const $del = $("deleteSelectedPreset") as HTMLButtonElement | null;
  const $selAll = $("selectAllPresets") as HTMLButtonElement | null;
  const $selNone = $("selectNoPresets") as HTMLButtonElement | null;
  const $export = $("exportSelectedPresets") as HTMLButtonElement | null;

  if ($create) {
    $create.onclick = () => {
      const name = $name?.value.trim() || "未命名差分";
      const p = captureCurrentAsPreset(_project, name);
      _project.presets.push(p);
      saveToStorage(_project);
      renderPresets(
        $("panelPresets") as HTMLElement,
        _project,
        _onExportSelected || undefined
      );
      // 不強制選中；由使用者自行選取
    };
  }

  if ($apply) {
    $apply.onclick = () => {
      if (!selectedPresetId) return;
      const p = _project.presets.find((x) => x.id === selectedPresetId);
      if (!p) return;
      applyPresetAndSave(_project, p);
      // 通知其他面板（Parts/Layers）自行重繪
      bus.emit("PRESET_APPLIED", { id: p.id });
      if (_canvas) draw(_project, _canvas.getContext("2d")!);
    };
  }

  if ($rename) {
    $rename.onclick = () => {
      if (!selectedPresetId) return;
      const p = _project.presets.find((x) => x.id === selectedPresetId);
      if (!p) return;
      const n = prompt("新名稱", p.name);
      if (!n) return;
      p.name = n;
      saveToStorage(_project);
      renderPresets(
        $("panelPresets") as HTMLElement,
        _project,
        _onExportSelected || undefined
      );
    };
  }

  if ($del) {
    $del.onclick = () => {
      if (!selectedPresetId) return;
      _project.presets = _project.presets.filter(
        (x) => x.id !== selectedPresetId
      );
      SELECTED_PRESETS.delete(selectedPresetId);
      selectedPresetId = null;
      saveToStorage(_project);
      renderPresets(
        $("panelPresets") as HTMLElement,
        _project,
        _onExportSelected || undefined
      );
    };
  }

  if ($selAll) {
    $selAll.onclick = () => {
      _project.presets.forEach((p) => SELECTED_PRESETS.add(p.id));
      renderPresets(
        $("panelPresets") as HTMLElement,
        _project,
        _onExportSelected || undefined
      );
    };
  }

  if ($selNone) {
    $selNone.onclick = () => {
      SELECTED_PRESETS.clear();
      renderPresets(
        $("panelPresets") as HTMLElement,
        _project,
        _onExportSelected || undefined
      );
    };
  }

  if ($export) {
    // 若外部沒提供匯出器，你可以選擇：隱藏按鈕或提供 fallback
    if (!_onExportSelected) $export.style.display = "none";
    $export.onclick = () => {
      if (SELECTED_PRESETS.size === 0) {
        alert("請先勾選至少一個 Preset");
        return;
      }
      const ids = Array.from(SELECTED_PRESETS);
      _onExportSelected?.(ids);
    };
  }
}

/** 渲染 Presets 清單（可重覆呼叫） */
export function renderPresets(
  el: HTMLElement,
  project: Project,
  onExportSelected?: (ids: string[]) => void
) {
  _project = project;
  if (onExportSelected) _onExportSelected = onExportSelected;

  el.innerHTML = "";

  for (const p of project.presets) {
    const row = document.createElement("div");
    row.className = "row";

    // 批次勾勾
    const pick = document.createElement("input");
    pick.type = "checkbox";
    pick.checked = SELECTED_PRESETS.has(p.id);
    pick.onchange = () => {
      if (pick.checked) SELECTED_PRESETS.add(p.id);
      else SELECTED_PRESETS.delete(p.id);
    };
    row.appendChild(pick);

    // 單選「準備套用」
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "preset";
    radio.checked = p.id === selectedPresetId;
    radio.onchange = () => {
      selectedPresetId = p.id;
    };
    row.appendChild(radio);

    // 名稱
    const name = document.createElement("div");
    name.textContent = p.name;
    name.style.flex = "1";
    row.appendChild(name);

    // 套用
    const btn = document.createElement("button");
    btn.className = "btn";
    btn.textContent = "套用";
    btn.onclick = () => {
      applyPresetAndSave(project, p);
      bus.emit("PRESET_APPLIED", { id: p.id });
      if (_canvas) draw(project, _canvas.getContext("2d")!);
    };
    row.appendChild(btn);

    el.appendChild(row);
  }
}
