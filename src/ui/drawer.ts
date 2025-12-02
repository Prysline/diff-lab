// src/ui/drawer.ts
import { Project, Variant, AttachmentRef, Layer } from "../types/models";
import { saveToStorage } from "../state/storage";
import { draw } from "../draw/compositor";
import { applySelectionsToLayers } from "../core/applySelections";
import { addVariant, createVariant } from "./parts/variants";
import { bus } from "../lib/bus";

// --- DOM helpers ---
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

// --- 型別 ---
type Mode = "layerBind" | "variantBind" | "variantAttach" | "variantQuickCreate";
type Payload = { layerId?: string; variantId?: string; partId?: string };

type InitOpts = {
  project: Project;
  canvas?: HTMLCanvasElement; // 提供就能即時重繪
  onRefreshParts?: () => void; // 更新部件/變體區塊
  onRefreshLayers?: () => void; // 更新圖層清單
  onPersist?: () => void; // 預設用 saveToStorage
};

// --- 模組內部狀態 ---
let _project: Project;
let _ctx: CanvasRenderingContext2D | null = null;
let _onRefreshParts: (() => void) | null = null;
let _onRefreshLayers: (() => void) | null = null;
let _onPersist: (() => void) | null = null;

// Drawer 節點（支援舊/新 id）
let $root: HTMLElement;
let $overlay: HTMLElement;
let $title: HTMLElement;
let $subtitle: HTMLElement;
let $search: HTMLInputElement;
let $tools: HTMLElement;
let $body: HTMLElement;
let $close: HTMLButtonElement;

let MODE: Mode | null = null;
let PAYLOAD: Payload | null = null;

// ---- 公開初始化 ----
export function initDrawer(opts: InitOpts) {
  _project = opts.project;
  _ctx = opts.canvas ? opts.canvas.getContext("2d") : null;
  _onRefreshParts = opts.onRefreshParts ?? null;
  _onRefreshLayers = opts.onRefreshLayers ?? null;
  _onPersist = opts.onPersist ?? null;

  $root = (pick("drawerRoot", "drawer") as HTMLElement)!;
  $overlay = (pick("drawerOverlay", "drawerOv") as HTMLElement)!;
  $title = (pick("drawerTitle") as HTMLElement)!;
  $subtitle = (pick("drawerSubtitle", "drawerSub") as HTMLElement)!;
  $search = (pick("drawerSearchInput", "drawerSearch") as HTMLInputElement)!;
  $tools = (pick("drawerToolbar", "drawerTools") as HTMLElement)!;
  $body = (pick("drawerBody") as HTMLElement)!;
  $close = (pick("drawerCloseButton", "drawerClose") as HTMLButtonElement)!;

  // 綁關閉
  $overlay?.addEventListener("click", closeDrawer);
  $close?.addEventListener("click", closeDrawer);

  // 搜尋重繪
  $search?.addEventListener("input", () => {
    if (MODE === "layerBind" && PAYLOAD?.layerId)
      renderLayerBind(PAYLOAD.layerId);
    if (MODE === "variantBind" && PAYLOAD?.variantId)
      renderVariantBind(PAYLOAD.variantId);
    if (MODE === "variantAttach" && PAYLOAD?.variantId)
      renderVariantAttach(PAYLOAD.variantId);
    if (MODE === "variantQuickCreate" && PAYLOAD?.partId)
      renderVariantQuickCreate(PAYLOAD.partId);
  });

  // 對外 API（維持相容）
  (window as any).DiffLabDrawer = { openDrawer, closeDrawer };
}

// ---- 對外方法 ----
export function openDrawer(mode: Mode, payload: Payload) {
  ensureModelShape();
  MODE = mode;
  PAYLOAD = payload;
  if ($search) $search.value = "";
  $root.classList.add("open");
  if ($overlay) $overlay.style.display = "block";

  if (mode === "layerBind" && payload.layerId) renderLayerBind(payload.layerId);
  if (mode === "variantBind" && payload.variantId)
    renderVariantBind(payload.variantId);
  if (mode === "variantAttach" && payload.variantId)
    renderVariantAttach(payload.variantId);
  if (mode === "variantQuickCreate" && payload.partId)
    renderVariantQuickCreate(payload.partId);
}

