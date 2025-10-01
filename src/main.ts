// src/main.ts
import type { Layer, Project } from "./types/models";
import { draw } from "./draw/compositor";

// UI modules
import { renderParts } from "./ui/parts";
import { renderVariants } from "./ui/variants";
import { initMasksUI, renderMasks } from "./ui/masks";
import { initPresetsUI, renderPresets } from "./ui/presets";
import { initDrawer } from "./ui/drawer";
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

// 若你已有 state/project.ts 提供 Default Project，請改用該 export
function createDefaultProject(): Project {
  return {
    canvas: { width: 800, height: 1200, scale: 1, background: "checker" },
    parts: [],
    variants: [],
    layers: [],
    masks: [],
    presets: [],
    selections: { parts: {}, variants: {} },
    meta: {
      version: "0.5",
      createdAt: new Date().toISOString(),
      name: "DiffLab Project",
    },
  };
}

// ---- DOM helpers（雙路相容：新舊 id 都試一次） ----
const $ = (id: string) => document.getElementById(id);
function pick<T extends HTMLElement>(...ids: string[]): T {
  for (const id of ids) {
    const el = $(id) as T | null;
    if (el) return el;
  }
  throw new Error(`Missing element: ${ids.join(" | ")}`);
}

// ---- App 級共享狀態/函式 ----
let project: Project;
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;

// 集中重繪，給各模組呼叫
function redraw() {
  draw(project, ctx);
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
}

function setPreviewZoom(pct: number) {
  const s = Math.max(0.01, pct / 100);
  const label = pick<HTMLElement>("previewZoomLabel", "zoomLabel");
  label.textContent = `${Math.round(pct)}%`;

  // 預覽容器
  const viewport = pick<HTMLElement>("previewViewport", "previewWrap");
  canvas.style.transformOrigin = "top center";
  canvas.style.transform = `scale(${s})`;
  viewport.scrollTop = 0; // 維持頂對齊
}

// ---- 規範化舊資料：補齊新欄位、移除廢欄位 ----
function normalizeProjectShape(p: Project): Project {
  p.masks ||= [];
  p.layers ||= [];
  p.parts ||= [];
  p.variants ||= [];
  p.presets ||= [];
  p.selections ||= { parts: {}, variants: {} as Record<string, boolean> };

  // Layer 正規化：移除 asMask 舊欄位、補 mask/group 欄位
  for (const L of p.layers) {
    if (typeof (L as any).asMask !== "undefined") {
      delete (L as any).asMask; // 明確清掉
    }
    if (!("visible" in L)) (L as Layer).visible = true;
    if (typeof L.opacity !== "number") L.opacity = 1;
    if (!("blendMode" in L)) (L as Layer).blendMode = "source-over" as any;
    if (!("zIndex" in L)) (L as Layer).zIndex = 0;
    if (!("maskMode" in L)) (L as Layer).maskMode = "alpha";
    if (!("maskId" in L)) (L as Layer).maskId = null;
    if (!("maskSource" in (L as any))) (L as any).maskSource = "image";
    if (!Array.isArray((L as any).maskGroups)) (L as any).maskGroups = [];
    if (!("group" in L)) (L as any).group = "";
  }

  // Variant 正規化：新版欄位
  for (const v of p.variants) {
    if (!Array.isArray((v as any).boundLayers)) (v as any).boundLayers = [];
    if (!Array.isArray((v as any).attachments)) (v as any).attachments = [];
    // 移除舊欄位
    delete (v as any).linkedLayers;
    delete (v as any).attachLayers;
  }

  // Selection 正規化
  p.selections.parts ||= {};
  p.selections.variants ||= {};
  return p;
}

// ---- 初始化各 UI 模組 ----
function initPanels() {
  // Parts
  const partsEl = pick<HTMLElement>("parts", "panelParts");
  renderParts(partsEl, project);

  // Variants（若你的 UI 沒獨立面板，可保留但不掛任何節點）
  const variantsEl = document.getElementById("variants");
  if (variantsEl) renderVariants(variantsEl, project);

  // Layers
  const layersEl = pick<HTMLElement>("layers", "panelLayers");
  // 取得 Layers 相關控制節點（雙路相容）
  const filterSel = pick<HTMLSelectElement>("groupFilter", "layerGroupFilter");
  const onlyVisibleChk = pick<HTMLInputElement>(
    "onlyVisible",
    "filterVisibleLayersOnly"
  );
  const toggleBulkBtn = pick<HTMLButtonElement>(
    "toggleBulk",
    "toggleLayersBulkMode"
  );
  const bulkToolbar = pick<HTMLElement>("bulkBtns", "layersBulkToolbar");
  const delPickedBtn = pick<HTMLButtonElement>(
    "deletePicked",
    "deleteSelectedLayers"
  );
  const pickAllBtn = pick<HTMLButtonElement>("pickAll", "selectAllLayers");
  const pickNoneBtn = pick<HTMLButtonElement>("pickNone", "selectNoLayers");
  const addLayerBtn = pick<HTMLButtonElement>("addLayer", "addLayerButton");
  const newLayerZInput = pick<HTMLInputElement>("newLayerZ", "newLayerZIndex");
  const reorderZBtn = pick<HTMLButtonElement>(
    "reorderZ",
    "reorderLayersByZIndex"
  );
  const refreshLayersUIButton = pick<HTMLButtonElement>(
    "refreshUI",
    "refreshLayersUI"
  );
  const toggleAllGroupsBtn = pick<HTMLButtonElement>(
    "toggleAllGroups",
    "toggleLayerGroupsCollapse"
  );
  const groupsDatalist = document.getElementById(
    "layerGroupsDatalist"
  ) as HTMLDataListElement | null;

  initLayersUI(project, ctx);
  renderLayers(project); // 首次渲染

  // Masks
  const masksPanel = pick<HTMLElement>("masksList", "panelMasks");
  initMasksUI(project, {
    panelEl: masksPanel,
    canvas,
    onRefreshLayers: () => renderLayers(project),
    onPersist: () => persist(),
  });
  renderMasks();

  // Presets
  initPresetsUI(project, canvas);
  renderPresets(pick<HTMLElement>("presets", "panelPresets"), project);

  initDrawer({
    project,
    canvas,
    onPersist: () => persist(),
    onRefreshParts: () => renderParts(partsEl, project),
    onRefreshLayers: () => renderLayers(project),
  });
}

