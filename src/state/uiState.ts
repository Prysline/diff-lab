import { FOLDS_STORAGE_KEY } from "../constants";

// === 圖層群組折疊狀態 ===
let GROUP_FOLDS: Record<string, boolean> = {};

export function loadFolds() {
  try {
    GROUP_FOLDS = JSON.parse(localStorage.getItem(FOLDS_STORAGE_KEY) || "{}");
  } catch {
    GROUP_FOLDS = {};
  }
}

export function saveFolds() {
  localStorage.setItem(FOLDS_STORAGE_KEY, JSON.stringify(GROUP_FOLDS));
}

export function isGroupFolded(group: string): boolean {
  return !!GROUP_FOLDS[group];
}

export function toggleGroupFold(group: string) {
  GROUP_FOLDS[group] = !GROUP_FOLDS[group];
  saveFolds();
}

export function setAllGroupFolds(groups: string[], folded: boolean) {
  groups.forEach((g) => (GROUP_FOLDS[g] = folded));
  saveFolds();
}

// === 批次模式與勾選集合 ===
let BULK_MODE = false;
export const pickedLayerIds = new Set<string>();
export function getBulkMode() {
  return BULK_MODE;
}
export function setBulkMode(on: boolean) {
  BULK_MODE = !!on;
}
