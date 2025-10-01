import { Project, Mask } from "../types/models";
import { saveToStorage } from "../state/storage";
import { loadMaskFile, clearAssetRuntime } from "../state/assets";
import { draw } from "../draw/compositor";
import { makeReloadableFileInput } from "../lib/fileIO";

// 輕量工具
function $(id: string) {
  return document.getElementById(id);
}
function pick<T extends HTMLElement>(...ids: string[]): T | null {
  for (const id of ids) {
    const el = $(id) as T | null;
    if (el) return el;
  }
  return null;
}
function uid(prefix = "mask"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

type MasksUIOpts = {
  panelEl?: HTMLElement; // 預設抓 #panelMasks
  canvas?: HTMLCanvasElement; // 若提供就能即時重繪
  onRefreshLayers?: () => void; // 需要刷新圖層清單時呼叫（例如 renderLayers）
  onPersist?: () => void; // 若你想自訂持久化（預設 fall back 到 saveToStorage(project)）
};

let _project: Project;
let _panel: HTMLElement;
let _ctx: CanvasRenderingContext2D | null = null;
let _onRefreshLayers: (() => void) | null = null;
let _onPersist: (() => void) | null = null;

/** 初始化（一次） */
export function initMasksUI(project: Project, opts: MasksUIOpts = {}) {
  _project = project;
  _panel = (opts.panelEl ?? (pick("panelMasks", "masksList") as HTMLElement))!;
  _ctx = opts.canvas ? opts.canvas.getContext("2d") : null;
  _onRefreshLayers = opts.onRefreshLayers ?? null;
  _onPersist = opts.onPersist ?? null;

  // 綁「新增遮罩」按鈕（支援兩種 id）
  const addBtn = pick<HTMLButtonElement>("addMaskButton", "addMaskBtn");
  if (addBtn) {
    addBtn.onclick = () => {
      const m: Mask = {
        id: uid("mask"),
        name: "新遮罩",
        imageSrc: "",
        maskMode: "alpha",
        maskInvert: false,
      };
      _project.masks.push(m);
      persist();
      render();
      refreshLayers();
    };
  }

  render();
}

/** 對外暴露：可在外處理完某些事後手動重繪此區塊 */
export function renderMasks(panelEl?: HTMLElement) {
  if (panelEl) _panel = panelEl;
  render();
}

// ---------------- internal ----------------

function persist() {
  if (_onPersist) _onPersist();
  else saveToStorage(_project);
}

function redraw() {
  if (_ctx) draw(_project, _ctx);
}

function refreshLayers() {
  _onRefreshLayers?.();
}

function render() {
  if (!_panel) return;

  // 保底
  _project.masks ||= [];

  _panel.innerHTML = "";
  _project.masks.forEach((m, i) => {
    const row = document.createElement("div");
    row.className = "row";
    row.style.flexWrap = "wrap";

    // 縮圖
    const thumb = document.createElement("div");
    thumb.style.width = "54px";
    thumb.style.height = "54px";
    thumb.style.border = "1px solid #2a3342";
    thumb.style.borderRadius = "8px";
    thumb.style.overflow = "hidden";
    thumb.style.display = "flex";
    thumb.style.alignItems = "center";
    thumb.style.justifyContent = "center";
    thumb.style.background = "#0c0f14";
    if (m.imageSrc) {
      const img = document.createElement("img");
      img.src = m.imageSrc;
      img.style.maxWidth = "100%";
      img.style.maxHeight = "100%";
      thumb.appendChild(img);
    } else {
      const span = document.createElement("span");
      span.className = "mini";
      span.textContent = "無圖";
      thumb.appendChild(span);
    }
    row.appendChild(thumb);

    // 編輯欄
    const col = document.createElement("div");
    col.style.display = "grid";
    col.style.gridTemplateColumns = "1fr 1fr 1fr";
    col.style.gap = "8px";
    col.style.alignItems = "center";
    col.style.flex = "1";

    col.innerHTML = `
      <label class="mini">ID
        <input type="text" value="${m.id}" data-act="id" style="width:160px">
      </label>
      <label class="mini">名稱
        <input type="text" value="${m.name || ""}" data-act="name">
      </label>
      <label class="mini">模式
        <select data-act="mode">
          <option value="alpha" ${
            m.maskMode === "alpha" ? "selected" : ""
          }>alpha</option>
          <option value="luma"  ${
            m.maskMode === "luma" ? "selected" : ""
          }>luma</option>
        </select>
      </label>
      <label class="mini">圖片
        <input type="file" accept="image/*" data-act="file">
      </label>
      <div></div>
      <div style="text-align:right">
        <button class="btn danger" data-act="del">刪除</button>
      </div>
    `;
    row.appendChild(col);

    // 綁事件
    const idInput = col.querySelector<HTMLInputElement>('[data-act="id"]')!;
    idInput.onchange = () => {
      const newId = idInput.value.trim() || m.id;
      if (newId === m.id) return;
      // 同步更新所有圖層對此遮罩的引用
      _project.layers.forEach((L) => {
        if (L.maskId === m.id) L.maskId = newId;
      });
      m.id = newId;
      persist();
      refreshLayers();
      render(); // 重新渲染以顯示新 ID
    };

    const nameInput = col.querySelector<HTMLInputElement>('[data-act="name"]')!;
    nameInput.oninput = () => {
      m.name = nameInput.value;
      persist();
      refreshLayers();
    };

    const modeSel = col.querySelector<HTMLSelectElement>('[data-act="mode"]')!;
    modeSel.onchange = () => {
      m.maskMode = modeSel.value === "luma" ? "luma" : "alpha";
      persist();
      redraw();
    };

    const fileInput = col.querySelector<HTMLInputElement>('[data-act="file"]')!;
    makeReloadableFileInput(fileInput);
    fileInput.onchange = () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      loadMaskFile(
        m,
        file,
        () => {
          redraw();
        }, // onInvalidate：blob ready 就重繪
        () => {
          persist();
          render();
        } // onSaved：dataURL 入庫 → 存檔 → 重渲染縮圖
      );
    };

    const delBtn = col.querySelector<HTMLButtonElement>('[data-act="del"]')!;
    delBtn.onclick = () => {
      if (!confirm(`刪除遮罩「${m.name || m.id}」？`)) return;
      // 清理圖層引用
      _project.layers.forEach((L) => {
        if (L.maskId === m.id) L.maskId = null as any;
      });
      // 清掉暫態資源（blob / image / dataURL 快取）
      clearAssetRuntime(m.id);
      // 移除
      _project.masks.splice(i, 1);
      persist();
      refreshLayers();
      render();
      redraw();
    };

    _panel.appendChild(row);
  });
}
