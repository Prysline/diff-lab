import { PartOption, Project } from "../types/models";
import { bus } from "../lib/bus";
import { saveToStorage } from "../state/storage";
import { uid } from "../lib/id";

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
  const p = project.parts.find((x) => x.id === partId);
  el.innerHTML = "";
  if (!p) {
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
    <div class="row" style="gap:8px; flex-wrap:wrap">
      <strong>編輯：${p.name}</strong>
      <label>名稱 <input type="text" value="${p.name}" data-act="pname"></label>
      <label>型態
        <select data-act="pmode">
          <option value="single" ${
            p.mode === "single" ? "selected" : ""
          }>單選</option>
          <option value="multi"  ${
            p.mode === "multi" ? "selected" : ""
          }>複選</option>
        </select>
      </label>
      <button class="btn" data-act="close">關閉</button>
      <span class="mini">Part ID: ${p.id}</span>
    </div>

    <div class="row" style="gap:8px; flex-wrap:wrap">
      <strong class="mini">選項</strong>
      <button class="btn" data-act="opt-add">新增選項</button>
    </div>

    <div data-act="opt-list"></div>
  `;

  // 綁定：名稱
  const $pname = box.querySelector<HTMLInputElement>('[data-act="pname"]')!;
  $pname.oninput = () => {
    p.name = $pname.value.trim();
    saveToStorage(project);
    bus.emit("PART_UPDATED", { partId: p.id, patch: { name: p.name } });
  };

  // 綁定：模式
  const $pmode = box.querySelector<HTMLSelectElement>('[data-act="pmode"]')!;
  $pmode.onchange = () => {
    const val = $pmode.value === "multi" ? "multi" : "single";
    p.mode = val;
    // 若由 multi → single，並已有多筆選取，保留第一筆
    const current = project.selections.parts?.[p.id];
    if (val === "single") {
      if (Array.isArray(current)) {
        project.selections.parts[p.id] = current[0] ?? null;
      } else if (typeof current !== "string") {
        project.selections.parts[p.id] = null;
      }
    } else {
      // single → multi，將單值轉陣列
      if (typeof current === "string") {
        project.selections.parts[p.id] = current ? [current] : [];
      } else if (!Array.isArray(current)) {
        project.selections.parts[p.id] = [];
      }
    }
    saveToStorage(project);
    bus.emit("PART_UPDATED", { partId: p.id, patch: { mode: p.mode } });
  };

  // 關閉
  const $close = box.querySelector<HTMLButtonElement>('[data-act="close"]')!;
  $close.onclick = () => {
    el.style.display = "none";
    el.innerHTML = "";
    bus.emit("PART_EDIT_CLOSED", { partId: p.id });
  };

  // 新增選項
  const $addOpt = box.querySelector<HTMLButtonElement>('[data-act="opt-add"]')!;
  $addOpt.onclick = () => {
    const oid = uid("opt");
    const opt: PartOption = { id: oid, name: "新選項", layerIds: [] };
    p.options.push(opt);
    saveToStorage(project);
    bus.emit("PART_OPTION_CREATED", { partId: p.id, optionId: oid });
    renderOptionsList();
  };

  // 選項清單
  const $optList = box.querySelector<HTMLElement>('[data-act="opt-list"]')!;
  const renderOptionsList = () => {
    $optList.innerHTML = "";

    for (const opt of p.options) {
      const row = document.createElement("div");
      row.className = "row";
      row.style.flexWrap = "wrap";
      row.style.gap = "8px";

      // 文字輸入（改名）
      const nameWrap = document.createElement("label");
      nameWrap.textContent = "名稱 ";
      const $name = document.createElement("input");
      $name.type = "text";
      $name.value = opt.name;
      $name.oninput = () => {
        opt.name = $name.value.trim();
        saveToStorage(project);
        bus.emit("PART_OPTION_UPDATED", {
          partId: p.id,
          optionId: opt.id,
          patch: { name: opt.name },
        });
      };
      nameWrap.appendChild($name);

      // 顯示圖層綁定數量
      const stat = document.createElement("span");
      stat.className = "mini muted";
      stat.textContent = `綁定圖層：${opt.layerIds?.length ?? 0}`;

      // 管理綁定（開 Drawer 或其他 UI）
      const manageBtn = document.createElement("button");
      manageBtn.className = "btn";
      manageBtn.textContent = "管理綁定圖層";
      manageBtn.onclick = () => {
        bus.emit("OPEN_DRAWER", {
          kind: "part-option-bind-layers",
          partId: p.id,
          optionId: opt.id,
        });
      };

      // 刪除選項
      const delBtn = document.createElement("button");
      delBtn.className = "btn danger";
      delBtn.textContent = "刪除此選項";
      delBtn.onclick = () => {
        if (!confirm(`刪除選項「${opt.name}」？`)) return;
        // 從部件移除
        p.options = p.options.filter((o) => o.id !== opt.id);
        // 清理 selections
        const cur = project.selections.parts?.[p.id];
        if (typeof cur === "string" && cur === opt.id) {
          project.selections.parts[p.id] = null;
        } else if (Array.isArray(cur)) {
          project.selections.parts[p.id] = cur.filter((x) => x !== opt.id);
        }
        saveToStorage(project);
        bus.emit("PART_OPTION_DELETED", { partId: p.id, optionId: opt.id });
        renderOptionsList();
      };

      // 標示 ID
      const idTag = document.createElement("span");
      idTag.className = "mini";
      idTag.textContent = `Option ID: ${opt.id}`;

      row.append(idTag, nameWrap, stat, manageBtn, delBtn);
      $optList.appendChild(row);
    }
  };

  renderOptionsList();
  el.appendChild(box);
}
