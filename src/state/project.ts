import {
  Project,
  CanvasConfig,
  Part,
  Variant,
  Layer,
  Mask,
  Preset,
  AttachmentRef,
  SelectionSnapshot,
  BlendMode,
  ProjectMeta,
} from "../types/models";
import { uid } from "../lib/id";
import { VARIANT_TYPES } from "../constants";

export function defaultCanvas(): CanvasConfig {
  return { width: 512, height: 512, scale: 1, background: "checker", mirrorX: false };
}

export function emptyProject(name = "Demo Project"): Project {
  return {
    canvas: defaultCanvas(),
    parts: [],
    variants: [],
    layers: [],
    masks: [],
    presets: [],
    selections: {
      parts: {}, variants: {},
      attachments: {}
    },
    meta: { version: "0.5.0", createdAt: new Date().toISOString(), name },
  };
}

/* ----------------------- Helpers：統一/去重/取名 ----------------------- */
const isNonEmptyString = (x: unknown): x is string =>
  typeof x === "string" && x.trim().length > 0;

type RawAttachment =
  | string
  | {
      layerId?: unknown;
      id?: unknown;
      kind?: unknown;
      type?: unknown;
      enabled?: unknown;
    }
  | null
  | undefined;

/** attachments item → AttachmentRef；非法資料回傳 null */
function normalizeAttachment(item: RawAttachment): AttachmentRef | null {
  if (typeof item === "string") {
    const layerId = item.trim();
    return layerId ? { layerId, enabled: true } : null;
  }
  if (!item || typeof item !== "object") return null;

  const layerId =
    (isNonEmptyString((item as any).layerId) &&
      String((item as any).layerId)) ||
    (isNonEmptyString((item as any).id) && String((item as any).id)) ||
    "";

  if (!isNonEmptyString(layerId)) return null;

  const kindRaw = (item as any).kind ?? (item as any).type;
  const kind = isNonEmptyString(kindRaw) ? String(kindRaw) : undefined;

  const enabledVal = (item as any).enabled;
  const enabled = typeof enabledVal === "boolean" ? enabledVal : true;

  return { layerId, kind, enabled };
}

/** 收集並去重 boundLayers：v.boundLayers → v.linkedLayers → inferredBound */
function collectBoundLayers(
  v: any,
  id: string,
  inferredBound: Map<string, Set<string>>
): string[] {
  const merged = new Set<string>();

  const addList = (lst: unknown) => {
    if (Array.isArray(lst))
      for (const x of lst) if (isNonEmptyString(x)) merged.add(x);
  };

  addList(v?.boundLayers);
  addList(v?.linkedLayers);

  const inferred = inferredBound.get(id);
  if (inferred)
    for (const lid of inferred) if (isNonEmptyString(lid)) merged.add(lid);

  return Array.from(merged);
}

/** 基礎欄位：統一預設值 */
function normalizeVariantBase(
  v: any,
  id: string
): Pick<Variant, "id" | "name" | "type" | "order"> {
  return {
    id,
    name: isNonEmptyString(v?.name) ? String(v.name) : id,
    type: isVariantType(v?.type) ? v.type : "custom",
    order: typeof v?.order === "number" ? v.order : 0,
  };
}

type VariantType = (typeof VARIANT_TYPES)[number];
function isVariantType(x: any): x is VariantType {
  return VARIANT_TYPES.includes(x as VariantType);
}

/** 取得變體名稱：支援 map / array 兩種舊格式 */
function getVariantNameFromAny(variants: any, vid: string): string {
  if (!variants) return vid;
  if (Array.isArray(variants)) {
    const found = variants.find((x: any) => x?.id === vid);
    return isNonEmptyString(found?.name) ? found.name : vid;
  }
  // object map
  const node = variants[vid];
  return isNonEmptyString(node?.name) ? node.name : vid;
}