export function closeDrawer() {
  MODE = null;
  PAYLOAD = null;
  $root.classList.remove("open");
  if ($overlay) $overlay.style.display = "none";
  if ($body) $body.innerHTML = "";
  if ($tools) $tools.innerHTML = "";
}

// ---- 工具 ----
function persist() {
  (_onPersist ?? (() => saveToStorage(_project)))();
}
function redraw() {
  if (_ctx) draw(_project, _ctx);
}
function refreshParts() {
  _onRefreshParts?.();
}
function refreshLayers() {
  _onRefreshLayers?.();
}

function ensureModelShape() {
  // 確保每個 variant 有 boundLayers / attachments
  _project.variants.forEach((v) => {
    if (!Array.isArray(v.boundLayers)) v.boundLayers = [];
    if (!Array.isArray(v.attachments)) v.attachments = [];
  });
}

// ---- variantBind：從變體視角管理 boundLayers ----
function renderVariantBind(variantId: string) {
  const v = _project.variants.find((x) => x.id === variantId);
  if (!v) return;
  const owner = _project.parts.find((p) => p.variants.includes(variantId));

  $title.textContent = `綁定圖層：${v.name}`;
  const typeInfo = v.type !== "custom" ? ` / 類型：${typeLabel(v.type)}` : "";
  $subtitle.textContent = `部件：${owner ? owner.name : "-"}${
    owner ? `（${owner.mode === "multi" ? "複選" : "單選"}）` : ""
  }${typeInfo}`;
  $tools.innerHTML = `<button class="btn danger" id="vbClear">清除全部綁定</button>`;

  const q = ($search?.value || "").trim().toLowerCase();
  const wrap = document.createElement("div");
  wrap.style.display = "grid";
  wrap.style.gap = "10px";

  // 已綁定清單
  const boundBox = document.createElement("div");
  boundBox.style.border = "1px solid #2a3342";
  boundBox.style.borderRadius = "8px";
  boundBox.innerHTML = `<div class="row" style="padding:8px 10px; background:#141922">
    <strong>已綁定圖層</strong> <span class="mini">${v.boundLayers.length} 項</span>
  </div>`;
  const boundList = document.createElement("div");
  boundList.style.padding = "8px 10px";
  boundList.style.display = "grid";
  boundList.style.gap = "6px";

  v.boundLayers.forEach((lid, idx) => {
    const L = _project.layers.find((x) => x.id === lid);
    const row = document.createElement("div");
    row.className = "row-just";
    const info = document.createElement("span");
    info.innerHTML = `${
      L?.group ? `<span class="chip2">${L.group}</span> ` : ""
    }${L ? L.name : lid} <span class="mini">z:${L?.zIndex ?? 0}</span>`;
    const del = document.createElement("button");
    del.className = "btn danger";
    del.textContent = "移除";
    del.onclick = () => {
      v.boundLayers.splice(idx, 1);
      persist();
      applySelectionsToLayers(_project);
      refreshLayers();
      redraw();
      refreshParts();
      renderVariantBind(variantId);
    };
    row.append(info, del);
    boundList.appendChild(row);
  });
  boundBox.appendChild(boundList);
  wrap.appendChild(boundBox);

  // 可綁清單
  const availBox = document.createElement("div");
  availBox.style.border = "1px solid #2a3342";
  availBox.style.borderRadius = "8px";
  availBox.innerHTML = `<div class="row" style="padding:8px 10px; background:#141922"><strong>加入綁定</strong></div>`;
  const availList = document.createElement("div");
  availList.style.padding = "8px 10px";
  availList.style.display = "grid";
  availList.style.gap = "6px";

  _project.layers
    .filter((L) => {
      const text = `${L.group || ""}/${L.name || ""}`.toLowerCase();
      return q ? text.includes(q) : true;
    })
    .forEach((L) => {
      const already = v.boundLayers.includes(L.id);
      const row = document.createElement("div");
      row.className = "row-just";
      row.innerHTML = `<span>${
        L.group ? `<span class="chip2">${L.group}</span> ` : ""
      }${L.name} <span class="mini">z:${L.zIndex ?? 0}</span></span>`;
      const btn = document.createElement("button");
      btn.className = "btn";
      btn.textContent = already ? "已綁定" : "加入";
      btn.disabled = already;
      btn.onclick = () => {
        if (!v.boundLayers.includes(L.id)) v.boundLayers.push(L.id);
        persist();
        applySelectionsToLayers(_project);
        refreshLayers();
        redraw();
        refreshParts();
        renderVariantBind(variantId);
      };
      row.appendChild(btn);
      availList.appendChild(row);
    });

  availBox.appendChild(availList);
  wrap.appendChild(availBox);

  $body.innerHTML = "";
  $body.appendChild(wrap);

  const clearBtn = document.getElementById("vbClear");
  clearBtn?.addEventListener("click", () => {
    if (!confirm("確定清除所有綁定圖層？")) return;
    v.boundLayers = [];
    persist();
    applySelectionsToLayers(_project);
    refreshLayers();
    redraw();
    refreshParts();
    renderVariantBind(variantId);
  });
}

