export type BlendMode =
  | "source-over"
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "color-burn"
  | "hard-light"
  | "soft-light"
  | "difference"
  | "exclusion"
  | "hue"
  | "saturation"
  | "color"
  | "luminosity";


export interface Project {
  canvas: CanvasConfig;
  parts: Part[];
  variants: Variant[];
  layers: Layer[];
  masks: Mask[];
  presets: Preset[];
  selections: SelectionSnapshot;
  meta: ProjectMeta;
}

export interface CanvasConfig {
  width: number;
  height: number;
  scale: number; // 僅影響預覽縮放，不改輸出解析度
  background: "checker" | "black" | "white";
  mirrorX?: boolean; // 左右鏡射
}

export interface ProjectMeta {
  version: string;
  createdAt: string;
  name?: string;
}
export interface PanelElements {
  panelEl: HTMLElement;
  toolsRowEl: HTMLElement;
  listEl: HTMLElement;
}

export interface PanelPartElements extends PanelElements {
  partEditorEl: HTMLElement;
}

export interface Layer {
  id: string;
  name: string;
  zIndex: number;
  visible: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  imageSrc?: string; // DataURL / blob URL
  // 單一遮罩（圖片）
  maskId?: string | null;
  maskMode?: "alpha" | "luma";
  maskInvert?: boolean;
  // 群組遮罩
  maskSource?: "image" | "group"; // 遮罩來源
  maskGroups?: string[]; // 參與合成的群組名稱
  group?: string;
  transform?: LayerTransform; // 預留
}
export interface LayerTransform {
  x?: number;
  y?: number;
  // rotation/scale/anchor 於 v1.2 再擴充
}

export interface Part {
  id: string;
  name: string;
  mode: "single" | "multi";
  variants: string[];
}

export interface Variant {
  id: string;
  name: string;
  type: "pose" | "expression" | "accessory" | "custom";
  boundLayers: string[]; // 取代 linkedLayers
  attachments: AttachmentRef[]; // 取代 attachLayers
  order?: number;
}

export interface AttachmentRef {
  layerId: string;
  kind?: string;
  enabled: boolean;
}

export interface Mask {
  id: string;
  name: string;
  imageSrc: string;
  maskMode: "alpha" | "luma";
  maskInvert?: boolean;
}

export interface LayerOverride {
  id: string;
  patch: Partial<
    Pick<
      Layer,
      | "visible"
      | "opacity"
      | "blendMode"
      | "maskId"
      | "maskMode"
      | "maskInvert"
      | "transform"
    >
  >;
}

export interface SelectionSnapshot {
  parts: Record<string /* partId */, string[] /* variantIds */>; // 單選長度 0 或 1；複選 0..n
  variants: Record<string /* variantId */, boolean>; // 變體的勾選快照（全域/無部件）
  attachments: Record<
    string /* variantId */,
    Record<string /* layerId */, boolean /* enabled */>
  >;
  layerVisibility?: Record<string, boolean>;
  layerOverrides?: LayerOverride[];
  // 附屬差分的 per-layer 覆寫（若缺就用 Variant.attachments[].enabled）
}

export interface Preset {
  id: string;
  name: string;
  selections: SelectionSnapshot;
  layerOverrides?: LayerOverride[];
  /** Preset 套用時要恢復的 layer -> variant 綁定快照。 */
  layerBindings?: Record<string, string[]>;
  exportNameTemplate?: string; // 覆寫全域模板
  mirrorX?: boolean; // canvas 左右鏡射狀態
}
