import { Part, Project, Variant } from "../../types/models";
import { bus } from "../../lib/bus";
import { saveToStorage } from "../../state/storage";
import { uid } from "../../lib/id";

export function renderVariants(
  el: HTMLElement,
  project: Project,
  partId: string
) {
  console.log("renderVariants");
  const part = project.parts.find((x) => x.id === partId);
  if (!part) return;

  const variantsList = document.createElement("div");
  variantsList.className = "variants-list";

  renderVariantList(variantsList, project, part);
  el.append(variantsList);

  renderAttachmentsList(el, project, part);
  //   const section = document.createElement("div");
  //   section.className = "stack";

  //   // === 基本資訊列 ===
  //   const row = document.createElement("div");
  //   row.className = "row";

  //   const id = `var-${v.id}`;
  //   const input = document.createElement("input");
  //   input.mode = "checkbox";
  //   input.id = id;
  //   const enabled = project.selections.variants?.[v.id];
  //   input.checked = !!enabled;

  //   const lab = document.createElement("label");
  //   lab.htmlFor = id;
  //   lab.textContent = v.name;

  //   const tag = document.createElement("span");
  //   tag.className = "badge";
  //   tag.textContent = v.mode;

  //   input.onchange = () => {
  //     project.selections.variants[v.id] = input.checked;
  //     bus.emit("VARIANT_TOGGLED", { id: v.id, enabled: input.checked });
  //     saveToStorage(project);
  //   };

  //   row.append(input, lab, tag);
  //   section.append(row);

  //   // === 綁定圖層顯示 ===
  //   if (v.boundLayers && v.boundLayers.length > 0) {
  //     const layersRow = document.createElement("div");
  //     layersRow.className = "row mini muted";
  //     layersRow.textContent = `綁定圖層：${v.boundLayers.length} 個`;
  //     // TODO: 點擊可開 Drawer 詳細管理
  //     section.append(layersRow);
  //   } else {
  //     const noneRow = document.createElement("div");
  //     noneRow.className = "row mini muted";
  //     noneRow.textContent = "尚未綁定圖層";
  //     section.append(noneRow);
  //   }

  //   // === 附屬差分 attachments ===
  //   if (v.attachments && v.attachments.length > 0) {
  //     const byKind = new Map<string, { total: number; enabled: number }>();
  //     v.attachments.forEach((a) => {
  //       const k = a.kind?.trim() || "附屬差分";
  //       if (!byKind.has(k)) byKind.set(k, { total: 0, enabled: 0 });
  //       const stat = byKind.get(k)!;
  //       stat.total++;
  //       if (a.enabled) stat.enabled++;
  //     });

  //     const wrap = document.createElement("div");
  //     wrap.className = "row";
  //     wrap.style.flexWrap = "wrap";

  //     const title = document.createElement("span");
  //     title.className = "mini";
  //     title.style.marginRight = "8px";
  //     title.textContent = "附屬差分：";
  //     wrap.appendChild(title);

  //     byKind.forEach((stat, kind) => {
  //       const lab = document.createElement("label");
  //       lab.className = "mini";
  //       lab.style.marginRight = "10px";
  //       const chk = document.createElement("input");
  //       chk.mode = "checkbox";
  //       chk.checked = stat.enabled > 0;
  //       chk.onchange = () => {
  //         v.attachments.forEach((a) => {
  //           const k = a.kind?.trim() || "附屬差分";
  //           if (k === kind) a.enabled = chk.checked;
  //         });
  //         bus.emit("VARIANT_ATTACHMENTS_TOGGLED", {
  //           variantId: v.id,
  //           kind,
  //           enabled: chk.checked,
  //         });
  //         saveToStorage(project);
  //         renderVariants(el, project); // 更新 UI
  //       };
  //       const txt = document.createElement("span");
  //       txt.textContent = ` ${kind}`;
  //       lab.append(chk, txt);
  //       wrap.appendChild(lab);
  //     });

  //     section.append(wrap);
  //   } else {
  //     const wrap = document.createElement("div");
  //     wrap.className = "row mini muted";
  //     wrap.textContent = "沒有附屬差分";
  //     section.append(wrap);
  //   }

  //   panel.append(section, document.createElement("hr"));
  // }

  // el.append(panel);
}

function renderVariantList(el: HTMLElement, project: Project, part: Part) {
  el.innerHTML = "";
  for (const vid of part.variants) {
    const variant = project.variants.find((x) => x.id === vid);
    if (!variant) continue;
    const item = createVariantItem(project, part.id, variant);
    el.append(item);
  }
}

