import { Project } from "../types/models";
import { serializeProjectForSave } from "./persist";
import { assetsRuntime } from "./assets";

const KEY = "difflab-project";

export function saveToStorage(
  p: Project,
  deps?: {
    layerLastDataURL?: Map<string, string>;
    maskLastDataURL?: Map<string, string>;
  }
) {
  try {
    const clean = serializeProjectForSave(p, deps ?? {
      layerLastDataURL: assetsRuntime.layerLastDataURL,
      maskLastDataURL: assetsRuntime.maskLastDataURL,
    });
    localStorage.setItem(KEY, JSON.stringify(clean));
  } catch (e) {
    console.warn("[storage] save error", e);
  }
}

export function loadFromStorage(): Project | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Project) : null;
  } catch {
    return null;
  }
}

export function exportProjectJSON(p: Project) {
  const clean = serializeProjectForSave(p, {
    layerLastDataURL: assetsRuntime.layerLastDataURL,
    maskLastDataURL: assetsRuntime.maskLastDataURL,
  });
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${p.meta.name ?? "project"}-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function importProjectJSON(file: File): Promise<Project> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀取檔案失敗"));
    reader.onload = () => {
      try {
        const obj = JSON.parse(String(reader.result));
        resolve(obj as Project);
      } catch (e) {
        reject(new Error("JSON 結構錯誤"));
      }
    };
    reader.readAsText(file);
  });
}