// ---- 畫布/工具列事件 ----
function initCanvasAndToolbar() {
  // 尺寸預設選單
  const sizePreset = pick<HTMLSelectElement>("sizePreset", "canvasSizePreset");
  const customSizeWrap = pick<HTMLElement>("customSize", "canvasCustomSize");
  const inputW = pick<HTMLInputElement>("w", "canvasWidth");
  const inputH = pick<HTMLInputElement>("h", "canvasHeight");
  const applySizeBtn = pick<HTMLButtonElement>("applySize", "applyCanvasSize");

  sizePreset.onchange = () => {
    if (sizePreset.value === "custom") {
      customSizeWrap.style.display = "inline-block";
      return;
    }
    customSizeWrap.style.display = "none";
    const [w, h] = sizePreset.value.split("x").map((n) => parseInt(n, 10));
    project.canvas.width = w;
    project.canvas.height = h;
    ensureCanvasSizeFromProject();
    persist();
    redraw();
  };

  applySizeBtn.onclick = () => {
    project.canvas.width = parseInt(inputW.value || "800", 10);
    project.canvas.height = parseInt(inputH.value || "1200", 10);
    ensureCanvasSizeFromProject();
    persist();
    redraw();
  };

  const zoom = pick<HTMLInputElement>("zoom", "previewZoom");
  zoom.oninput = () => setPreviewZoom(parseInt(zoom.value || "100", 10));

  const toggleBG = pick<HTMLButtonElement>("toggleBG", "toggleBackground");
  toggleBG.onclick = () => {
    project.canvas.background =
      project.canvas.background === "black" ? "checker" : "black";
    persist();
    redraw();
  };

  // 匯出單張
  const exportPNG = pick<HTMLButtonElement>("exportPNG", "exportSingle");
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
  const saveBtn = pick<HTMLButtonElement>("saveProject", "saveProjectLocal");
  saveBtn.onclick = () => {
    persist();
    flash("已儲存到瀏覽器");
  };

  // 匯出 JSON
  const exportBtn = pick<HTMLButtonElement>("exportJSON", "exportProjectJSON");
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
  const importBtn = pick<HTMLButtonElement>("importBtn", "importProjectButton");
  const importInput = pick<HTMLInputElement>("importJSON", "importProjectJSON");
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
      project = normalizeProjectShape(next);
      persist();
      bootstrap(true);
    } catch {
      alert("JSON 解析失敗");
    }
  };

  // 重設
  const resetBtn = pick<HTMLButtonElement>("resetAll", "resetProject");
  resetBtn.onclick = () => {
    if (!confirm("重設並清空 LocalStorage？")) return;
    localStorage.removeItem("difflab-project");
    clearAllAssetRuntime();
    project = createDefaultProject();
    bootstrap(true);
  };

  // Demo
  const demoBtn = pick<HTMLButtonElement>("loadDemo", "loadDemoProject");
  demoBtn.onclick = () => {
    clearAllAssetRuntime();
    project = createDefaultProject();
    persist();
    bootstrap(true);
  };
}

// ---- 小提醒 ----
function flash(msg: string) {
  const b = document.createElement("div");
  b.textContent = msg;
  b.style.position = "fixed";
  b.style.bottom = "12px";
  b.style.left = "50%";
  b.style.transform = "translateX(-50%)";
  b.style.background = "#17222e";
  b.style.border = "1px solid #2a3342";
  b.style.padding = "8px 12px";
  b.style.borderRadius = "10px";
  b.style.color = "var(--text)";
  b.style.zIndex = "9999";
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 1200);
}

// ---- 進入點 ----
function bootstrap(skipLoad = false) {
  // 1) 載入/建立 project
  if (!skipLoad) {
    const loaded = loadFromStorage();
    project = normalizeProjectShape(loaded ?? createDefaultProject());
  } else {
    project = normalizeProjectShape(project);
  }

  // 2) 畫布
  canvas = $("canvasPreview") as HTMLCanvasElement;
  if (!canvas) throw new Error("找不到畫布節點 #canvas / #canvasPreview");
  ctx = canvas.getContext("2d")!;
  ensureCanvasSizeFromProject();
  setPreviewZoom(100);

  // 3) 綁 UI
  initCanvasAndToolbar();
  initProjectIOButtons();
  initPanels();

  // 4) 首次重繪
  redraw();
}

// 啟動
document.addEventListener("DOMContentLoaded", () => bootstrap());
