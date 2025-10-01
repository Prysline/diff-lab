import { Project, Variant } from "../types/models";
import { bus } from "../lib/bus";
import { saveToStorage } from "../state/storage";

export function renderVariants(el: HTMLElement, project: Project) {
  el.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "panel stack";

  // 排序：若有 order，依 order；否則依加入順序
  const variants = [...project.variants].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );

  for (const v of variants) {
    const section = document.createElement("div");
    section.className = "stack";

    // === 基本資訊列 ===
    const row = document.createElement("div");
    row.className = "row";

    const id = `var-${v.id}`;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    const enabled = project.selections.variants?.[v.id] ?? v.enabled;
    input.checked = !!enabled;

    const lab = document.createElement("label");
    lab.htmlFor = id;
    lab.textContent = v.name;

    const tag = document.createElement("span");
    tag.className = "badge";
    tag.textContent = v.type;

    input.onchange = () => {
      project.selections.variants[v.id] = input.checked;
      v.enabled = input.checked; // 同步模型
      bus.emit("VARIANT_TOGGLED", { id: v.id, enabled: input.checked });
      saveToStorage(project);
    };

    row.append(input, lab, tag);
    section.append(row);

    // === 綁定圖層顯示 ===
    if (v.boundLayers && v.boundLayers.length > 0) {
      const layersRow = document.createElement("div");
      layersRow.className = "row mini muted";
      layersRow.textContent = `綁定圖層：${v.boundLayers.length} 個`;
      // TODO: 點擊可開 Drawer 詳細管理
      section.append(layersRow);
    } else {
      const noneRow = document.createElement("div");
      noneRow.className = "row mini muted";
      noneRow.textContent = "尚未綁定圖層";
      section.append(noneRow);
    }

    // === 附屬差分 attachments ===
    if (v.attachments && v.attachments.length > 0) {
      const byKind = new Map<string, { total: number; enabled: number }>();
      v.attachments.forEach((a) => {
        const k = a.kind?.trim() || "附屬差分";
        if (!byKind.has(k)) byKind.set(k, { total: 0, enabled: 0 });
        const stat = byKind.get(k)!;
        stat.total++;
        if (a.enabled) stat.enabled++;
      });

      const wrap = document.createElement("div");
      wrap.className = "row";
      wrap.style.flexWrap = "wrap";

      const title = document.createElement("span");
      title.className = "mini";
      title.style.marginRight = "8px";
      title.textContent = "附屬差分：";
      wrap.appendChild(title);

      byKind.forEach((stat, kind) => {
        const lab = document.createElement("label");
        lab.className = "mini";
        lab.style.marginRight = "10px";
        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.checked = stat.enabled > 0;
        chk.onchange = () => {
          v.attachments.forEach((a) => {
            const k = a.kind?.trim() || "附屬差分";
            if (k === kind) a.enabled = chk.checked;
          });
          bus.emit("VARIANT_ATTACHMENTS_TOGGLED", {
            variantId: v.id,
            kind,
            enabled: chk.checked,
          });
          saveToStorage(project);
          renderVariants(el, project); // 更新 UI
        };
        const txt = document.createElement("span");
        txt.textContent = ` ${kind}`;
        lab.append(chk, txt);
        wrap.appendChild(lab);
      });

      section.append(wrap);
    } else {
      const wrap = document.createElement("div");
      wrap.className = "row mini muted";
      wrap.textContent = "沒有附屬差分";
      section.append(wrap);
    }

    panel.append(section, document.createElement("hr"));
  }

  el.append(panel);
}