/** 主：把 p.variants（map or array）正規化為 Variant[] */
function normalizeVariants(
  p: { variants?: Record<string, any> | any[] | null | undefined },
  inferredBound: Map<string, Set<string>>
): Variant[] {
  const out: Variant[] = [];
  if (!p?.variants) return out;

  const entries: Array<{ id: string; v: any }> = [];

  if (p.variants && !Array.isArray(p.variants)) {
    for (const [key, v] of Object.entries<any>(p.variants)) {
      const id =
        (isNonEmptyString(v?.id) && String(v.id)) ||
        (isNonEmptyString(key) ? key : "");
      if (!id) continue;
      entries.push({ id, v });
    }
  } else if (Array.isArray(p.variants)) {
    for (const v of p.variants as any[]) {
      const id = isNonEmptyString(v?.id) ? String(v.id) : "";
      if (!id) continue;
      entries.push({ id, v });
    }
  }

  for (const { id, v } of entries) {
    const base = normalizeVariantBase(v, id);
    const boundLayers = collectBoundLayers(v, id, inferredBound);

    const rawAttach = v?.attachLayers ?? v?.attachments ?? [];
    const attachList = Array.isArray(rawAttach) ? rawAttach : [];
    const normalized = attachList
      .map(normalizeAttachment)
      .filter((x): x is AttachmentRef => !!x);

    // 去重：以「最後出現」為準
    const byId = new Map<string, AttachmentRef>();
    for (const a of normalized) byId.set(a.layerId, a);
    const attachments = Array.from(byId.values());

    out.push({ ...base, boundLayers, attachments });
  }

  return out;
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
  const src: any = structuredClone(input ?? {});
  const nowISO = new Date().toISOString();

  /* ------- 基本欄位 ------- */
  const meta: ProjectMeta = {
    version: "0.5.0",
    createdAt: src.meta?.createdAt || nowISO,
    name: src.meta?.name,
  };

  const canvas: CanvasConfig = {
    width: src.canvas?.width ?? 512,
    height: src.canvas?.height ?? 512,
    scale: typeof src.canvas?.scale === "number" ? src.canvas.scale : 1,
    background: src.canvas?.background ?? "checker",
    mirrorX: !!src.canvas?.mirrorX,
  };

  /* ------- parts：type→mode，保留 variants[] ------- */
  const parts: Part[] = Array.isArray(src.parts)
    ? src.parts.map((p: any) => ({
        id: String(p.id),
        name: String(p.name ?? p.id),
        mode: p.type === "multi" ? "multi" : "single",
        variants: Array.isArray(p.variants)
          ? p.variants.map((id: any) => String(id))
          : [],
      }))
    : [];

  /* ------- layers ------- */
  const boundLayersMap = new Map<string, Set<string>>();
  const layers: Layer[] = Array.isArray(src.layers)
    ? src.layers.map((L: any) => {
        const out: Layer = {
          id: String(L.id),
          name: String(L.name ?? L.id),
          zIndex:
            typeof L.zIndex === "number"
              ? L.zIndex
              : typeof L.z === "number"
              ? L.z
              : 0,
          visible: typeof L.visible === "boolean" ? L.visible : true,
          opacity: typeof L.opacity === "number" ? L.opacity : 1,
          blendMode: (L.blendMode ?? "source-over") as BlendMode,
          imageSrc: L.imageSrc ?? L.src ?? undefined,
          maskId: L.maskId ?? null,
          maskMode: L.maskMode ?? undefined,
          maskInvert:
            typeof L.maskInvert === "boolean" ? L.maskInvert : undefined,
          maskSource: L.maskSource ?? "image",
          maskGroups: Array.isArray(L.maskGroups) ? L.maskGroups.slice() : [],
          group: L.group ?? "",
          transform: L.transform ?? undefined,
        };

        if (L.linkedBy.length > 0) {
          if (!boundLayersMap.has(L.linkedBy)) {
            boundLayersMap.set(L.linkedBy, new Set());
          }
          boundLayersMap.get(L.linkedBy)?.add(L.id);
        }

        // 清掉舊欄位
        delete (out as any).linkedBy;
        return out;
      })
    : [];

  /* ------- masks ------- */
  const masks: Mask[] = Array.isArray(src.masks)
    ? src.masks.map((m: any) => ({
        id: String(m.id),
        name: String(m.name ?? m.id),
        imageSrc: m.imageSrc ?? m.src ?? "",
        maskMode: (m.maskMode ?? m.mode ?? "alpha") as "alpha" | "luma",
        maskInvert:
          typeof m.maskInvert === "boolean"
            ? m.maskInvert
            : typeof m.invert === "boolean"
            ? m.invert
            : undefined,
      }))
    : [];

  /* ------- variants（map → array，移除 enabled 狀態） ------- */
  const oldVarMap =
    src.variants && typeof src.variants === "object" ? src.variants : {};
  const variants: Variant[] = Object.keys(oldVarMap).map((vid) => {
    const ov = oldVarMap[vid] || {};
    return {
      id: vid,
      name: String(ov.name ?? vid),
      type: (ov.type as Variant["type"]) || "custom",
      boundLayers: Array.isArray(ov.linkedLayers)
        ? ov.linkedLayers.map((x: any) => String(x))
        : [],
      attachments: Array.isArray(ov.attachLayers)
        ? ov.attachLayers.map((a: any) => ({
            layerId: String(a.layerId),
            kind: a.type ? String(a.type) : undefined,
          }))
        : [],
      order: typeof ov.order === "number" ? ov.order : undefined,
    } as Variant;
  });
  boundLayersMap.forEach((layerIds, vid) => {
    if (!layerIds.size) return;
    const variantId = vid[0]
    const variant = variants.find((v) => v.id === variantId);
    console.log("variant", variant);
    console.log("boundLayers", variantId, layerIds);
    layerIds.forEach((layerId) => {
      if (variant?.boundLayers?.includes(layerId)) return;
      variant?.boundLayers?.push(layerId);
    });
  });

  /* ------- selections：舊 { partId: string[] } → 新快照 ------- */
  const selPartsRaw =
    src.selections && typeof src.selections === "object" ? src.selections : {};
  const snapshot: SelectionSnapshot = {
    parts: {},
    variants: {}, // v0.4 沒有 → 先給空表
    attachments: {}, // 從舊 attachLayers.enabled 搬過來
    layerVisibility: undefined,
    layerOverrides: undefined,
  };

  // parts[]
  for (const p of parts) {
    const list = Array.isArray(selPartsRaw[p.id])
      ? selPartsRaw[p.id].map((x: any) => String(x))
      : [];
    snapshot.parts[p.id] = list.length ? list : [];
  }

  // attachments（把舊 enabled 狀態挪到 selections.attachments）
  for (const vid of Object.keys(oldVarMap)) {
    const ov = oldVarMap[vid];
    if (!Array.isArray(ov?.attachLayers)) continue;
    for (const a of ov.attachLayers) {
      if (!snapshot.attachments![vid]) snapshot.attachments![vid] = {};
      if (typeof a?.enabled === "boolean") {
        snapshot.attachments![vid][String(a.layerId)] = !!a.enabled;
      }
    }
  }

  /* ------- presets（若存在則把 selections 同步轉型） ------- */
  const presets: Preset[] = Array.isArray(src.presets)
    ? src.presets.map((preset: any): Preset => {
        const newSnap: SelectionSnapshot = {
          parts: {},
          variants: {},
          attachments: {},
          layerOverrides: undefined,
        };
        if (
          preset &&
          preset.selections &&
          typeof preset.selections === "object"
        ) {
          for (const p of parts) {
            newSnap.parts[p.id] = preset.selections[p.id];
          }
        }
        if (Array.isArray(preset.layerParams)) {
          // 舊 layerParams → layerOverrides（直接沿用既有欄位型別）
          (newSnap as any).layerOverrides = preset.layerParams;
        } else if (Array.isArray(preset.layerOverrides)) {
          newSnap.layerOverrides = preset.layerOverrides;
        }

        return {
          id: String(
            preset.id ?? `preset_${Math.random().toString(36).slice(2, 8)}`
          ),
          name: String(preset.name ?? "Preset"),
          selections: newSnap,
          layerOverrides: newSnap.layerOverrides,
          exportNameTemplate:
            typeof preset.exportNameTemplate === "string"
              ? preset.exportNameTemplate
              : undefined,
          mirrorX: typeof preset.mirrorX === "boolean" ? preset.mirrorX : undefined,
        };
      })
    : [];

  console.log("presets:", presets);

  /* ------- 規則一、規則二：單選保底 + 缺漏補齊 ------- */
  // 先做一個查表：variantId 屬於哪些 part
  const partByVariant = new Map<string, string[]>();
  for (const p of parts) {
    for (const vid of p.variants) {
      if (!partByVariant.has(vid)) partByVariant.set(vid, []);
      partByVariant.get(vid)!.push(p.id);
    }
  }

  // （1）單選保底：若該 part 沒有任何「啟用中」變體 → 選第一個
  for (const p of parts) {
    if (p.mode !== "single") continue;
    const selected = new Set((snapshot.parts[p.id] || []) as string[]);
    // 啟用的定義：被選到（selected）或被全域打開（snapshot.variants[vid]===true）
    const hasActive =
      p.variants.some((vid) => selected.has(vid)) ||
      p.variants.some((vid) => snapshot.variants[vid] === true);

    if (!hasActive && p.variants.length > 0) {
      snapshot.parts[p.id] = [p.variants[0]];
    }
  }

  // （2）缺漏補齊：若 selections.parts 缺這個單選 part 的鍵 → 複製「目前全域啟用」的第一個，否則仍用第一個
  for (const p of parts) {
    if (p.mode !== "single") continue;
    if (!(p.id in snapshot.parts)) {
      const enabledInThisPart = p.variants.filter(
        (vid) => snapshot.variants[vid] === true
      );
      if (enabledInThisPart.length > 0) {
        snapshot.parts[p.id] = [enabledInThisPart[0]];
      } else if (p.variants.length > 0) {
        snapshot.parts[p.id] = [p.variants[0]];
      } else {
        snapshot.parts[p.id] = [];
      }
    }
  }

  /* ------- 組裝 Project ------- */
  const project: Project = {
    canvas,
    parts,
    variants,
    layers,
    masks,
    presets,
    selections: snapshot,
    meta,
  };
  return project;
}

