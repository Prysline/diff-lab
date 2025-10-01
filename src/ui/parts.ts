import { Part, Project } from "../types/models";
import { bus } from "../lib/bus";
import { saveToStorage } from "../state/storage";
import { uid } from "../lib/id";

export function renderParts(el: HTMLElement, project: Project) {
  el.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "panel stack";

  // === 新增部件按鈕 ===
  const addBtn = document.createElement("button");
  addBtn.className = "btn";
  addBtn.textContent = "新增部件";
  addBtn.onclick = () => {
    const id = uid("part");
    const newPart: Part = {
      id,
      name: "新部件",
      mode: "single",
      options: [],
    };
    project.parts.push(newPart);
    project.selections.parts[id] = null; // 建議型別允許 null
    saveToStorage(project);
    bus.emit("PARTS_CHANGED", { id, action: "add" });
    renderParts(el, project);
  };
  panel.append(addBtn, document.createElement("hr"));

  // === 部件清單 ===
  for (const part of project.parts) {
    const section = document.createElement("div");
    section.className = "stack";

    // 標題列：名稱 + 模式 + 編輯 / 刪除
    const title = document.createElement("div");
    title.className = "row";
    title.style.justifyContent = "space-between";

    const left = document.createElement("span");
    left.innerHTML = `<strong>${part.name}</strong> <span class="badge">${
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
    delBtn.className = "btn danger";
    delBtn.textContent = "刪除";
    delBtn.onclick = () => {
      if (confirm(`確定刪除部件 ${part.name}？`)) {
        project.parts = project.parts.filter((p) => p.id !== part.id);
        delete project.selections.parts[part.id];
        saveToStorage(project);
        bus.emit("PARTS_CHANGED", { id: part.id, action: "delete" });
        renderParts(el, project);
      }
    };

    right.append(editBtn, delBtn);
    title.append(left, right);
    section.append(title);

    // === 選項列表 ===
    const current = project.selections.parts?.[part.id];
    for (const opt of part.options) {
      const row = document.createElement("div");
      row.className = "row";

      const inputId = `part-${part.id}-${opt.id}`;
      const input = document.createElement("input");
      input.id = inputId;
      input.type = part.mode === "single" ? "radio" : "checkbox";
      input.name = `part-${part.id}`;
      if (part.mode === "single") {
        input.checked = current === opt.id;
      } else {
        input.checked = Array.isArray(current)
          ? current.includes(opt.id)
          : false;
      }

      const lab = document.createElement("label");
      lab.htmlFor = inputId;
      lab.textContent = opt.name;

      input.onchange = () => {
        if (part.mode === "single") {
          project.selections.parts[part.id] = opt.id;
        } else {
          const arr = Array.isArray(project.selections.parts[part.id])
            ? (project.selections.parts[part.id] as string[])
            : [];
          if (input.checked) {
            if (!arr.includes(opt.id)) arr.push(opt.id);
          } else {
            const i = arr.indexOf(opt.id);
            if (i >= 0) arr.splice(i, 1);
          }
          project.selections.parts[part.id] = arr;
        }
        bus.emit("PART_SELECTION_CHANGED", {
          partId: part.id,
          optionId: opt.id,
        });
        saveToStorage(project);
      };

      row.append(input, lab);
      section.append(row);
    }

    panel.append(section, document.createElement("hr"));
  }

  el.append(panel);
}
