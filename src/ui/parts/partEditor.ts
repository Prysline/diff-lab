import { Project } from "../../types/models";
import { bus } from "../../lib/bus";
import { saveToStorage } from "../../state/storage";
import { addVariant, createVariant, deleteVariant, updateVariant } from "../parts/variants";

/**
 * 右側「單一部件編輯器」
 * - 支援：改名稱、切換 single/multi、新增/刪除/改名選項
 * - 選項的圖層綁定 layerIds 交由 Drawer 或其他 UI 管理（這裡發事件）
 */
export function renderPartEditor(
  el: HTMLElement,
  project: Project,
  partId: string
) {
  const part = project.parts.find((x) => x.id === partId);
  el.innerHTML = "";
  if (!part) {
    el.style.display = "none";
    return;
  }

  el.style.display = "block";

  const box = document.createElement("div");
  box.style.border = "1px solid #2a3342";
  box.style.borderRadius = "8px";
  box.style.padding = "8px";
  box.style.marginBottom = "8px";

  box.innerHTML = `
    <div class="row-just" style="gap:8px; flex-wrap:wrap; padding:8px 0">
      <div class="row">
        <strong>編輯：</strong>
        <input type="text" value="${part.name}" data-act="pname">
        <label>型態：
          <select data-act="pmode">
            <option value="single" ${
              part.mode === "single" ? "selected" : ""
            }>單選</option>
            <option value="multi"  ${
              part.mode === "multi" ? "selected" : ""
            }>複選</option>
          </select>
        </label>
        <span class="mini">Part ID: ${part.id}</span>
      </div>

      <div>
        <button class="btn" data-act="opt-add">新增選項</button>
        <button class="btn" data-act="opt-quick-create">從圖層建立</button>
        <button class="btn" data-act="close">關閉</button>
      </div>

    </div>
    <div class="list" data-act="opt-list"></div>
  `;

  // 綁定：名稱
  const $pname = box.querySelector<HTMLInputElement>('[data-act="pname"]')!;
  $pname.oninput = () => {
    part.name = $pname.value.trim();
    saveToStorage(project);
    bus.emit("PART_UPDATED", { partId: part.id, patch: { name: part.name } });
  };

  // 綁定：模式
  const $pmode = box.querySelector<HTMLSelectElement>('[data-act="pmode"]')!;
  $pmode.onchange = () => {
    const val = $pmode.value === "multi" ? "multi" : "single";
    part.mode = val;
    // 若由 multi → single，並已有多筆選取，保留第一筆
    const current = project.selections.parts?.[part.id];
    if (val === "single") {
      if (Array.isArray(current)) {
        project.selections.parts[part.id] = [current[0]];
      } else if (typeof current !== "string") {
        project.selections.parts[part.id] = [];
      }
    } else {
      // single → multi，將單值轉陣列
      if (typeof current === "string") {
        project.selections.parts[part.id] = current ? [current] : [];
      } else if (!Array.isArray(current)) {
        project.selections.parts[part.id] = [];
      }
    }
    saveToStorage(project);
    bus.emit("PART_UPDATED", { partId: part.id, patch: { mode: part.mode } });
  };

  // 關閉
  const $close = box.querySelector<HTMLButtonElement>('[data-act="close"]')!;
  $close.onclick = () => {
    el.classList.add("hidden");
    el.style.display = "none";
    el.innerHTML = "";
    bus.emit("PART_EDIT_CLOSED", { partId: part.id });
  };

  // 新增選項
  const $addOpt = box.querySelector<HTMLButtonElement>('[data-act="opt-add"]')!;
  $addOpt.onclick = () => {
    const variant = createVariant(project);
    addVariant(project, variant);
    part.variants.push(variant.id);
    saveToStorage(project);
    renderOptionsList();
    bus.emit("VARIANT_ADDED", { partId: part.id, variantId: variant.id });
  };
  // 從圖層快速建立變體
  const $quickCreate = box.querySelector<HTMLButtonElement>('[data-act="opt-quick-create"]')!;
  $quickCreate.onclick = () => {
    bus.emit("OPEN_DRAWER", { kind: "variantQuickCreate", partId: part.id });
  };

  // 選項清單
  const $optList = box.querySelector<HTMLElement>('[data-act="opt-list"]')!;
  const renderOptionsList = () => {
    $optList.innerHTML = "";

    for (const variantId of part.variants) {
      const variant = project.variants.find((x) => x.id === variantId);
      if (!variant) continue;
      const row = document.createElement("div");
      row.className = "row";
      row.classList.add("space-between");
      row.style.gap = "8px";

      // 文字輸入（改名）
      const nameWrap = document.createElement("label");
      const $name = document.createElement("input");
      $name.type = "text";
      $name.value = variant.name;
      $name.oninput = () => {
        variant.name = $name.value.trim();
        updateVariant(project, variantId, { name: variant.name });
        saveToStorage(project);
      };
      // 失焦時通知其他 UI 更新列表顯示
      $name.onblur = () => {
        bus.emit("VARIANT_UPDATED", {
          variantId: variant.id,
          patch: { name: variant.name },
        });
      };
      nameWrap.appendChild($name);

      // 顯示圖層綁定數量
      const stat = document.createElement("span");
      stat.className = "mini muted";
      stat.textContent = `綁定圖層：${variant.boundLayers?.length ?? 0}`;

      // 管理綁定（開 Drawer 或其他 UI）
      const manageBindBtn = document.createElement("button");
      manageBindBtn.className = "btn";
      manageBindBtn.textContent = "綁定圖層";
      manageBindBtn.onclick = () => {
        bus.emit("OPEN_DRAWER", {
          kind: "variantBind",
          partId: part.id,
          variantId: variant.id,
        });
      };
      // 管理差分附件
      const manageAttachBtn = document.createElement("button");
      manageAttachBtn.className = "btn";
      manageAttachBtn.textContent = "管理差分";
      manageAttachBtn.onclick = () => {
        bus.emit("OPEN_DRAWER", {
          kind: "variantAttach",
          partId: part.id,
          variantId: variant.id,
        });
      };

      // 刪除選項
      const delBtn = document.createElement("button");
      delBtn.className = "btn btn-danger";
      delBtn.textContent = "刪除";
      delBtn.onclick = () => {
        if (!confirm(`刪除選項「${variant.name}」？`)) return;
        // 從部件移除
        part.variants = part.variants.filter((vid) => vid !== variant.id);
        // 清理 selections
        const current = project.selections.parts?.[part.id];
        if (typeof current === "string" && current === variant.id) {
          project.selections.parts[part.id] = [];
        } else if (Array.isArray(current)) {
          project.selections.parts[part.id] = current.filter(
            (x) => x !== variant.id
          );
        }
        saveToStorage(project);
        deleteVariant(project, variant.id);
        renderOptionsList();
      };

      // 標示 ID
      const idTag = document.createElement("span");
      idTag.className = "mini";
      idTag.textContent = `Variant ID: ${variant.id}`;

      const info = document.createElement("div");
      info.classList.add("grid-3");
      info.append(idTag, nameWrap, stat)

      const buttons = document.createElement("div");
      buttons.classList.add("grid-3");
      buttons.append(manageBindBtn, manageAttachBtn, delBtn);

      row.append(info, buttons);
      // row.append(idTag, nameWrap, stat, manageBtn, delBtn);
      $optList.appendChild(row);
    }
  };

  renderOptionsList();
  el.appendChild(box);
}
