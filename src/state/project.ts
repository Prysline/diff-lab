import { Project, CanvasConfig, Part, Variant, Layer, Mask, Preset, AttachmentRef, PartOption } from "../types/models";
import { uid } from "../lib/id";

export function defaultCanvas(): CanvasConfig {
  return { width: 512, height: 512, scale: 1, background: "checker" };
}

export function emptyProject(name = "Demo Project"): Project {
  return {
    canvas: defaultCanvas(),
    parts: [],
    variants: [],
    layers: [],
    masks: [],
    presets: [],
    selections: { parts: {}, variants: {} },
    meta: { version: "0.5.0", createdAt: new Date().toISOString(), name }
  };
}

/**
 * 將舊版 Project 正規化為 v0.5：
 * - variants map → array
 * - variants.linkedLayers → variants.boundLayers（若空，用 layers[].linkedBy 反推並合併去重）
 * - variants.attachLayers → variants.attachments（支援舊欄位 type → kind）
 * - presets.layerParams / selections.layerParams → layerOverrides
 * - masks: mode/invert → maskMode/maskInvert
 * - layers: 刪除 linkedBy / asMask，補預設
 * - parts: type → mode，variants[] → options[]
 */
export function migrate(input: any): Project {
  const p: any = structuredClone(input ?? {});

  // 基本保底
  p.meta = p.meta ?? {};
  p.meta.version = "0.5.0";
  p.meta.createdAt = p.meta.createdAt ?? new Date().toISOString();
  p.canvas = p.canvas ?? { width: 512, height: 512, scale: 1, background: "checker" };
  if (typeof p.canvas.scale !== "number") p.canvas.scale = 1;
  if (!p.canvas.background) p.canvas.background = "checker";

  // parts: type → mode, variants[] → options[]
  if (Array.isArray(p.parts)) {
    for (const part of p.parts) {
      part.mode = part.type === "multi" ? "multi" : "single";
      delete part.type;
      if (Array.isArray(part.variants)) {
        part.options = (part.variants as string[]).map((vid) => ({
          id: vid,
          name: vid,
          layerIds: [],
        } as PartOption));
        delete part.variants;
      } else {
        part.options = Array.isArray(part.options) ? part.options : [];
      }
    }
  } else {
    p.parts = [];
  }

  // 先保留 layers 原始 linkedBy，稍後用來回填，再做正規化
  const layers: Layer[] = Array.isArray(p.layers) ? p.layers : [];
  const inferredBound = new Map<string, Set<string>>(); // variantId -> layerId set
  for (const l of layers) {
    const linkedBy = (l as any).linkedBy;
    if (Array.isArray(linkedBy)) {
      for (const vid of linkedBy) {
        if (typeof vid === "string" && vid) {
          if (!inferredBound.has(vid)) inferredBound.set(vid, new Set());
          inferredBound.get(vid)!.add(l.id);
        }
      }
    }
    // 清理/正規化 layer 欄位
    delete (l as any).linkedBy;
    delete (l as any).asMask;
    if (!l.blendMode) l.blendMode = "source-over";
    if (typeof l.opacity !== "number") l.opacity = 1;
    if (typeof l.visible !== "boolean") l.visible = true;
    if (typeof l.zIndex !== "number") l.zIndex = typeof (l as any).z !== "number" ? 0 : (l as any).z;
  }
  p.layers = layers;

  // masks: mode/invert → maskMode/maskInvert
  if (Array.isArray(p.masks)) {
    for (const m of p.masks) {
      if ((m as any).mode && !m.maskMode) {
        (m as any).maskMode = (m as any).mode;
        delete (m as any).mode;
      }
      if (typeof (m as any).invert === "boolean" && (m as any).maskInvert === undefined) {
        (m as any).maskInvert = (m as any).invert;
        delete (m as any).invert;
      }
      if ((m as any).src && !(m as any).imageSrc) {
        (m as any).imageSrc = (m as any).src;
        delete (m as any).src;
      }
    }
  } else {
    p.masks = [];
  }

  // variants: map → array；linkedLayers → boundLayers；attachLayers → attachments（type → kind）
  let variantsArr: Variant[] = [];
  if (p.variants && !Array.isArray(p.variants)) {
    for (const [id, v] of Object.entries<any>(p.variants)) {
      const oldLinked: string[] = Array.isArray(v.linkedLayers) ? v.linkedLayers : [];
      const merged = new Set<string>(oldLinked);
      if (inferredBound.has(id)) {
        for (const lid of inferredBound.get(id)!) merged.add(lid);
      }
      // attachments
      let attachments: AttachmentRef[] = [];
      const oldAttach = v.attachLayers;
      if (Array.isArray(oldAttach)) {
        attachments = oldAttach.map((item: any) => {
          if (typeof item === "string") {
            return { layerId: item, enabled: true } as AttachmentRef;
          }
          const layerId = item?.layerId ?? item?.id ?? "";
          return {
            layerId,
            kind: typeof item?.kind === "string"
              ? item.kind
              : (typeof item?.type === "string" ? item.type : undefined),
            enabled: typeof item?.enabled === "boolean" ? item.enabled : true,
          } as AttachmentRef;
        }).filter(x => x.layerId);
      }

      variantsArr.push({
        id,
        name: v.name ?? id,
        type: "custom",
        enabled: typeof v.enabled === "boolean" ? v.enabled : false,
        order: typeof v.order === "number" ? v.order : 0,
        boundLayers: Array.from(merged),
        attachments,
      } as Variant);
    }
  } else if (Array.isArray(p.variants)) {
    // 已是陣列就只做欄位正規化與回填
    variantsArr = (p.variants as Variant[]).map((v: any) => {
      const merged = new Set<string>(Array.isArray(v.boundLayers) ? v.boundLayers : []);
      const fallback = Array.isArray(v.linkedLayers) ? v.linkedLayers : [];
      for (const lid of fallback) merged.add(lid);
      if (inferredBound.has(v.id)) for (const lid of inferredBound.get(v.id)!) merged.add(lid);

      // attachments normalize（含 type → kind）
      let attachments: AttachmentRef[] = [];
      const oldAttach = (v as any).attachLayers ?? v.attachments;
      if (Array.isArray(oldAttach)) {
        attachments = oldAttach.map((item: any) => {
          if (typeof item === "string") return { layerId: item, enabled: true } as AttachmentRef;
          const layerId = item?.layerId ?? item?.id ?? "";
          return {
            layerId,
            kind: typeof item?.kind === "string"
              ? item.kind
              : (typeof item?.type === "string" ? item.type : undefined),
            enabled: typeof item?.enabled === "boolean" ? item.enabled : true,
          } as AttachmentRef;
        }).filter(x => x.layerId);
      }

      return {
        id: v.id,
        name: v.name ?? v.id,
        type: v.type ?? "custom",
        enabled: typeof v.enabled === "boolean" ? v.enabled : false,
        order: typeof v.order === "number" ? v.order : 0,
        boundLayers: Array.from(merged),
        attachments,
      } as Variant;
    });
  }
  p.variants = variantsArr;

  // selections：舊 { partId: string[] } → 新 { parts: Record<partId, string|string[]> }
  const nextSel = { parts: {} as Record<string, any>, variants: {}, layerOverrides: [] as any[] };
  if (p.selections && typeof p.selections === "object") {
    for (const [partId, arr] of Object.entries<any>(p.selections)) {
      if (Array.isArray(arr)) {
        (nextSel.parts as any)[partId] = arr.length <= 1 ? arr[0] : arr;
      }
    }
  }
  p.selections = nextSel;

  // layerParams → layerOverrides（selections / presets）
  if (Array.isArray(p.selections?.layerParams) && !p.selections.layerOverrides) {
    p.selections.layerOverrides = p.selections.layerParams;
  }
  delete p.selections?.layerParams;

  if (Array.isArray(p.presets)) {
    for (const pr of p.presets as Preset[]) {
      if ((pr as any).selections && typeof (pr as any).selections === "object") {
        const snap = { parts: {} as Record<string, any>, variants: {}, layerOverrides: [] as any[] };
        for (const [partId, arr] of Object.entries<any>((pr as any).selections)) {
          if (Array.isArray(arr)) {
            (snap.parts as any)[partId] = arr.length <= 1 ? arr[0] : arr;
          }
        }
        pr.selections = snap as any;
      }
      if (Array.isArray((pr as any).layerParams) && !pr.layerOverrides) {
        pr.layerOverrides = (pr as any).layerParams;
      }
      delete (pr as any).layerParams;
    }
  } else {
    p.presets = [];
  }

  // 最終版本號
  p.meta.version = "0.5.0";
  return p as Project;
}

