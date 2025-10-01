export type BlendMode =
  | "source-over" | "multiply" | "screen" | "overlay" | "darken" | "lighten"
  | "color-dodge" | "color-burn" | "hard-light" | "soft-light" | "difference"
  | "exclusion" | "hue" | "saturation" | "color" | "luminosity";

export interface CanvasConfig {
  width: number;
  height: number;
  scale: number;           // 僅影響預覽縮放，不改輸出解析度
  background: "checker" | "black" | "white";
}

export interface ProjectMeta {
  version: string;
  createdAt: string;
  name?: string;
}

export interface PartOption {
  id: string;
  name: string;
  layerIds?: string[];     // 若部件直接指向圖層（可選）
}

export interface Part {
  id: string;
  name: string;
  mode: "single" | "multi";
  options: PartOption[];
}

export interface AttachmentRef {
  layerId: string;
  kind?: string;
  enabled: boolean;
}

export interface Variant {
  id: string;
  name: string;
  type: "pose" | "expression" | "accessory" | "custom";
  enabled: boolean;
  boundLayers: string[];      // 取代 linkedLayers
  attachments: AttachmentRef[]; // 取代 attachLayers
  order?: number;
}

export interface LayerTransform {
  x?: number;
  y?: number;
  // rotation/scale/anchor 於 v1.2 再擴充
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
  maskSource?: "image" | "group";   // 遮罩來源
  maskGroups?: string[];            // 參與合成的群組名稱
  group?: string;
  transform?: LayerTransform; // 預留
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
  patch: Partial<Pick<Layer, "visible" | "opacity" | "blendMode" | "maskId" | "maskMode" | "maskInvert" | "transform">>;
}

export interface SelectionSnapshot {
  parts: Record<string, string | string[] | null>; // partId -> optionId or optionIds
  variants: Record<string, boolean>;        // variantId -> enabled
  layerVisibility?: Record<string, boolean>;
  layerOverrides?: LayerOverride[];
}

export interface Preset {
  id: string;
  name: string;
  selections: SelectionSnapshot;
  layerOverrides?: LayerOverride[];
  exportNameTemplate?: string; // 覆寫全域模板
}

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
