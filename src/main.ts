// src/main.ts
import type { Layer, Project } from "./types/models";
import "bootstrap-icons/font/bootstrap-icons.css";

// UI modules
import { renderPartList, renderParts } from "./ui/parts/parts";
import { renderVariants } from "./ui/parts/variants";
import { initMasksUI, renderMasks } from "./ui/masks";
import { initPresetsUI, renderPresets } from "./ui/presets";
import { initDrawer, openDrawer } from "./ui/drawer";
// Layers（若你已完成拆分）
import { initLayersUI, renderLayers } from "./ui/layers";

// 專案 I/O / 共同工具
import {
  saveToStorage,
  loadFromStorage,
  importProjectJSON,
  exportProjectJSON,
} from "./state/storage";
import { serializeProjectForSave } from "./state/persist";
import {
  loadLayerFile,
  loadMaskFile,
  assetsRuntime,
  clearAllAssetRuntime,
} from "./state/assets";
import { demoProject, emptyProject, migrate } from "./state/project";
import { applySelectionsToLayers } from "./core/applySelections";
import { bus } from "./lib/bus";
import { renderPartEditor } from "./ui/parts/partEditor";
import { scheduleDraw, setRedraw } from "./lib/scheduler";
import { draw } from "./draw/compositor";

// ---- DOM helpers（雙路相容：新舊 id 都試一次） ----
const $ = (id: string) => document.getElementById(id);

// ---- App 級共享狀態/函式 ----
let project: Project;
let canvas: HTMLCanvasElement;
let canvasContext: CanvasRenderingContext2D;
const MIN_PREVIEW_ZOOM = 25;
const MAX_PREVIEW_ZOOM = 400;
const DEFAULT_PREVIEW_ZOOM = 100;
let previewZoomPercent = DEFAULT_PREVIEW_ZOOM;

// 集中重繪，給各模組呼叫
function redraw() {
  scheduleDraw();
}

// 集中存檔，順手帶上 assetsRuntime 的 dataURL 暫存，確保 blob 轉 dataURL
function persist() {
  try {
    const clean = serializeProjectForSave(project, {
      layerLastDataURL: assetsRuntime.layerLastDataURL,
      maskLastDataURL: assetsRuntime.maskLastDataURL,
    });
    localStorage.setItem("difflab-project", JSON.stringify(clean));
  } catch (e) {
    // silent
  }
}

// ---- 視覺/畫布工具：以你現有 draw/canvas.ts 為主，這裡只做最小管控 ----
function ensureCanvasSizeFromProject() {
  canvas.width = project.canvas.width;
  canvas.height = project.canvas.height;
  applyPreviewScale();
  redraw();
}

function applyPreviewScale() {
  const scale = previewZoomPercent / 100;
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  canvas.style.removeProperty("transform");
  canvas.style.removeProperty("transform-origin");
}

function setPreviewZoom(pct: number, resetScroll = true) {
  const normalized = Number.isFinite(pct)
    ? Math.min(MAX_PREVIEW_ZOOM, Math.max(MIN_PREVIEW_ZOOM, Math.round(pct)))
    : DEFAULT_PREVIEW_ZOOM;
  previewZoomPercent = normalized;

  const slider = $("previewZoom") as HTMLInputElement | null;
  const input = $("previewZoomInput") as HTMLInputElement | null;
  if (slider) slider.value = String(normalized);
  if (input) input.value = String(normalized);

  applyPreviewScale();

  const viewport = $("previewViewport") as HTMLElement;
  if (resetScroll) viewport.scrollTop = 0;
}

