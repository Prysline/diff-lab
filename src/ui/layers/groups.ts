import { GROUP_ALL } from "../../constants";
import { Project } from "../../types/models";

/** 取得所有群組（空白視為「未分組」） */
export function getAllGroups(project: Project): string[] {
  return Array.from(
    new Set(project.layers.map((L) => (L.group && L.group.trim()) || "未分組"))
  ).sort();
}

/** 右上群組篩選下拉（全部/群組列表） */
export function refreshGroupFilterOptions(
  project: Project,
  selectEl: HTMLSelectElement
) {
  const cur = selectEl.value || GROUP_ALL;
  const groups = getAllGroups(project);
  selectEl.innerHTML =
    `<option value="${GROUP_ALL}">全部</option>` +
    groups.map((g) => `<option value="${g}">${g}</option>`).join("");
  // 若原本選項仍存在則維持，否則回到全部
  const exists = Array.from(selectEl.options).some((o) => o.value === cur);
  selectEl.value = exists ? cur : GROUP_ALL;
}

/** datalist：提供 chips 的自動完成 */
export function refreshGroupDatalist(
  project: Project,
  dl: HTMLDataListElement
) {
  const groups = getAllGroups(project);
  dl.innerHTML = groups.map((g) => `<option value="${g}">`).join("");
}

/** 用於群組 chip 的小燈號：該群組下是否有任何可見圖層 */
export function isGroupActive(project: Project, groupName: string): boolean {
  const g = (groupName || "").trim() || "未分組";
  return project.layers.some(L => (L.group?.trim() || "未分組") === g && L.visible !== false);
}