// 一個極簡 Demo 專案：3 圖層、1 部件(單選)、1 變體
export function demoProject(): Project {
  const p = emptyProject("DiffLab Demo");
  const baseId = uid("layer");
  const eyeOpen = uid("layer");
  const eyeClose = uid("layer");
  p.layers = [
    { id: baseId, name: "Base", zIndex: 0, visible: true, opacity: 1, blendMode: "source-over", imageSrc: makeSolidDataURL("#ffffff"), group: "base" },
    { id: eyeOpen, name: "Eye Open", zIndex: 1, visible: true, opacity: 1, blendMode: "source-over", imageSrc: makeCircleDataURL("#2b6cb0"), group: "face" },
    { id: eyeClose, name: "Eye Close", zIndex: 1, visible: false, opacity: 1, blendMode: "source-over", imageSrc: makeRectDataURL("#2b6cb0"), group: "face" }
  ];
  p.parts = [{
    id: uid("part"), name: "眼睛", mode: "single",
    options: [
      { id: "open", name: "睜眼", layerIds: [eyeOpen] },
      { id: "close", name: "閉眼", layerIds: [eyeClose] }
    ]
  }];
  const vSmile = { id: uid("var"), name: "笑", type: "expression", enabled: false, boundLayers: [], attachments: [] } as Variant;
  p.variants = [vSmile];
  p.selections.parts = { [p.parts[0].id]: "open" };
  p.selections.variants = { [vSmile.id]: false };
  return p;
}

// 內建小圖生成（不依賴外部檔案）
function makeSolidDataURL(color: string, w = 512, h = 512) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
  return c.toDataURL("image/png");
}
function makeCircleDataURL(color: string, w = 512, h = 512) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(w/2, h/2, Math.min(w,h)/6, 0, Math.PI*2); ctx.fill();
  return c.toDataURL("image/png");
}
function makeRectDataURL(color: string, w = 512, h = 512) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color; ctx.fillRect(w*0.4, h*0.45, w*0.2, h*0.1);
  return c.toDataURL("image/png");
}
