// 全域常數集中管理
export const BLEND_MODES = [
  "source-over",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;

export const GROUP_ALL = "__ALL__";
export const FOLDS_STORAGE_KEY = "difflab-folds";

export const VARIANT_TYPES = ["pose", "expression", "accessory", "custom"] as const;