// ---- variantQuickCreate：從圖層快速產生變體並綁定 ----
function renderVariantQuickCreate(partId: string) {
  const part = _project.parts.find((p) => p.id === partId);
  if (!part) return;

  $title.textContent = `從圖層建立變體：${part.name}`;
  $subtitle.textContent = `已有變體：${part.variants.length}`;
  $tools.innerHTML = ``;

  const q = ($search?.value || "").trim().toLowerCase();

  const wrap = document.createElement("div");
  wrap.style.display = "grid";
  wrap.style.gap = "10px";

  const list = document.createElement("div");
  list.style.border = "1px solid #2a3342";
  list.style.borderRadius = "8px";
  list.innerHTML = `<div class="row" style="padding:8px 10px; background:#141922"><strong>選擇圖層建立新變體</strong></div>`;

  const inner = document.createElement("div");
  inner.style.padding = "8px 10px";
  inner.style.display = "grid";
  inner.style.gap = "6px";

  // 將層依群組/名稱排序，並可搜尋
  const layers = [..._project.layers].sort(
    (a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)
  );

  layers.forEach((L) => {
    const text = `${L.group || ""}/${L.name || ""}`.toLowerCase();
    if (q && !text.includes(q)) return;

    const exists = part.variants.some((vid) => {
      const v = _project.variants.find((x) => x.id === vid);
      return v?.boundLayers?.includes(L.id);
    });

    const row = document.createElement("div");
    row.className = "row-just";
    row.innerHTML = `<span>${
      L.group ? `<span class="chip2">${L.group}</span> ` : ""
    }${L.name} <span class="mini">z:${L.zIndex ?? 0}</span></span>`;

    const btn = document.createElement("button");
    btn.className = "btn";
    btn.textContent = exists ? "已建立" : "建立變體";
    btn.disabled = exists;
    btn.onclick = () => {
      // 建立變體並綁定此圖層
      const variant = createVariant(_project);
      variant.name = L.name || "新變體";
      variant.boundLayers = [L.id];
      addVariant(_project, variant);
      part.variants.push(variant.id);
      persist();
      refreshParts();
      refreshLayers();
      redraw();
      bus.emit("VARIANT_ADDED", { partId: part.id, variantId: variant.id });
      // 重繪列表以更新已建立狀態
      renderVariantQuickCreate(partId);
    };

    row.appendChild(btn);
    inner.appendChild(row);
  });

  list.appendChild(inner);
  wrap.appendChild(list);

  $body.innerHTML = "";
  $body.appendChild(wrap);
}