function renderAttachmentsList(el: HTMLElement, project: Project, part: Part) {
  // === 附屬差分：顯示目前唯一選取的變體的差分開關 ===
  const selection = project.selections.parts[part.id] || [];
  // 單選部件：選到1個變體才顯示
  // 複選部件：只在恰好選到1個變體時顯示（避免歧義）
  const showAttach = selection.length === 1;
  const wrap = document.createElement("div");
  wrap.className = "row row-left";
  wrap.style.flexWrap = "wrap";
  if (!showAttach) {
    wrap.innerHTML = `<span class="mini muted">${
      part.mode === "single"
        ? "選擇一個變體以顯示其附屬差分開關"
        : "目前選到多個或沒有變體，暫不顯示附屬差分開關"
    }</span>`;
    el.appendChild(wrap);
    return;
  }
  const vid = selection[0];
  const variant = project.variants.find((x) => x.id === vid);
  if (!variant) return;
  const attaches = variant && variant.attachments ? variant.attachments : [];
  if (!attaches.length) {
    wrap.innerHTML = `<span class="mini muted">此變體尚無附屬差分</span>`;
    el.appendChild(wrap);
    return;
  }
  // 依「type」彙總：同一類型當作一個開關
  const byType = new Map<string, { total: number; enabled: number }>();
  const overrides = (project.selections.attachments[variant.id] ??= {});
  for (const attachment of attaches) {
    const kind =
      attachment.kind && attachment.kind.trim()
        ? attachment.kind.trim()
        : "附屬差分";
    if (!byType.has(kind))
      byType.set(kind, {
        total: 0,
        enabled: 0,
      });
    const stat = byType.get(kind)!;
    stat.total++;
    if ((overrides[attachment.layerId] ?? attachment.enabled) !== false) {
      stat.enabled++;
    }
  }
  // 生成切換 UI
  const frag = document.createDocumentFragment();
  byType.forEach((stat, kind) => {
    const lab = document.createElement("label");
    lab.className = "mini";
    lab.style.marginRight = "10px";
    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.checked = stat.enabled === stat.total;
    chk.indeterminate = stat.enabled > 0 && stat.enabled < stat.total;
    chk.onchange = () => {
      attaches.forEach((attachment) => {
        const attachmentKind  =
          attachment.kind && attachment.kind.trim()
            ? attachment.kind.trim()
            : "附屬差分";
        if (attachmentKind === kind) {
          overrides[attachment.layerId] = chk.checked;
        }
      });
      bus.emit("VARIANT_ATTACHMENT_TOGGLED", {
        variantId: variant.id,
      });
    };
    const txt = document.createElement("span");
    txt.textContent = ` ${kind}`;
    lab.appendChild(chk);
    lab.appendChild(txt);
    frag.appendChild(lab);
  });
  // 標題
  const title = document.createElement("span");
  title.className = "mini";
  title.style.marginRight = "8px";
  title.textContent = "附屬差分：";
  const list = document.createElement("div");
  list.className = "row-left mini";
  list.style.flexWrap = "wrap";
  list.appendChild(frag);

  wrap.appendChild(title);
  wrap.appendChild(list);
  el.appendChild(wrap);
}

export function createVariant(
  project: Project,
  type: Variant["type"] = "custom"
): Variant {
  const variant: Variant = {
    id: uid("var"),
    name: "新變體",
    type,
    boundLayers: [],
    attachments: [],
  };
  variant.order = project.variants.length + 1;
  return variant;
}

function createVariantItem(
  project: Project,
  partId: string,
  variant: Variant
): HTMLDivElement {
  const chip = document.createElement("div");
  chip.className = "chip chip-variant";
  chip.textContent = variant.name;

  const active = (project.selections.parts[partId] || []).includes(variant.id);
  if (active) chip.classList.add("is-active");

  chip.onclick = () => {
    toggleVariant(project, partId, variant.id);
    bus.emit("VARIANT_TOGGLED", { id: variant.id, enabled: active });
  };

  return chip;
}

export function addVariant(project: Project, variant: Variant) {
  project.variants.push(variant);
  project.selections.variants[variant.id] = false;
}

export function updateVariant(
  project: Project,
  variantId: string,
  patch: Partial<Variant>
) {
  const variant = project.variants.find((v) => v.id === variantId);
  if (!variant) return;
  Object.assign(variant, patch);
}

export function deleteVariant(
  project: Project,
  variantId: string,
  _part?: Part
) {
  project.variants = project.variants.filter((v) => v.id !== variantId);
  project.variants.forEach((variant, index) => {
    variant.order = index + 1;
  });
  for (const part of project.parts) {
    part.variants = part.variants.filter((id) => id !== variantId);
    const current = project.selections.parts[part.id] ?? [];
    project.selections.parts[part.id] = current.filter((id) => id !== variantId);
  }
  delete project.selections.variants[variantId];
  delete project.selections.attachments[variantId];

  for (const preset of project.presets) {
    for (const partId of Object.keys(preset.selections.parts)) {
      preset.selections.parts[partId] = preset.selections.parts[partId].filter(
        (id) => id !== variantId
      );
    }
    delete preset.selections.variants[variantId];
    delete preset.selections.attachments[variantId];
    for (const layerId of Object.keys(preset.layerBindings ?? {})) {
      preset.layerBindings![layerId] = preset.layerBindings![layerId].filter(
        (id) => id !== variantId
      );
    }
  }
}

export function toggleVariant(
  project: Project,
  partId: string,
  variantId: string
) {
  const part = project.parts.find((part) => part.id === partId);
  if (!part) return;

  const currentVariants = project.selections.parts[partId] || [];
  if (part.mode === "single") {
    project.selections.parts[partId] = [];
  } else if (part.mode === "multi" && currentVariants.includes(variantId)) {
    const index = currentVariants.indexOf(variantId);
    if (index >= 0) currentVariants.splice(index, 1);
    return;
  }
  project.selections.parts[partId].push(variantId);
}
