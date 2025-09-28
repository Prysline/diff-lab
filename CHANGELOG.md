# Changelog

本專案的所有重要變更會記錄於此檔案。
格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)，版本控制依據 [Semantic Versioning](https://semver.org/spec/v2.0.0.html)。

---

## [0.5.0] - 未發佈

### Added
- 專案化：從單檔 HTML 升級為 **Vite + TypeScript** 專案結構。
- 建立模組化目錄：`lib/`, `state/`, `draw/`, `ui/`。
- 基礎 CI/CD：新增建置、測試流程，支援自動部署到 GitHub Pages 與 itch.io。
- 匯出檔名模板：支援 `{project}`, `{preset}`, `{index}`, `{timestamp}`。
- 文件：新增 `README.md`, `docs/spec-audit.md`, `docs/spec-mod-plan.md`。

### Changed
- **資料模型命名調整**：
  - `linkedLayers` → `boundLayers`
  - `attachLayers` → `attachments: AttachmentRef[]`
  - `layerParams` → `layerOverrides`
- **UI 模組結構調整**：
  - Drawer 拆分為 `ui/drawer/bindings.ts` 與 `ui/drawer/attachments.ts`。
  - `types/models.d.ts` 改為 `types/models.ts`。
- `state/selection.ts` 拆分為 `state/selection.ts`（狀態）與 `state/visibility.ts`（最終可見層計算）。

### Removed
- 移除 `linkedBy` 欄位：改為衍生資料，僅在 UI 顯示時動態計算。
- 移除 `asMask` 欄位：改用「是否被引用」來判斷。

---

## [0.4.0] - 單檔版
### Added
- 基礎功能：Parts / Variants / Layers / Masks / Presets 全流程。
- 支援 LocalStorage、自訂 JSON 匯入匯出。
- Canvas 預覽、背景切換、畫布縮放。
- 單張與批次 PNG 匯出。
- Drawer：圖層綁定檢視、附屬差分管理。

---