// ---- 初始化各 UI 模組 ----
function initPanels() {
  // Parts
  const partListEl = $("partsList") as HTMLElement;
  renderParts(
    {
      panelEl: $("panelParts") as HTMLElement,
      toolsRowEl: $("panelPartsTools") as HTMLElement,
      listEl: partListEl,
      partEditorEl: $("partEditor") as HTMLElement,
    },
    project
  );

  // Layers
  const layersEl = $("panelLayers") as HTMLElement;
  // 取得 Layers 相關控制節點（雙路相容）
  const filterSel = $("layerGroupFilter");
  const onlyVisibleChk = $("filterVisibleLayersOnly") as HTMLInputElement;
  const toggleBulkBtn = $("toggleLayersBulkMode") as HTMLButtonElement;
  const bulkToolbar = $("layersBulkToolbar") as HTMLElement;
  const delPickedBtn = $("deleteSelectedLayers") as HTMLButtonElement;
  const pickAllBtn = $("selectAllLayers") as HTMLButtonElement;
  const pickNoneBtn = $("selectNoLayers") as HTMLButtonElement;
  const addLayerBtn = $("addLayerButton") as HTMLButtonElement;
  const newLayerZInput = $("newLayerZIndex") as HTMLInputElement;
  const reorderZBtn = $("reorderLayersByZIndex") as HTMLButtonElement;
  const refreshLayersUIButton = $("refreshLayersUI") as HTMLButtonElement;
  const toggleAllGroupsBtn = $(
    "toggleLayerGroupsCollapse"
  ) as HTMLButtonElement;

  const groupsDatalist = $("layerGroupsDatalist") as HTMLDataListElement | null;

  initLayersUI(project, canvasContext);
  renderLayers(project); // 首次渲染

  // Masks
  const masksPanel = $("panelMasks") as HTMLElement;
  initMasksUI(project, {
    panelEl: masksPanel,
    canvas,
    onRefreshLayers: () => renderLayers(project),
    onPersist: () => persist(),
  });
  renderMasks();

  // Presets
  initPresetsUI(project, canvas);
  renderPresets($("panelPresets") as HTMLElement, project);

  initDrawer({
    project,
    canvas,
    onPersist: () => persist(),
    onRefreshParts: () => renderPartList(partListEl, project),
    onRefreshLayers: () => renderLayers(project),
  });
}

// ---- 畫布/工具列事件 ----
function initCanvasAndToolbar() {
  // 尺寸預設選單
  const sizePreset = $("canvasSizePreset") as HTMLSelectElement;
  const customSizeWrap = $("canvasCustomSize") as HTMLElement;
  const inputW = $("canvasWidth") as HTMLInputElement;
  const inputH = $("canvasHeight") as HTMLInputElement;
  const applySizeBtn = $("applyCanvasSize") as HTMLButtonElement;

  // 依當前畫布尺寸自動選取預設，若無則顯示 custom 並帶入值
  const syncCanvasSizeUI = () => {
    const key = `${project.canvas.width}x${project.canvas.height}`;
    const hit =
      sizePreset &&
      Array.from(sizePreset.options).find((opt) => opt.value === key);
    if (hit) {
      sizePreset.value = key;
      customSizeWrap?.classList.add("is-hidden");
    } else {
      sizePreset.value = "custom";
      customSizeWrap?.classList.remove("is-hidden");
      if (inputW) inputW.value = String(project.canvas.width);
      if (inputH) inputH.value = String(project.canvas.height);
    }
  };
  syncCanvasSizeUI();

  sizePreset.onchange = () => {
    if (sizePreset.value === "custom") {
      customSizeWrap.classList.remove("is-hidden");
      return;
    }
    customSizeWrap.classList.add("is-hidden");
    const [w, h] = sizePreset.value.split("x").map((n) => parseInt(n, 10));
    project.canvas.width = w;
    project.canvas.height = h;
    ensureCanvasSizeFromProject();
    persist();
    redraw();
    syncCanvasSizeUI();
  };

  applySizeBtn.onclick = () => {
    project.canvas.width = parseInt(inputW.value || "800", 10);
    project.canvas.height = parseInt(inputH.value || "1200", 10);
    ensureCanvasSizeFromProject();
    persist();
    redraw();
    syncCanvasSizeUI();
  };

  const zoom = $("previewZoom") as HTMLInputElement;
  const zoomInput = $("previewZoomInput") as HTMLInputElement;
  const resetZoom = $("resetPreviewZoom") as HTMLButtonElement;
  zoom.oninput = () => setPreviewZoom(Number(zoom.value));
  zoomInput.oninput = () => {
    const value = Number(zoomInput.value);
    if (value >= MIN_PREVIEW_ZOOM && value <= MAX_PREVIEW_ZOOM) {
      setPreviewZoom(value);
    }
  };
  zoomInput.onchange = () =>
    setPreviewZoom(
      zoomInput.value === "" ? previewZoomPercent : Number(zoomInput.value)
    );
  zoomInput.onkeydown = (event) => {
    if (event.key === "Enter") zoomInput.blur();
  };
  resetZoom.onclick = () => setPreviewZoom(DEFAULT_PREVIEW_ZOOM);

  const toggleBG = $("toggleBackground") as HTMLButtonElement;
  toggleBG.onclick = () => {
    project.canvas.background =
      project.canvas.background === "black" ? "checker" : "black";
    persist();
    redraw();
  };
  const toggleMirror = $("toggleMirrorX") as HTMLButtonElement;
  if (toggleMirror) {
    const syncMirrorLabel = () => {
      toggleMirror.textContent = project.canvas.mirrorX ? "鏡射：開" : "鏡射：關";
    };
    syncMirrorLabel();
    toggleMirror.onclick = () => {
      project.canvas.mirrorX = !project.canvas.mirrorX;
      persist();
      redraw();
      syncMirrorLabel();
    };
  }

  // 匯出單張
  const exportPNG = $("exportSingle") as HTMLButtonElement;
  exportPNG.onclick = () => {
    redraw();
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    const name = project.meta?.name || "image";
    a.download = `${name}_${Date.now()}.png`;
    a.click();
  };
}

