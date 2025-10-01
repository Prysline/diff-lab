import { Project } from "../types/models";
import {
  saveToStorage,
  exportProjectJSON,
  importProjectJSON,
} from "../state/storage";
import { serializeProjectForSave } from "../state/persist";
import { flash } from "../lib/flash";
import { makeReloadableFileInput } from "../lib/fileIO";

type IoOpts = {
  onProjectReplaced: (next: Project) => void; // 匯入 / 重設 / 載入範例後，請你重新 render + draw
  createDefaultProject: () => Project; // 交由呼叫端提供（避免這裡硬依賴 state/project.ts）
};

function pick<T extends HTMLElement>(...ids: string[]): T | null {
  for (const id of ids) {
    const el = document.getElementById(id) as T | null;
    if (el) return el;
  }
  return null;
}

/** 綁定專案存取相關按鈕（儲存、匯出 JSON、匯入 JSON、重設、載入範例） */
export function initProjectIO(projectRef: { current: Project }, opts: IoOpts) {
  const $saveLocal = pick<HTMLButtonElement>("saveProjectLocal", "saveProject");
  const $exportJSON = pick<HTMLButtonElement>(
    "exportProjectJSON",
    "exportJSON"
  );
  const $importBtn = pick<HTMLButtonElement>(
    "importProjectButton",
    "importBtn"
  );
  const $importInput = pick<HTMLInputElement>(
    "importProjectJSON",
    "importJSON"
  );
  const $resetBtn = pick<HTMLButtonElement>("resetProject", "resetAll");
  const $demoBtn = pick<HTMLButtonElement>("loadDemoProject", "loadDemo");

  // 儲存到瀏覽器
  if ($saveLocal) {
    $saveLocal.onclick = () => {
      saveToStorage(projectRef.current);
      flash("已儲存到瀏覽器");
    };
  }

  // 匯出 JSON（使用 serialize 清理 blob/runtime）
  if ($exportJSON) {
    $exportJSON.onclick = () => {
      const clean = serializeProjectForSave(projectRef.current);
      exportProjectJSON(clean);
    };
  }

  // 匯入 JSON
  if ($importBtn && $importInput) {
    $importBtn.onclick = () => $importInput.click();
    makeReloadableFileInput($importInput);
    $importInput.onchange = async () => {
      const f = $importInput.files?.[0];
      if (!f) return;
      try {
        const obj = await importProjectJSON(f);
        projectRef.current = obj;
        saveToStorage(projectRef.current);
        opts.onProjectReplaced(projectRef.current);
      } catch {
        alert("JSON 解析失敗");
      } finally {
        $importInput.value = "";
      }
    };
  }

  // 重設
  if ($resetBtn) {
    $resetBtn.onclick = () => {
      if (!confirm("重設並清空 LocalStorage？")) return;
      localStorage.removeItem("difflab-project");
      projectRef.current = opts.createDefaultProject();
      opts.onProjectReplaced(projectRef.current);
    };
  }

  // 載入範例
  if ($demoBtn) {
    $demoBtn.onclick = () => {
      projectRef.current = opts.createDefaultProject();
      saveToStorage(projectRef.current);
      opts.onProjectReplaced(projectRef.current);
    };
  }
}
