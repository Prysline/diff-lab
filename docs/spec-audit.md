# DiffLab v0.4 功能與結構盤點

本文件為單檔版（差分表情小工具 v0.4）的現況盤點，作為後續專案化（v0.5）的依據。

---

## 一、整體定位
- 純前端單檔 HTML，無需伺服器即可運作。
- 主要功能：角色差分立繪的管理與批次輸出。
- 資料存取：LocalStorage、自訂 JSON 匯入匯出。
- 匯出：單張 PNG 與多 Presets 批次 PNG。

---

## 二、資料模型

### Project
- `canvas`：寬高、縮放倍率、背景模式。
- `parts[]`：部件，支援單選/複選。
- `variants[]`：變體，可分類、可啟用/停用。
- `layers[]`：圖層，含 zIndex、blendMode、opacity、mask、group。
- `masks[]`：遮罩，支援 alpha / luma。
- `presets[]`：快照，記錄當下狀態與 layer 覆寫。
- `selections`：當前選取快照。
- `meta`：專案資訊（建立時間等）。

### Layer
- 基本：`id`, `name`, `zIndex`, `opacity`, `blendMode`, `visible`。
- 圖像來源：`imageSrc`。
- 遮罩：`maskId`, `maskMode ("alpha" | "luma")`。
- 群組：`group`。
- 綁定：`linkedBy[]`（反向標記）。
- 附加：`asMask`（可將圖層作為遮罩）。

### Variant
- `id`, `name`, `type`（pose/expression/accessory/custom）。
- `linkedLayers[]`。
- `attachLayers[]`（差分附屬圖層）。
- `enabled`, `order`。

### Preset
- `id`, `name`。
- `selections`：當前 Parts/Variants/Layers 狀態。
- `layerParams[]`：臨時覆寫。
- `exportNameTemplate?`：匯出檔名。

---

## 三、UI 區塊

### 左側
- 畫布區：canvas 預覽、縮放、背景切換。
- 工具列：PNG 匯出、JSON 匯入匯出、Reset、Load Demo。

### 右側
- **Parts 面板**：單選/複選部件與選項。
- **Layers 面板**：
  - 顯示圖層列表（可折疊群組）。
  - 支援 zIndex 調整、blendMode、opacity。
  - 支援批次刪除、群組遮罩。
- **Variants 面板**：
  - 切換啟用/停用。
  - 設定附屬差分 attachLayers。
- **Masks 面板**：
  - 上傳圖片、設定模式（alpha/luma）。
  - 刪除遮罩。
- **Presets 面板**：
  - 建立、套用、重新命名、刪除。
  - 勾選多個 Presets → 批次匯出 PNG。

### Drawer 抽屜
- **Layer Bind**：檢視圖層被哪些變體或部件綁定。
- **Variant Attach**：管理附屬差分，分類 kind 與啟用狀態。

---

## 四、現有匯出與命名
- 單張 PNG 匯出：以當前畫布狀態。
- 批次匯出：逐一套用勾選的 Presets，輸出多張。
- 檔名：目前僅支援簡單命名，尚未有模板化（如 `{project}-{preset}-{index}`）。

---

## 五、強項
- 功能完整：部件 → 變體 → 圖層 → 遮罩 → 預設 → 匯出，全流程都有。
- 完全離線：不依賴伺服器，純前端執行。
- UI 已相對模組化：左右分欄 + Drawer。

---

## 六、限制 / 技術債
- 單檔架構：HTML/CSS/JS 混雜，不利維護與擴充。
- 無型別保護：資料模型僅靠物件推導，容易錯誤。
- 匯出命名過於簡單，不支援插值模板。
- 無多語言支援，文字寫死在 DOM 中。
- 綁定流程偏繁瑣：需手動逐層操作。
- 缺乏 Undo/Redo 與快捷鍵。
- 主題/擴充未預留。

---

## 七、盤點結論
此版本（v0.4）功能完整但架構不利擴充，建議在 v0.5 進行模組化拆分，並同時預留：
1. i18n（至少繁中/英文）。
2. 檔名規則匯入器。
3. 綁定流程 Wizard / 匯入。
4. LayerTransform（x/y → rotation/scale）。
5. 主題與擴充掛點。