// ---- 專案存取（JSON）與快速操作 ----
function initProjectIOButtons() {
  // 儲存到瀏覽器
  const saveBtn = $("saveProjectLocal") as HTMLButtonElement;
  saveBtn.onclick = () => {
    persist();
    flash("已儲存到瀏覽器");
  };

  // 匯出 JSON
  const exportBtn = $("exportProjectJSON") as HTMLButtonElement;
  exportBtn.onclick = () => {
    const clean = serializeProjectForSave(project, {
      layerLastDataURL: assetsRuntime.layerLastDataURL,
      maskLastDataURL: assetsRuntime.maskLastDataURL,
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(clean, null, 2)], { type: "application/json" })
    );
    a.download = (project.meta?.name || "project") + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  };

  // 匯入 JSON
  const importBtn = $("importProjectButton") as HTMLButtonElement;
  const importInput = $("importProjectJSON") as HTMLInputElement;
  importBtn.onclick = () => {
    importInput.value = "";
    importInput.click();
  };
  importInput.addEventListener(
    "click",
    () => {
      importInput.value = "";
    },
    { capture: true }
  );
  importInput.onchange = async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const next = await importProjectJSON(file);
      project = migrate(next);
      persist();
      bootstrap(true);
    } catch (e) {
      console.error(e);
      alert("JSON 解析失敗");
    }
  };

  // 重設
  const resetBtn = $("resetProject") as HTMLButtonElement;
  resetBtn.onclick = () => {
    if (!confirm("重設並清空 LocalStorage？")) return;
    localStorage.removeItem("difflab-project");
    clearAllAssetRuntime();
    project = emptyProject();
    bootstrap(true);
  };

  // Demo
  const demoBtn = $("loadDemoProject") as HTMLButtonElement;
  demoBtn.onclick = () => {
    clearAllAssetRuntime();
    project = demoProject();
    persist();
    bootstrap(true);
  };
}

// ---- 小提醒 ----
function flash(msg: string) {
  const b = document.createElement("div");
  b.className = "toast";
  b.setAttribute("role", "status");
  b.textContent = msg;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 1200);
}

let busSubscribed = false;