// ---- layerBind：把「某圖層」綁到「一群變體」 ----
function renderLayerBind(layerId: string) {
  const L = _project.layers.find((x) => x.id === layerId);
  if (!L) return;

  $title.textContent = `綁定圖層：${L.name || L.id}`;
  $subtitle.textContent = `z:${L.zIndex ?? 0} / 群組:${L.group || "未分組"}`;
  $tools.innerHTML = `<button class="btn danger" id="lbClear">清除全部綁定</button>`;

  const q = ($search?.value || "").trim().toLowerCase();

  const box = document.createElement("div");
  box.className = "drawer-list";

  // 依部件分組顯示，方便從圖層回看部件/變體
  for (const part of _project.parts) {
    const items = part.variants
      .map((vid) => _project.variants.find((v) => v.id === vid))
      .filter((v): v is Variant => !!v);
    if (!items.length) continue;

    const shell = document.createElement("div");
    shell.style.border = "1px solid #2a3342";
    shell.style.borderRadius = "8px";
    shell.style.overflow = "hidden";

    const hd = document.createElement("div");
    hd.className = "row-just";
    hd.style.padding = "8px 10px";
    hd.style.background = "#141922";
    const activeCount = items.filter((v) =>
      v.boundLayers.includes(layerId)
    ).length;
    hd.innerHTML = `<div><strong>${part.name}</strong> <span class="pill">${
      part.mode === "single" ? "單選" : "複選"
    }</span></div><div class="mini">已綁 ${activeCount}/${items.length}</div>`;
    shell.appendChild(hd);

    const inner = document.createElement("div");
    inner.style.padding = "8px 10px";
    inner.style.display = "grid";
    inner.style.gap = "6px";

    items.forEach((v) => {
      const text = `${part.name}/${v.name}`.toLowerCase();
      if (q && !text.includes(q)) return;

      const row = document.createElement("label");
      row.className = "row-just";
      row.innerHTML = `<span>${v.name}</span>`;

      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.checked = v.boundLayers.includes(layerId);
      chk.onchange = () => {
        const has = v.boundLayers.includes(layerId);
        if (chk.checked && !has) v.boundLayers.push(layerId);
        if (!chk.checked && has)
          v.boundLayers = v.boundLayers.filter((x) => x !== layerId);
        persist();
        applySelectionsToLayers(_project);
        refreshLayers(); // 反映可見狀態
        redraw();
        // 即時更新統計
        renderLayerBind(layerId);
      };

      row.appendChild(chk);
      inner.appendChild(row);
    });

    shell.appendChild(inner);
    box.appendChild(shell);
  }

  $body.innerHTML = "";
  $body.appendChild(box);

  const clearBtn = document.getElementById("lbClear");
  clearBtn?.addEventListener("click", () => {
    _project.variants.forEach(
      (v) => (v.boundLayers = v.boundLayers.filter((id) => id !== layerId))
    );
    persist();
    applySelectionsToLayers(_project);
    refreshLayers();
    redraw();
    renderLayerBind(layerId);
  });
}

