import { Project } from "../../types/models";
import { GROUP_ALL } from "../../constants";
import { renderLayerRow } from "./row";
import { refreshGroupFilterOptions, refreshGroupDatalist } from "./groups";
import {
  getBulkMode,
  setBulkMode,
  pickedLayerIds,
  loadFolds,
  isGroupFolded,
  toggleGroupFold,
  setAllGroupFolds,
} from "../../state/uiState";
import { saveToStorage } from "../../state/storage";
import { draw } from "../../draw/compositor";
import { deleteLayer } from "../../core/deleteLayer";

let _project: Project;
let _ctx: CanvasRenderingContext2D;

const $panel = () => document.getElementById("panelLayers")!;
const $filter = () =>
  document.getElementById("layerGroupFilter") as HTMLSelectElement;
const $onlyVis = () =>
  document.getElementById("filterVisibleLayersOnly") as HTMLInputElement;
const $bulkBtn = () =>
  document.getElementById("toggleLayersBulkMode") as HTMLButtonElement;
const $bulkBar = () =>
  document.getElementById("layersBulkToolbar") as HTMLElement;
const $delSel = () =>
  document.getElementById("deleteSelectedLayers") as HTMLButtonElement;
const $selAll = () =>
  document.getElementById("selectAllLayers") as HTMLButtonElement;
const $selNone = () =>
  document.getElementById("selectNoLayers") as HTMLButtonElement;
const $refresh = () =>
  document.getElementById("refreshLayersUI") as HTMLButtonElement;
const $toggleAll = () =>
  document.getElementById("toggleLayerGroupsCollapse") as HTMLButtonElement;
const $addBtn = () =>
  document.getElementById("addLayerButton") as HTMLButtonElement;
const $newZ = () =>
  document.getElementById("newLayerZIndex") as HTMLInputElement;
const $reorder = () =>
  document.getElementById("reorderLayersByZIndex") as HTMLButtonElement;
const $datalist = () =>
  document.getElementById("layerGroupsDatalist") as HTMLDataListElement;

export function initLayersUI(project: Project, ctx: CanvasRenderingContext2D) {
  _project = project;
  _ctx = ctx;
  loadFolds();

  if ($bulkBtn()) {
    $bulkBtn()!.onclick = () => {
      setBulkMode(!getBulkMode());
      syncBulkBar();
      renderLayers(project);
    };
    syncBulkBar();
  }
  if ($delSel()) $delSel()!.onclick = onDeletePicked;
  if ($selAll())
    $selAll()!.onclick = () => {
      project.layers.forEach((L) => pickedLayerIds.add(L.id));
      renderLayers(project);
    };
  if ($selNone())
    $selNone()!.onclick = () => {
      pickedLayerIds.clear();
      renderLayers(project);
    };

  if ($refresh()) $refresh()!.onclick = () => renderLayers(project);
  if ($filter()) $filter()!.onchange = () => renderLayers(project);
  if ($onlyVis()) $onlyVis()!.onchange = () => renderLayers(project);

  if ($toggleAll())
    $toggleAll()!.onclick = () => {
      const groups = Array.from(
        new Set(project.layers.map((L) => L.group || "未分組"))
      );
      const foldedCount = groups.filter((g) => isGroupFolded(g)).length;
      const foldTo = foldedCount < groups.length / 2 ? true : false;
      setAllGroupFolds(groups, foldTo);
      renderLayers(project);
    };

  if ($addBtn()) $addBtn()!.onclick = onAddLayer;
  if ($reorder()) $reorder()!.onclick = onReorder;
}

function syncBulkBar() {
  if ($bulkBar()) $bulkBar()!.style.display = getBulkMode() ? "" : "none";
  if ($bulkBtn())
    $bulkBtn()!.textContent = `批次選取：${getBulkMode() ? "開" : "關"}`;
}