function subscribeBus() {
  if (busSubscribed) return;
  busSubscribed = true;
  const partListEl = $("partsList") as HTMLElement;

  // 畫布
  bus.on("CANVAS_RESIZED", ({ width, height }) => {
    ensureCanvasSizeFromProject();
    persist();
    redraw();
  });
  bus.on("BACKGROUND_TOGGLED", () => {
    persist();
    redraw();
  });
  bus.on("PREVIEW_ZOOM_CHANGED", () => {
    /* 僅 UI 效果，無需 persist */
  });
  bus.on("DRAW_REQUESTED", () => redraw());

  // 部件與變體
  bus.on("PART_SELECTION_CHANGED", () => {
    applySelectionsToLayers(project);
    persist();
    renderLayers(project);
    renderPartList(partListEl, project);
    redraw();
  });
  bus.on("PART_UPDATED", ({ patch }) => {
    if (patch.name || patch.mode) renderPartList(partListEl, project);
    if (patch.mode) {
      applySelectionsToLayers(project);
      persist();
      renderLayers(project);
      redraw();
    }
  });
  bus.on("VARIANT_ADDED", ({ partId, variantId }) => {
    renderPartList(partListEl, project);
  });
  bus.on("VARIANT_TOGGLED", () => {
    applySelectionsToLayers(project);
    persist();
    renderLayers(project);
    renderPartList(partListEl, project);
    redraw();
  });
  bus.on("VARIANT_BOUND_LAYERS_CHANGED", () => {
    applySelectionsToLayers(project);
    persist();
    renderLayers(project);
    redraw();
  });
  bus.on("VARIANT_ATTACHMENT_TOGGLED", () => {
    applySelectionsToLayers(project);
    persist();
    renderLayers(project);
    redraw();
  });
  bus.on("PART_EDIT_OPENED", ({ partId }) => {
    ($("partEditor") as HTMLElement).classList.remove("hidden");
    renderPartEditor($("partEditor") as HTMLElement, project, partId);
  });
  bus.on("VARIANT_UPDATED", () => {
    renderPartList(partListEl, project);
    persist();
  });
  bus.on("VARIANT_ADDED", ({ partId }) => {
    renderPartList(partListEl, project);
    const editorEl = $("partEditor") as HTMLElement;
    if (editorEl && !editorEl.classList.contains("hidden")) {
      renderPartEditor(editorEl, project, partId);
    }
    persist();
  });
  bus.on("OPEN_DRAWER", ({ kind, variantId, layerId, partId }) => {
    if (kind === "variantAttach" && variantId) openDrawer("variantAttach", { variantId });
    if (kind === "variantBind" && variantId) openDrawer("variantBind", { variantId });
    if (kind === "layerBind" && layerId) openDrawer("layerBind", { layerId });
    if (kind === "variantQuickCreate" && partId) openDrawer("variantQuickCreate", { partId });
  });

  // 圖層
  bus.on("LAYER_ADDED", () => {
    persist();
    renderLayers(project);
    redraw();
  });
  bus.on("LAYER_UPDATED", () => {
    persist();
    renderLayers(project);
    redraw();
  });
  bus.on("LAYER_DELETED", () => {
    persist();
    renderLayers(project);
    redraw();
  });
  bus.on("LAYERS_BULK_DELETED", () => {
    persist();
    renderLayers(project);
    redraw();
  });
  bus.on("LAYERS_REORDERED", () => {
    persist();
    renderLayers(project);
    redraw();
  });

  // 遮罩
  bus.on("MASK_ADDED", () => {
    persist();
    renderMasks();
    renderLayers(project);
    redraw();
  });
  bus.on("MASK_UPDATED", () => {
    persist();
    renderMasks();
    renderLayers(project);
    redraw();
  });
  bus.on("MASK_DELETED", () => {
    persist();
    renderMasks();
    renderLayers(project);
    redraw();
  });

  // Presets
  bus.on("PRESET_CREATED", () => {
    persist();
    renderPresets($("presetsList") as HTMLElement, project);
  });
  bus.on("PRESET_APPLIED", () => {
    applySelectionsToLayers(project);
    persist();
    renderPartList(partListEl, project);
    renderLayers(project);
    redraw();
  });
  bus.on("PRESET_RENAMED", () => {
    persist();
    renderPresets($("presetsList") as HTMLElement, project);
  });
  bus.on("PRESET_DELETED", () => {
    persist();
    renderPresets($("presetsList") as HTMLElement, project);
  });
  // bus.on("PRESETS_EXPORTED", ({ ids }) => exportSelectedPresets(ids));

  // 專案
  bus.on("PROJECT_SAVED", () => {
    /* 已 persist */
  });
  bus.on("PROJECT_LOADED", () => {
    /* bootstrap 中處理 */
  });
}

// ---- 進入點 ----
function bootstrap(skipLoad = false) {
  // 1) 載入/建立 project
  const TARGET_VERSION = "0.5.1" as const;

  const loaded = skipLoad ? null : loadFromStorage();
  const base: Project = skipLoad ? project : loaded ?? emptyProject();

  // 若不是目標版就遷移，否則直接使用
  project = base.meta?.version === TARGET_VERSION ? base : migrate(base);
  applySelectionsToLayers(project);

  // 2) 畫布
  canvas = $("canvasPreview") as HTMLCanvasElement;
  if (!canvas) throw new Error("找不到畫布節點 #canvas / #canvasPreview");
  canvasContext = canvas.getContext("2d")!;
  ensureCanvasSizeFromProject();
  setPreviewZoom(100);

  // 3) 綁 UI
  initCanvasAndToolbar();
  initProjectIOButtons();
  initPanels();

  subscribeBus();

  // 註冊全域重繪回呼（給 scheduler 使用）
  setRedraw(() => draw(project, canvasContext));

  // 4) 首次重繪
  redraw();
}

// 啟動
document.addEventListener("DOMContentLoaded", () => bootstrap());
