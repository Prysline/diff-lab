// src/ui/presets/index.ts
import { Project } from "../types/models";
import { saveToStorage } from "../state/storage";
import { captureCurrentAsPreset, applyPresetAndSave, applyPreset } from "../core/presets";
import { draw } from "../draw/compositor";
import { bus } from "../lib/bus";
import {
  getPresetExportMode,
  sanitizeFileName,
  supportsDirectoryPicker,
} from "../lib/presetExport";

let _project: Project;
let _canvas: HTMLCanvasElement | null = null;

// UI 狀態
const SELECTED_PRESETS = new Set<string>();

// 可選的匯出 callback（由 main.ts 注入），若未提供則不顯示匯出按鈕或用 fallback
let _onExportSelected: ((ids: string[]) => void) | null = null;

function $(id: string) {
  return document.getElementById(id);
}

// -------- File System Access（僅 Chromium）輔助：記住目錄 handle --------
const HANDLE_DB = "difflab-handles";
const HANDLE_STORE = "handles";
const HANDLE_KEY = "presetExportDir";

type ReadWritePermissionDescriptor = { mode: "readwrite" };

interface PermissionDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission(
    descriptor: ReadWritePermissionDescriptor
  ): Promise<PermissionState>;
  requestPermission(
    descriptor: ReadWritePermissionDescriptor
  ): Promise<PermissionState>;
}

async function openHandleDB(): Promise<IDBDatabase> {
  return await new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDLE_DB, 1);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(HANDLE_STORE);
    };
    req.onsuccess = () => resolve(req.result);
  });
}

async function saveHandle(handle: FileSystemDirectoryHandle) {
  try {
    const db = await openHandleDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HANDLE_STORE, "readwrite");
      tx.objectStore(HANDLE_STORE).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn("save handle failed", e);
  }
}

async function loadHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openHandleDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(HANDLE_STORE, "readonly");
      const req = tx.objectStore(HANDLE_STORE).get(HANDLE_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn("load handle failed", e);
    return null;
  }
}

async function verifyDirPermission(handle: FileSystemDirectoryHandle) {
  try {
    const permissionHandle = handle as PermissionDirectoryHandle;
    const perm = await permissionHandle.queryPermission({ mode: "readwrite" });
    if (perm === "granted") return true;
    const req = await permissionHandle.requestPermission({ mode: "readwrite" });
    return req === "granted";
  } catch {
    return false;
  }
}

async function pickExportDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsDirectoryPicker(window)) return null;

  const prev = await loadHandle();
  if (prev && (await verifyDirPermission(prev))) return prev;
  try {
    const dirHandle = await window.showDirectoryPicker({
      mode: "readwrite",
      startIn: prev ?? "desktop",
    });
    await saveHandle(dirHandle);
    return dirHandle;
  } catch (e) {
    console.warn("directory picker cancelled/failed", e);
    return null;
  }
}