// ---- variantAttach：管理某變體的附屬差分（多層） ----
function renderVariantAttach(variantId: string) {
  const v = _project.variants.find((x) => x.id === variantId);
  if (!v) return;
  const owner = _project.parts.find((p) => p.variants.includes(variantId));

  $title.textContent = `附屬差分：${v.name}`;
  const typeInfo = v.type !== "custom" ? ` / 類型：${typeLabel(v.type)}` : "";
  $subtitle.textContent = `部件：${owner ? owner.name : "-"}${
    owner ? `（${owner.mode === "multi" ? "複選" : "單選"}）` : ""
  }${typeInfo}`;
  $tools.innerHTML = `<button class="btn danger" id="vaClear">移除全部</button>`;

  const q = ($search?.value || "").trim().toLowerCase();
  const wrap = document.createElement("div");
  wrap.style.display = "grid";
  wrap.style.gap = "10px";

  // 已附屬清單
  const attachedBox = document.createElement("div");
  attachedBox.style.border = "1px solid #2a3342";
  attachedBox.style.borderRadius = "8px";
  attachedBox.innerHTML = `<div class="row" style="padding:8px 10px; background:#141922">
    <strong>已附屬差分</strong> <span class="mini">${v.attachments.length} 項</span>
  </div>`;
  const attachList = document.createElement("div");
  attachList.style.padding = "8px 10px";
  attachList.style.display = "grid";
  attachList.style.gap = "6px";

  v.attachments.forEach((a, idx) => {
    const L = _project.layers.find((x) => x.id === a.layerId);
    const row = document.createElement("div");
    row.className = "row-just";

    const label = document.createElement("label");
    label.style.flex = "1";
    label.style.display = "flex";
    label.style.alignItems = "center";
    label.style.gap = "6px";

    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.checked = a.enabled !== false;
    chk.onchange = () => {
      a.enabled = chk.checked;
      persist();
      applySelectionsToLayers(_project);
      refreshLayers();
      redraw();
    };

    const info = document.createElement("span");
    const kindChip = a.kind ? `<span class="chip2">${a.kind}</span> ` : "";
    const layerTxt = L ? L.name : a.layerId;
    const meta = L ? `${L.group ? `/ ${L.group}` : ""} z:${L.zIndex ?? 0}` : "";
    info.innerHTML = `${kindChip}${layerTxt} <span class="mini">${meta}</span>`;

    label.appendChild(chk);
    label.appendChild(info);

    const del = document.createElement("button");
    del.className = "btn danger";
    del.textContent = "移除";
    del.onclick = () => {
      v.attachments.splice(idx, 1);
      persist();
      renderVariantAttach(variantId);
      applySelectionsToLayers(_project);
      refreshLayers();
      redraw();
    };

    row.appendChild(label);
    row.appendChild(del);
    attachList.appendChild(row);
  });

  attachedBox.appendChild(attachList);
  wrap.appendChild(attachedBox);

  // 可加入清單
  const chooseBox = document.createElement("div");
  chooseBox.style.border = "1px solid #2a3342";
  chooseBox.style.borderRadius = "8px";
  chooseBox.innerHTML = `<div class="row" style="padding:8px 10px; background:#141922"><strong>加入附屬差分</strong></div>`;
  const chooseList = document.createElement("div");
  chooseList.style.padding = "8px 10px";
  chooseList.style.display = "grid";
  chooseList.style.gap = "6px";

  _project.layers
    .filter((L) => {
      const text = `${L.group || ""}/${L.name || ""}`.toLowerCase();
      return q ? text.includes(q) : true;
    })
    .forEach((L) => {
      const row = document.createElement("div");
      row.className = "row-just";
      row.innerHTML = `<span>${
        L.group ? `<span class="chip2">${L.group}</span> ` : ""
      }${L.name} <span class="mini">z:${L.zIndex ?? 0}</span></span>`;
      const add = document.createElement("button");
      add.className = "btn";
      add.textContent = "加入";
      add.onclick = () => {
        const kind = prompt("類型（亮點/無亮點/眼神死，可留白）", "亮點") || "";
        v.attachments.push({
          layerId: L.id,
          kind: kind.trim() || undefined,
          enabled: true,
        });
        persist();
        renderVariantAttach(variantId);
        applySelectionsToLayers(_project);
        refreshLayers();
        redraw();
      };
      row.appendChild(add);
      chooseList.appendChild(row);
    });

  chooseBox.appendChild(chooseList);
  wrap.appendChild(chooseBox);

  $body.innerHTML = "";
  $body.appendChild(wrap);

  const clearBtn = document.getElementById("vaClear");
  clearBtn?.addEventListener("click", () => {
    if (!confirm("確定移除全部附屬差分？")) return;
    v.attachments = [];
    persist();
    renderVariantAttach(variantId);
    applySelectionsToLayers(_project);
    refreshLayers();
    redraw();
  });
}

// ---- 小工具 ----
function groupVariantsByType(arr: Variant[]): Map<Variant["type"], Variant[]> {
  const m = new Map<Variant["type"], Variant[]>();
  for (const v of arr) {
    if (!m.has(v.type)) m.set(v.type, []);
    m.get(v.type)!.push(v);
  }
  // 依 order/name 排序較易找
  for (const [k, list] of m) {
    list.sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)
    );
    m.set(k, list);
  }
  return m;
}
function typeLabel(t: Variant["type"]) {
  switch (t) {
    case "pose":
      return "姿勢 Pose";
    case "expression":
      return "表情 Expression";
    case "accessory":
      return "配件 Accessory";
    default:
      return "自訂 Custom";
  }
}

// ---- Global typings ----
declare global {
  interface Window {
    DiffLabDrawer: {
      openDrawer: (mode: Mode, payload: Payload) => void;
      closeDrawer: () => void;
    };
  }
}
