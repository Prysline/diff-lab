import { Project, Layer } from "../../types/models";
import { BLEND_MODES } from "../../constants";
import { saveToStorage } from "../../state/storage";
import { pickedLayerIds, getBulkMode } from "../../state/uiState";
import { isGroupActive } from "./groups";
import { loadLayerFile } from "../../state/assets";
import { deleteLayer } from "../../core/deleteLayer";

function makeReloadableFileInput(el: HTMLInputElement | null) {
  if (!el) return;
  el.addEventListener(
    "click",
    () => {
      el.value = "";
    },
    { capture: true }
  );
}

export function renderLayerRow(
  project: Project,
  L: Layer,
  opts: {
    onRedraw: () => void;
    onRerender: () => void; // 重畫清單（例如排序/群組變動）
    openBindDrawer?: (layerId: string) => void;
  }
): HTMLElement {
  const row = document.createElement("div");
  row.className = "row";
  const boundVariantCount = project.variants.filter((variant) =>
    variant.boundLayers.includes(L.id)
  ).length;

  const bulk = getBulkMode();
  const pickBox = bulk
    ? `<input type="checkbox" ${
        pickedLayerIds.has(L.id) ? "checked" : ""
      } data-act="pick" title="勾選" />`
    : "";

  row.innerHTML = `
  <div class="layer-row">
    <div class="layer-identity">
      ${pickBox}
      <button type="button" class="btn-eye ${
        L.visible !== false ? "active" : "inactive"
      }" data-act="vis" aria-label="${
        L.visible !== false ? "隱藏圖層" : "顯示圖層"
      }" aria-pressed="${L.visible !== false}">
        <i class="bi ${L.visible !== false ? "bi-eye" : "bi-eye-slash"}" aria-hidden="true"></i>
      </button>
      <span class="mini">z:</span>
      <input type="number" value="${
        L.zIndex
      }" data-act="z" class="input-z" aria-label="圖層 zIndex" />
      <input type="text" value="${
        L.name
      }" data-act="name" class="layer-name" aria-label="圖層名稱" />

      <div class="chips" data-act="groupWrap">
        ${
          L.group?.trim()
            ? `
          <span class="chip" data-act="groupChip">
            <span class="dot ${
              isGroupActive(project, L.group) ? "on" : "off"
            }"></span>
            <span class="txt">${L.group.trim()}</span>
            <span class="x" title="移除">×</span>
          </span>`
            : ""
        }
        <input class="adder" list="layerGroupsDatalist" data-act="groupInput" type="text" placeholder="${
          L.group ? "替換群組…" : "新增群組…"
        }">
      </div>
    </div>

    <div class="layer-controls">
      <div class="layer-fields">
        <label class="mini">混合
          <select data-act="blend">
            ${BLEND_MODES.map(
              (b) =>
                `<option ${L.blendMode === b ? "selected" : ""}>${b}</option>`
            ).join("")}
          </select>
        </label>
        <label class="mini">透明
          <input type="range" min="0" max="1" step="0.01" value="${
            L.opacity ?? 1
          }" data-act="opacity" />
          <input type="number" min="0" max="1" step="0.01" value="${
            L.opacity ?? 1
          }" data-act="opacityNum" class="input-opacity" aria-label="圖層透明度數值"/>
        </label>

        <label class="mini">遮罩
          <select data-act="maskSrc" title="遮罩來源">
            <option value="image" ${
              L.maskSource !== "group" ? "selected" : ""
            }>圖片</option>
            <option value="group" ${
              L.maskSource === "group" ? "selected" : ""
            }>群組合成</option>
          </select>
          <select data-act="mask" class="${
            L.maskSource === "group" ? "is-hidden" : ""
          }">
            <option value="">無</option>
            ${(project.masks || [])
              .map(
                (m) =>
                  `<option value="${m.id}" ${
                    L.maskId === m.id ? "selected" : ""
                  }>${m.name || m.id}</option>`
              )
              .join("")}
          </select>
          <select data-act="maskMode">
            <option value="alpha" ${
              L.maskMode !== "luma" ? "selected" : ""
            }>alpha</option>
            <option value="luma" ${
              L.maskMode === "luma" ? "selected" : ""
            }>luma</option>
          </select>

          <div class="chips ${
            L.maskSource === "group" ? "" : "is-hidden"
          }" data-act="maskGroupsWrap">
            ${(L.maskGroups || [])
              .map(
                (g) => `
              <span class="chip" data-act="maskChip" data-name="${g}">
                <span class="dot ${
                  isGroupActive(project, g) ? "on" : "off"
                }"></span>
                <span class="txt">${g}</span>
                <span class="x" title="移除">×</span>
              </span>`
              )
              .join("")}
            <input class="adder" list="layerGroupsDatalist" data-act="maskGroupInput" type="text" placeholder="加入群組…">
          </div>
        </label>

        <label class="mini">圖片 <input type="file" data-act="file" accept="image/*"></label>
      </div>
      <div>
        <button class="btn" data-act="bind" aria-label="編輯 ${L.name} 的變體綁定">編輯綁定 (${boundVariantCount})</button>
        <button class="btn btn-icon" data-act="up" aria-label="圖層上移" title="圖層上移">↑</button>
        <button class="btn btn-icon" data-act="down" aria-label="圖層下移" title="圖層下移">↓</button>
        <button class="btn btn-danger" data-act="del">刪除</button>
      </div>
    </div>
  </div>`;

  // === 事件繫結 ===
  const pickEl = row.querySelector<HTMLInputElement>('[data-act="pick"]');
  if (pickEl)
    pickEl.onchange = () => {
      pickEl.checked ? pickedLayerIds.add(L.id) : pickedLayerIds.delete(L.id);
    };

  // zIndex commit
  const zEl = row.querySelector<HTMLInputElement>('[data-act="z"]')!;
  const commitZ = () => {
    const val = parseInt(zEl.value, 10);
    const newZ = Number.isNaN(val) ? L.zIndex || 0 : val;
    if (newZ !== L.zIndex) {
      L.zIndex = newZ;
      saveToStorage(project);
      opts.onRerender();
      opts.onRedraw();
    }
  };
  zEl.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter") {
      commitZ();
      zEl.blur();
    }
  });
  zEl.addEventListener("blur", commitZ);

  // 遮罩來源切換：顯示/隱藏群組 chips
  const maskSrcEl = row.querySelector<HTMLSelectElement>(
    '[data-act="maskSrc"]'
  )!;
  const maskSel = row.querySelector<HTMLSelectElement>('[data-act="mask"]')!;
  const wrap = row.querySelector<HTMLElement>('[data-act="maskGroupsWrap"]')!;
  const addInput = row.querySelector<HTMLInputElement>(
    '[data-act="maskGroupInput"]'
  )!;

  if (maskSrcEl) {
    maskSrcEl.onchange = () => {
      L.maskSource = maskSrcEl.value as any;
      if (L.maskSource === "group") {
        maskSel.classList.add("is-hidden");
        wrap.classList.remove("is-hidden");
      } else {
        maskSel.classList.remove("is-hidden");
        wrap.classList.add("is-hidden");
      }
      saveToStorage(project);
      opts.onRerender();
      opts.onRedraw();
    };
  }

  // 移除群組 chip
  wrap?.querySelectorAll('[data-act="maskChip"] .x').forEach((btn) => {
    (btn as HTMLElement).onclick = () => {
      const name = (btn as HTMLElement).parentElement!.getAttribute(
        "data-name"
      )!;
      L.maskGroups = (L.maskGroups || []).filter((g) => g !== name);
      saveToStorage(project);
      opts.onRerender();
      opts.onRedraw();
    };
  });

  // 新增群組（Enter 或 逗號）
  const commitAdd = () => {
    const v = (addInput.value || "").trim();
    if (!v) return;
    const now = new Set(L.maskGroups || []);
    now.add(v);
    L.maskGroups = [...now];
    addInput.value = "";
    saveToStorage(project);
    opts.onRerender();
    opts.onRedraw();
  };
  addInput?.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k === "Enter" || k === ",") {
      e.preventDefault();
      commitAdd();
    }
  });
  addInput?.addEventListener("blur", commitAdd);

  // 群組（單選 chip）
  const groupChip = row.querySelector('[data-act="groupChip"]');
  const groupInput = row.querySelector<HTMLInputElement>(
    '[data-act="groupInput"]'
  )!;

  if (groupChip) {
    (groupChip.querySelector(".x") as HTMLElement).onclick = () => {
      L.group = "";
      saveToStorage(project);
      opts.onRerender();
      opts.onRedraw();
    };
  }
  const commitGroup = () => {
    const v = (groupInput.value || "").trim();
    if (!v) {
      groupInput.value = "";
      return;
    }
    L.group = v;
    groupInput.value = "";
    saveToStorage(project);
    opts.onRerender();
    opts.onRedraw();
  };
  groupInput.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k === "Enter" || k === ",") {
      e.preventDefault();
      commitGroup();
    }
  });
  groupInput.addEventListener("blur", commitGroup);

  // 顯示/隱藏、名稱、混合、透明
  row.querySelector('[data-act="vis"]')!.addEventListener("click", () => {
    L.visible = !L.visible;
    saveToStorage(project);
    opts.onRerender();
    opts.onRedraw();
  });
  (row.querySelector('[data-act="name"]') as HTMLInputElement).oninput = (
    e
  ) => {
    L.name = (e.target as HTMLInputElement).value;
    saveToStorage(project);
  };
  (row.querySelector('[data-act="blend"]') as HTMLSelectElement).onchange = (
    e
  ) => {
    L.blendMode = (e.target as HTMLSelectElement).value as any;
    saveToStorage(project);
    opts.onRedraw();
  };
  (row.querySelector('[data-act="opacity"]') as HTMLInputElement).oninput = (
    e
  ) => {
    const v = parseFloat((e.target as HTMLInputElement).value);
    L.opacity = v;
    (row.querySelector('[data-act="opacityNum"]') as HTMLInputElement).value =
      String(v);
    saveToStorage(project);
    opts.onRedraw();
  };
  (row.querySelector('[data-act="opacityNum"]') as HTMLInputElement).oninput = (
    e
  ) => {
    let v = parseFloat((e.target as HTMLInputElement).value);
    if (Number.isNaN(v)) v = 1;
    v = Math.max(0, Math.min(1, v));
    L.opacity = v;
    (row.querySelector('[data-act="opacity"]') as HTMLInputElement).value =
      String(v);
    saveToStorage(project);
    opts.onRedraw();
  };

  // 單一遮罩選擇 & 模式
  (row.querySelector('[data-act="mask"]') as HTMLSelectElement).onchange = (
    e
  ) => {
    L.maskId = (e.target as HTMLSelectElement).value || null;
    saveToStorage(project);
    opts.onRedraw();
  };
  (row.querySelector('[data-act="maskMode"]') as HTMLSelectElement).onchange = (
    e
  ) => {
    L.maskMode = ((e.target as HTMLSelectElement).value || "alpha") as any;
    saveToStorage(project);
    opts.onRedraw();
  };

  // 上傳檔案
  const fileInput = row.querySelector<HTMLInputElement>('[data-act="file"]')!;
  makeReloadableFileInput(fileInput);
  fileInput.onchange = () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    loadLayerFile(
      L,
      file,
      // onInvalidate：圖片 blob 就緒 → 立刻重繪
      () => {
        opts.onRedraw();
      },
      // onSaved：dataURL 產生完成 → 儲存到 LocalStorage
      () => {
        saveToStorage(project);
      }
    );

  };

  // 上下移動與刪除
  row.querySelector('[data-act="up"]')!.addEventListener("click", () => {
    L.zIndex -= 1;
    saveToStorage(project);
    opts.onRerender();
    opts.onRedraw();
  });
  row.querySelector('[data-act="down"]')!.addEventListener("click", () => {
    L.zIndex += 1;
    saveToStorage(project);
    opts.onRerender();
    opts.onRedraw();
  });
  row.querySelector('[data-act="del"]')!.addEventListener("click", () => {
    if (!confirm(`刪除圖層「${L.name}」？`)) return;
    deleteLayer(project, L.id);
    pickedLayerIds.delete(L.id);
    opts.onRerender();
    opts.onRedraw();
  });

  // 綁定 Drawer
  row.querySelector('[data-act="bind"]')!.addEventListener("click", () => {
    opts.openBindDrawer?.(L.id);
  });

  return row;
}