async function exportPresetsAsPng(ids: string[]) {
  if (!_canvas) {
    alert("找不到畫布，無法匯出");
    return;
  }
  if (!ids.length) {
    alert("請先勾選要匯出的 Preset");
    return;
  }
  const exportMode = getPresetExportMode(window);
  const dir = exportMode === "directory" ? await pickExportDirectory() : null;
  if (exportMode === "directory" && !dir) {
    alert("未選擇資料夾，已取消匯出");
    return;
  }

  const ctx = _canvas.getContext("2d")!;
  const backup = JSON.parse(JSON.stringify(_project)) as Project;

  try {
    _canvas.width = _project.canvas.width;
    _canvas.height = _project.canvas.height;

    for (const [index, id] of ids.entries()) {
      const preset = _project.presets.find((p) => p.id === id);
      if (!preset) continue;
      applyPreset(_project, preset);
      draw(_project, ctx);
      const blob = await canvasToPngBlob(_canvas);
      if (!blob) continue;
      const fileName = `${sanitizeFileName(preset.name || preset.id)}_${String(
        index + 1
      ).padStart(2, "0")}.png`;
      if (dir) {
        const fileHandle = await dir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else {
        downloadBlob(blob, fileName);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    }
  } catch (e) {
    console.error("批次匯出 PNG 失敗", e);
    alert("批次匯出失敗，專案狀態已恢復");
  } finally {
    Object.assign(_project, backup);
    draw(_project, ctx);
  }
}

async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  if (typeof canvas.toBlob === "function") {
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }
  const response = await fetch(canvas.toDataURL("image/png"));
  return await response.blob();
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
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
  const $deleteBatch = $("deleteCheckedPresets") as HTMLButtonElement | null;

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
    // 直接在行內提供套用按鈕，此處不再使用
    $apply.style.display = "none";
  }

  if ($rename) {
    $rename.style.display = "none";
  }

  if ($del) {
    // 行內刪除與批次刪除，隱藏舊按鈕
    $del.style.display = "none";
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

  if ($deleteBatch) {
    $deleteBatch.onclick = () => {
      if (SELECTED_PRESETS.size === 0) {
        alert("請先勾選至少一個 Preset 再刪除");
        return;
      }
      if (
        !confirm(
          `確定刪除 ${SELECTED_PRESETS.size} 個預設？此動作無法復原`
        )
      )
        return;
      _project.presets = _project.presets.filter(
        (p) => !SELECTED_PRESETS.has(p.id)
      );
      SELECTED_PRESETS.clear();
      saveToStorage(_project);
      renderPresets(
        $("panelPresets") as HTMLElement,
        _project,
        _onExportSelected || undefined
      );
    };
  }

  if ($export) {
    // 若外部沒提供匯出器，使用內建 PNG 匯出（需 Chromium FSA）
    if (!_onExportSelected) {
      _onExportSelected = (ids: string[]) => {
        exportPresetsAsPng(ids);
      };
    }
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

  if (project.presets.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "尚未儲存差分。調整角色後，將目前狀態存成第一個差分。";
    el.appendChild(empty);
    return;
  }

  for (const p of project.presets) {
    const row = document.createElement("div");
    row.className = "row preset-row";

    // 批次勾勾（供匯出/批量刪除）
    const pick = document.createElement("input");
    pick.type = "checkbox";
    pick.checked = SELECTED_PRESETS.has(p.id);
    pick.onchange = () => {
      if (pick.checked) SELECTED_PRESETS.add(p.id);
      else SELECTED_PRESETS.delete(p.id);
    };
    row.appendChild(pick);

    // 名稱
    const name = document.createElement("div");
    name.className = "preset-name";
    name.textContent = p.name;
    row.appendChild(name);

    // 按鈕群：套用 / 重新命名 / 刪除
    const actions = document.createElement("div");
    actions.className = "row preset-actions";

    const applyBtn = document.createElement("button");
    applyBtn.className = "btn";
    applyBtn.textContent = "套用";
    applyBtn.onclick = () => {
      applyPresetAndSave(project, p);
      bus.emit("PRESET_APPLIED", { id: p.id });
      if (_canvas) draw(project, _canvas.getContext("2d")!);
    };
    actions.appendChild(applyBtn);

    const renameBtn = document.createElement("button");
    renameBtn.className = "btn";
    renameBtn.textContent = "重新命名";
    renameBtn.onclick = () => {
      const n = prompt("新名稱", p.name);
      if (!n) return;
      p.name = n;
      saveToStorage(_project);
      renderPresets(el, _project, _onExportSelected || undefined);
    };
    actions.appendChild(renameBtn);

    const delBtn = document.createElement("button");
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "刪除";
    delBtn.onclick = () => {
      if (!confirm(`確定刪除預設「${p.name}」？`)) return;
      _project.presets = _project.presets.filter((x) => x.id !== p.id);
      SELECTED_PRESETS.delete(p.id);
      saveToStorage(_project);
      renderPresets(el, _project, _onExportSelected || undefined);
    };
    actions.appendChild(delBtn);

    row.appendChild(actions);
    el.appendChild(row);
  }
}
