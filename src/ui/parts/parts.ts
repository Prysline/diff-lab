import { PanelPartElements, Part, Project } from "../../types/models";
import { bus } from "../../lib/bus";
import { saveToStorage } from "../../state/storage";
import { uid } from "../../lib/id";
import { deleteVariant, renderVariants } from "./variants";

export function renderParts(els: PanelPartElements, project: Project) {
  const { panelEl, toolsRowEl, listEl, partEditorEl } = els;
  renderPartList(listEl, project);

  // 先清空工具列，避免重複添加按鈕
  toolsRowEl.innerHTML = "";

  // === 新增部件按鈕 ===
  const addBtn = document.createElement("button");
  addBtn.className = "btn";
  addBtn.textContent = "新增部件";
  addBtn.onclick = () => {
    const id = uid("part");
    const newPart: Part = createPart("新部件");
    addPart(project, newPart);
    saveToStorage(project);
    bus.emit("PARTS_CHANGED", { id, action: "add" });
    renderPartList(listEl, project);
  };

  toolsRowEl.append(addBtn);
}

function createPart(name: string, mode: "single" | "multi" = "single"): Part {
  return {
    id: uid("part"),
    name,
    mode,
    variants: [],
  };
}

function addPart(project: Project, part: Part) {
  project.parts.push(part);
  project.selections.parts[part.id] = [];
}

export function deletePart(project: Project, partId: string) {
  const removed = project.parts.find((part) => part.id === partId);
  if (!removed) return;
  project.parts = project.parts.filter((p) => p.id !== partId);
  delete project.selections.parts[partId];
  for (const preset of project.presets) {
    delete preset.selections.parts[partId];
  }

  const stillReferenced = new Set(
    project.parts.flatMap((part) => part.variants)
  );
  for (const variantId of removed.variants) {
    if (!stillReferenced.has(variantId)) deleteVariant(project, variantId);
  }
}

export function renderPartList(el: HTMLElement, project: Project) {
  el.innerHTML = "";
  if (project.parts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "尚未建立部件。新增部件後，即可整理表情與姿勢變體。";
    el.appendChild(empty);
    return;
  }
  const panel = document.createElement("div");
  panel.className = "parts-list";

  // === 部件清單 ===
  for (const part of project.parts) {
    const partItem = document.createElement("div");
    partItem.className = "part-item";

    // 標題列：名稱 + 模式 + 編輯 / 刪除
    const title = document.createElement("div");
    title.className = "row-just";

    const left = document.createElement("span");
    left.innerHTML = `<strong>${part.name}</strong> <span class="pill">${
      part.mode === "single" ? "單選" : "複選"
    }</span>`;

    const right = document.createElement("span");
    const editBtn = document.createElement("button");
    editBtn.className = "btn";
    editBtn.textContent = "編輯";
    editBtn.onclick = () => {
      bus.emit("PART_EDIT_OPENED", { partId: part.id });
    };

    const delBtn = document.createElement("button");
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "刪除";
    delBtn.onclick = () => {
      if (confirm(`確定刪除部件 ${part.name}？`)) {
        deletePart(project, part.id);
        saveToStorage(project);
        bus.emit("PARTS_CHANGED", { id: part.id, action: "delete" });
        renderPartList(el, project);
      }
    };

    right.append(editBtn, delBtn);
    title.append(left, right);
    partItem.append(title);

    // === 選項列表 ===
    renderVariants(partItem, project, part.id);
    // const current = project.selections.parts?.[part.id];
    // for (const vid of part.variants) {
    //   const v = project.variants.find((x) => x.id === vid);
    //   if (!v) continue;

    //   const row = document.createElement("div");
    //   row.className = "row";

    //   const inputId = `part-${part.id}-${vid}`;
    //   const input = document.createElement("input");
    //   input.id = inputId;
    //   input.type = part.mode === "single" ? "radio" : "checkbox";
    //   input.name = `part-${part.id}`;

    //   if (part.mode === "single") {
    //     // 你的型別允許 string | string[] | null
    //     input.checked =
    //       (typeof current === "string" && current === vid) ||
    //       (Array.isArray(current) && current[0] === vid) ||
    //       false;
    //   } else {
    //     input.checked = Array.isArray(current)
    //       ? current.includes(vid)
    //       : typeof current === "string"
    //       ? current === vid
    //       : false;
    //   }

    //   const lab = document.createElement("label");
    //   lab.htmlFor = inputId;
    //   lab.textContent = v.name;

    //   input.onchange = () => {
    //     if (part.mode === "single") {
    //       project.selections.parts[part.id] = [vid]; // 單選直接放字串
    //     } else {
    //       const arr = Array.isArray(project.selections.parts[part.id])
    //         ? (project.selections.parts[part.id] as string[])
    //         : [];
    //       if (input.checked) {
    //         if (!arr.includes(vid)) arr.push(vid);
    //       } else {
    //         const i = arr.indexOf(vid);
    //         if (i >= 0) arr.splice(i, 1);
    //       }
    //       project.selections.parts[part.id] = arr;
    //     }
    //     bus.emit("PART_SELECTION_CHANGED", { partId: part.id, variantId: vid });
    //     saveToStorage(project);
    //   };

    //   row.append(input, lab);
    //   variantsList.append(row);
    // }

    panel.append(partItem);
  }

  el.append(panel);
}