// 一個極簡 Demo 專案：3 圖層、1 部件(單選)、2 變體(open/close) + 1 自由變體(smile)
export function demoProject(): Project {
  const p = emptyProject("DiffLab Demo");
  const baseId = uid("layer");
  const eyeOpen = uid("layer");
  const eyeClose = uid("layer");

  p.layers = [
    {
      id: baseId,
      name: "Base",
      zIndex: 0,
      visible: true,
      opacity: 1,
      blendMode: "source-over",
      imageSrc: makeSolidDataURL("#ffffff"),
      group: "base",
    },
    {
      id: eyeOpen,
      name: "Eye Open",
      zIndex: 1,
      visible: true,
      opacity: 1,
      blendMode: "source-over",
      imageSrc: makeCircleDataURL("#2b6cb0"),
      group: "face",
    },
    {
      id: eyeClose,
      name: "Eye Close",
      zIndex: 1,
      visible: false,
      opacity: 1,
      blendMode: "source-over",
      imageSrc: makeRectDataURL("#2b6cb0"),
      group: "face",
    },
  ];

  // 兩個變體：開眼/閉眼，各自綁定一張圖層
  const vOpen: Variant = {
    id: uid("var"),
    name: "睜眼",
    type: "expression",
    boundLayers: [eyeOpen],
    attachments: [],
  };
  const vClose: Variant = {
    id: uid("var"),
    name: "閉眼",
    type: "expression",
    boundLayers: [eyeClose],
    attachments: [],
  };

  // 一個自由變體（不屬於任何 part），預設不啟用
  const vSmile: Variant = {
    id: uid("var"),
    name: "笑",
    type: "expression",
    boundLayers: [],
    attachments: [],
  };

  p.variants = [vOpen, vClose, vSmile];

  // 一個單選部件：列出可用變體 id
  const partId = uid("part");
  p.parts = [
    {
      id: partId,
      name: "眼睛",
      mode: "single",
      variants: [vOpen.id, vClose.id],
    },
  ];

  // selections：單選部件選 vOpen，自由變體 vSmile 關閉
  p.selections.parts[partId] = [vOpen.id];
  p.selections.variants[vSmile.id] = false;

  return p;
}

// 內建小圖生成（不依賴外部檔案）
function makeSolidDataURL(color: string, w = 512, h = 512) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  return c.toDataURL("image/png");
}
function makeCircleDataURL(color: string, w = 512, h = 512) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) / 6, 0, Math.PI * 2);
  ctx.fill();
  return c.toDataURL("image/png");
}
function makeRectDataURL(color: string, w = 512, h = 512) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(w * 0.4, h * 0.45, w * 0.2, h * 0.1);
  return c.toDataURL("image/png");
}