function onDeletePicked() {
  if (pickedLayerIds.size === 0) return alert("尚未勾選圖層");
  if (!confirm(`刪除 ${pickedLayerIds.size} 個勾選圖層？`)) return;
  const ids = Array.from(pickedLayerIds);
  ids.forEach((id) => deleteLayer(_project, id));
  pickedLayerIds.clear();
  renderLayers(_project);
  draw(_project, _ctx);
}

function onAddLayer() {
  const id = `layer_${Math.random().toString(36).slice(2, 8)}`;
  const manualZ =
    $newZ() && $newZ()!.value !== "" ? parseInt($newZ()!.value, 10) : null;
  const zIndex =
    manualZ !== null && !Number.isNaN(manualZ)
      ? manualZ
      : (_project.layers.at(-1)?.zIndex || 0) + 1;
  _project.layers.push({
    id,
    name: "新圖層",
    zIndex,
    blendMode: "source-over",
    opacity: 1,
    visible: true,
    group: "",
  } as any);
  saveToStorage(_project);
  renderLayers(_project);
  refreshGroupDatalist(_project, $datalist()!);
}

function onReorder() {
  _project.layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
  saveToStorage(_project);
  renderLayers(_project);
  refreshGroupDatalist(_project, $datalist()!);
  draw(_project, _ctx);
}

export function renderLayers(project: Project) {
  _project = project;
  const panel = $panel();
  panel.innerHTML = "";

  // 篩選參數
  const groupFilter = $filter() ? $filter()!.value || GROUP_ALL : GROUP_ALL;
  const onlyVis = !!($onlyVis() && $onlyVis()!.checked);

  // 依 zIndex 排序後分組
  const sorted = [...project.layers].sort(
    (a, b) => (a.zIndex || 0) - (b.zIndex || 0)
  );
  const groupsMap = new Map<string, typeof sorted>();

  for (const L of sorted) {
    if (onlyVis && L.visible === false) continue;
    const g = (L.group && L.group.trim()) || "未分組";
    if (groupFilter !== GROUP_ALL && g !== groupFilter) continue;
    if (!groupsMap.has(g)) groupsMap.set(g, []);
    groupsMap.get(g)!.push(L);
  }

  // 無資料提示
  if (groupsMap.size === 0) {
    const empty = document.createElement("div");
    empty.className = "mini";
    empty.style.opacity = ".8";
    empty.textContent = "此篩選下沒有圖層";
    panel.appendChild(empty);
    return;
  }

  // 群組標題 + 列表
  for (const [gName, items] of groupsMap.entries()) {
    const folded = isGroupFolded(gName);
    const hd = document.createElement("div");
    hd.className = "row";
    hd.style.cursor = "pointer";
    const caret = folded ? "►" : "▼";
    const visCnt = items.filter((x) => x.visible !== false).length;
    hd.innerHTML = `
      <strong style="display:flex;align-items:center;gap:6px;">
        <span>${caret}</span>
        <span>${gName}</span>
        <span class="pill">共 ${items.length}</span>
        <span class="pill">可見 ${visCnt}</span>
      </strong>
      <span class="mini">點擊折疊/展開</span>`;
    hd.onclick = () => {
      toggleGroupFold(gName);
      renderLayers(project);
    };
    panel.appendChild(hd);

    if (folded) continue;

    for (const L of items) {
      const rowEl = renderLayerRow(project, L, {
        onRedraw: () => draw(project, _ctx),
        onRerender: () => renderLayers(project),
        openBindDrawer: (layerId) => {
          // 這裡保留開抽屜的掛點，你若有 Drawer 模組請替換
          // bus.emit("OPEN_DRAWER", { kind: "layerBind", layerId })
          console.debug("[bind] open drawer for layer:", layerId);
        },
      });
      panel.appendChild(rowEl);
    }
  }

  // 下方輔助：更新下拉與 datalist
  if ($filter()) refreshGroupFilterOptions(project, $filter()!);
  if ($datalist()) refreshGroupDatalist(project, $datalist()!);
}
