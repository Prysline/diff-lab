# DiffLab v0.5 專案化模組設計規格
作者：Boochu　授權：MIT　狀態：v0.5 草案（落地導向）

> 目標：在**不改動既有 HTML 結構與 CSS 風格**的前提下，將 v0.4 單檔工具專案化為 **Vite + TypeScript（嚴格模式，純原生 DOM）**，並在 v0.5 完成「功能等價 + 可維護的模組邊界 + 基礎 CI/CD」。本規格聚焦必要與足夠，不做過度設計；對於 v1.0（i18n）與 v1.1+（主題/擴充/相對移動）只保留掛點。

---

## 0. 範圍與原則
- 技術：TypeScript 5、ESNext modules、DOM lib、Vite 5。`strict: true`；不開 `jsx`。
- 相容：**完全沿用 v0.4 的 HTML ID 與主要 class**（允許在不破畫面的前提下新增語意 class，如 `.chip-variant`）。
- 結構：state（資料） / draw（渲染） / ui（操作） / lib（工具） / types（型別）。
- 行為：畫布尺寸/縮放/背景、Parts、Variants、Layers、Presets、Masks、單張/批次匯出；Drawer 先提供可用 UI 殼，逐步綁定。
- 非目標（v0.5 不做）：圖層旋轉/縮放、外掛機制、主題切換、Steam Workshop、匯入器（檔名規則/CSV/資料夾掃描）。

---

## 1. 目錄與責任邊界
```
diff-lab/
├─ index.html                  # 沿用 v0.4 的 HTML 結構與 id/class
├─ src/
│  ├─ main.ts                  # 啟動、bus 綁定、首次渲染
│  ├─ styles/app.css           # 由 index.html 中 <style> 抽出；保留原配色與排版
│  ├─ types/models.ts          # 型別定義（Project/Layer/...）
│  ├─ lib/
│  │   ├─ bus.ts               # 事件匯流排（emit/on）
│  │   ├─ id.ts                # 唯一 ID
│  │   ├─ validate.ts          # 資料驗證（基礎）
│  │   └─ imageCache.ts        # 影像快取
│  ├─ state/
│  │   ├─ project.ts           # 專案 CRUD、migrate()、Demo
│  │   ├─ storage.ts           # LocalStorage 與 JSON 匯入/匯出
│  │   └─ visibility.ts        # 最終可見層計算
│  ├─ draw/
│  │   ├─ canvas.ts            # 畫布尺寸/縮放/背景
│  │   ├─ compositor.ts        # 單層繪製/遮罩/混合/不透明度
│  │   └─ exporter.ts          # 單張/批次 PNG 匯出 + 檔名模板
│  └─ ui/
│      ├─ toolbar.ts           # 左側工具列（尺寸/縮放/背景/匯出/JSON）
│      ├─ parts.ts             # Parts 面板
│      ├─ variants.ts          # Variants 面板
│      ├─ layers.ts            # Layers 面板
│      ├─ presets.ts           # Presets 面板
│      ├─ masks.ts             # Masks 面板
│      └─ drawer/
│          ├─ bindings.ts      # Drawer：綁定檢視（變體 ↔ 圖層）
│          └─ attachments.ts   # Drawer：附屬差分（AttachmentRef[]）
└─ docs/
   ├─ spec-audit.md            # 現況盤點
   └─ spec-mod-plan.md         # 本文件
```

**邊界規則**
- `ui/*` 只觸發 bus 事件，不直接改畫布或操作資料，資料變更由 `state/*` 完成。
- `draw/*` 只關注渲染與匯出，不讀 UI 狀態（只讀 Project 與 selections）。
- `visibility.ts` 是衍生計算，不將結果寫回模型（避免資料污染）。

---

## 2. 技術決策
- TS 編譯目標：`target: "ESNext"`, `module: "ESNext"`, `lib: ["DOM", "ESNext"]`。
- 嚴格度：`strict: true`；`noImplicitAny: true`；`skipLibCheck: true`。
- Vite：`base: "./"` 以支援 GitHub Pages；開發使用原生 ESM。
- CSS：沿用現有 CSS；可新增語意 class，不移除原 class 以免破版。
- 相容策略：保留既有元素 id：`#canvas`、`#sizePreset`、`#zoom` 等；若需更語意 id，採「雙 ID 維護」過渡（先綁舊 id；新 id 於 1.0 清理）。

---

## 3. DOM 掛點對映（不改 HTML）
| 區域 | 元素/ID | 責任 | 事件 |
|---|---|---|---|
| 工具列 | `#sizePreset` `#w` `#h` `#applySize` | 畫布尺寸 | `CANVAS_CONFIG_UPDATED` |
| 工具列 | `#zoom` `#zoomLabel` | 縮放 | `CANVAS_CONFIG_UPDATED` |
| 工具列 | `#toggleBG` | 背景切換 | `BACKGROUND_CHANGED` |
| 工具列 | `#exportPNG` | 匯出單張 | 呼叫 exporter |
| 工具列 | `#loadDemo` `#saveProject` `#exportJSON` `#importJSON` `#importBtn` `#resetAll` | 專案存取 | `PROJECT_LOADED/PROJECT_SAVED` |
| 預覽 | `#canvas` | 繪製 | — |
| Parts | `#parts` `#partEditor` | 單選/複選 | `PART_SELECTION_CHANGED` |
| Variants | `.variants`（容器） | 啟用/排序/分類 | `VARIANT_TOGGLED/REORDERED/UPDATED` |
| Layers | `#layers` + 工具列 id（`#addLayer`…） | 可見/透明/混合/zIndex/群組/批次 | `LAYER_*` 系列 |
| Presets | `#presets` + 工具列 id | 建立/套用/刪除/勾選批次 | `PRESET_*` 系列 |
| Masks | `#masksList` + `#addMaskBtn` | 新增/刪除/模式切換 | `MASK_*` 系列 |
| Drawer | `#drawer` 群組 | 綁定/附屬差分 | `VARIANT_UPDATED` |

> 如須採用更語意化 id（`#exportSingle` 等），在 v0.5 維持舊 id 綁定，於 v1.0 進行一致性重命名。

---

## 4. 資料模型（摘要）
- `Project.canvas`：`{ width,height,scale,background }`。
- `Part{ mode:'single'|'multi', options: PartOption[] }`，`PartOption{ id,name,layerIds? }`。
- `Variant{ type, enabled, boundLayers: string[], attachments: AttachmentRef[] }`。
- `Layer{ id,name,zIndex,visible,opacity,blendMode,imageSrc?,maskId?,maskMode?,maskInvert?,group?,transform? }`（`transform` 僅 `{x,y}` 預留）。
- `Mask{ id,name,imageSrc,maskMode,maskInvert? }`。
- `Preset{ id,name,selections,layerOverrides?,exportNameTemplate? }`。
- `SelectionSnapshot{ parts,variants,layerVisibility?,layerOverrides? }`。

> 型別全量定義與鍵名在 `types/models.ts`；命名沿用 v0.5 約定（`boundLayers/attachments/layerOverrides` 等）。

---

## 5. 可見層計算（state/visibility）
**優先序（高→低）**
1) `selections.layerVisibility` 明確隱藏/顯示（隱藏最高）
2) 變體：啟用的 `boundLayers` 與 `attachments.enabled=true` → 顯示
3) 部件：單選選項或複選勾選 → 顯示
4) 圖層本身 `visible=true` 且未被前述明確處置 → 顯示
最後套用隱藏集合，並以 `zIndex` 升冪輸出。

**遮罩與混合順序**
- 單層：載圖 → 套遮罩（alpha/luma + invert）→ `opacity` → `blendMode` → 畫上。
- 群組遮罩（如有）：先在離屏合成群組，再把遮罩套於群組結果。

---

## 6. 事件字典與 Payload 形狀
- `PROJECT_LOADED { project }`、`PROJECT_SAVED { project }`
- `CANVAS_CONFIG_UPDATED { patch:{ width?,height?,scale? } }`
- `BACKGROUND_CHANGED { mode:'checker'|'black'|'white' }`
- `PART_SELECTION_CHANGED { partId, selected }`（`string | string[]`）
- `VARIANT_TOGGLED { id, enabled }`、`VARIANT_REORDERED { ids:string[] }`、`VARIANT_UPDATED { id, patch }`
- `LAYER_UPDATED { id, patch }`、`LAYER_REORDERED { ids:string[] }`、`LAYER_DELETED { ids:string[] }`
- `MASK_CREATED { data }`／`MASK_UPDATED { id, patch }`／`MASK_DELETED { id }`
- `PRESET_CREATED { data }`／`PRESET_APPLIED { id }`／`PRESET_DELETED { id }`

**一致性規範**
- `patch` 僅包含變動欄位；不寫入衍生欄位（如 `linkedBy`）。
- 批次操作一律使用 `ids`。

---

## 7. UI 互動規格（逐面板）

### 7.1 Toolbar（左）
- 尺寸：`#sizePreset` 選 `custom` 才顯示 `#w/#h/#applySize`；套用後觸發 `CANVAS_CONFIG_UPDATED`。
- 縮放：`#zoom` 範圍 25–400（%），顯示於 `#zoomLabel`，觸發 `CANVAS_CONFIG_UPDATED`（僅預覽）。
- 背景：`#toggleBG` 在棋盤/黑間切換；不影響輸出透明度。
- 匯出：`#exportPNG` 呼叫 exporter（模板 `{project}-{timestamp}`）。
- 專案：匯入/匯出/儲存/載入 demo/重設的按鈕與 input 維持現有 id。

### 7.2 Parts
- 單選：radio；複選：checkbox。每次操作觸發 `PART_SELECTION_CHANGED`。

### 7.3 Variants
- 每個變體對應一顆開關；改變時觸發 `VARIANT_TOGGLED`；排序與分類於 v0.6+。

### 7.4 Layers
- 眼睛按鈕切換 `visible`；透明度 range（0–1 step 0.05）；混合模式 select。
- `#reorderZ` 依 `zIndex` 重排輸出順序；群組與批次操作按現有 UI。

### 7.5 Presets
- 建立：將當前 `selections` 快照存為 Preset。
- 套用：用目標 Preset 的快照覆蓋 `project.selections`。
- 批次匯出：勾選清單後呼叫 exporter，以全域模板或各 Preset 模板命名。

### 7.6 Masks
- 新增遮罩（上傳圖片）、切換模式（alpha/luma）、刪除；若被引用，刪除時二次確認與提示。

### 7.7 Drawer
- 綁定：往 `variant.boundLayers` 加入/移除 layerId。
- 附屬：維護 `variant.attachments: AttachmentRef[]` 的 `enabled/kind`。
- 搜尋/篩選：僅 UI 狀態；不寫入模型。

---

## 8. 匯出與檔名模板
- 單張：`exportCurrent(project, canvas, "{project}-{timestamp}")`。
- 批次：遍歷所選 Presets；每個 Preset 優先使用其 `exportNameTemplate`，否則用全域模板。
- 支援占位符：`{project} {preset} {index} {timestamp}`；`index` 由 1 起。

---

## 9. i18n/主題/擴充（僅掛點）
- i18n：`src/i18n/locales/{zh-TW,en-US}.json`；以 `t("key")` 取代硬字串（v1.0）。
- 主題：CSS 變數已就緒；未提供切換 UI（v1.1）。
- 擴充：保留 `onProjectLoaded/onExport` 等生命週期點（文件化，不實作）（v1.1）。

---

## 10. 命名指南（UI 舊→新，允許過渡）
> 保持舊 id 與 class 相容；新增語意名供未來 1.0 全面替換。

- ID 建議新名：`exportPNG→exportSingle`、`toggleBG→toggleBackground` 等（完整表見附錄 A）。
- class 建議加語意：`chip → chip chip-variant` / `chip chip-group`。

---

## 11. Glossary（核心術語）
- **boundLayers**：變體直接綁定層（取代 `linkedLayers`）。
- **attachments**：變體附屬差分（`AttachmentRef[]`，含 `layerId/kind/enabled`）。
- **layerOverrides**：圖層屬性覆寫（取代 `layerParams`）。
- **layerVisibility**：圖層可見性覆寫（最高優先）。
- **maskMode**：`alpha` / `luma`。
- **transform**：目前僅 `{x,y}` 預留。

---

## 12. 欄位對照表（v0.4 → v0.5）
> 對齊你既有術語，避免混用。

### Project 與全域
| 項目 | v0.4 現況 | v0.5 命名 | 備註 |
| --- | --- | --- | --- |
| 畫布設定 | `canvas.width/height/scale`, `background` | 相同 | 統一定義在 `project.canvas` |
| 部件集合 | `parts` | 相同 | 內含單選/複選與選項 |
| 變體集合 | `variants` | 相同 | 內含 `boundLayers` 與 `attachments` |
| 圖層集合 | `layers` | 相同 | 參見 Layer 表 |
| 遮罩集合 | `masks` | 相同 | 參見 Mask 表 |
| 預設集合 | `presets` | 相同 | 參見 Preset 表 |
| 當前選取 | `selections` | 相同 | 內含部件/變體/圖層覆寫 |
| 中介資訊 | `meta` | 相同 | 版本與時間戳 |
| 版本升級 | 無明確 | `meta.version` + `migrate()` | 專案載入時自動補欄位 |

### Part（部件）
| 項目 | v0.4 | v0.5 | 備註 |
| --- | --- | --- | --- |
| 單選/複選 | `mode: 'single' \| 'multi'` | 相同 | 維持 |
| 選項 | `options[]` | 相同 | 選項內可指向圖層或變體關係 |

### Variant（變體）
| 項目 | v0.4 | v0.5 | 備註 |
| --- | --- | --- | --- |
| 類型 | `type` | 相同 | `pose/expression/accessory/custom` |
| 直接綁定層 | `linkedLayers[]` | `boundLayers[]` | 更名，語意清楚 |
| 附屬差分 | `attachLayers[]` | `attachments: AttachmentRef[]` | 使用 `AttachmentRef`（`layerId/kind/enabled`） |
| 啟用 | `enabled` | 相同 | 維持 |
| 顯示順序 | `order` | 相同 | 維持 |

### Layer（圖層）
| 項目 | v0.4 | v0.5 | 備註 |
| --- | --- | --- | --- |
| 識別與名稱 | `id`, `name` | 相同 | 維持 |
| 繪製序 | `zIndex` | 相同 | 整體排序以此為準 |
| 透明度 | `opacity` | 相同 | 0–1 |
| 混合模式 | `blendMode` | 相同 | 與 compositor 對齊 |
| 顯示 | `visible` | 相同 | 受 selections/variants 覆寫 |
| 圖源 | `imageSrc` | 相同 | Blob URL 或 DataURL |
| 遮罩引用 | `maskId`, `maskMode` | 相同 | `maskMode: 'alpha' \| 'luma'` |
| 群組 | `group` | 相同 | 摺疊/批次操作用 |
| 反向標記 | `linkedBy` | 移除 | 改為衍生計算 |
| 遮罩旗標 | `asMask` | 移除 | 以「是否被引用」判斷 |
| 變形 | 無 | `transform?: { x?: number; y?: number }` | 先預留，不在 v0.5 UI |

### Mask（遮罩）
| 項目 | v0.4 | v0.5 | 備註 |
| --- | --- | --- | --- |
| 識別/名稱 | `id`, `name` | 相同 | 維持 |
| 圖源 | `imageSrc` | 相同 | — |
| 模式 | `mode: alpha \| luma` | `maskMode: alpha \| luma` | 保持一致性 |
| 反轉 | 若有 | `maskInvert?: boolean`（可選） | 如需反轉，獨立欄位處理 |

### Preset（預設）
| 項目 | v0.4 | v0.5 | 備註 |
| --- | --- | --- | --- |
| 識別/名稱 | `id`, `name` | 相同 | — |
| 選取快照 | `selections` | 相同 | — |
| 圖層覆寫 | `layerParams` | `layerOverrides` | 更名 |
| 檔名模板 | 可能無 | `exportNameTemplate?` | 允許覆寫預設模板 |

### SelectionSnapshot（選取快照）
| 區塊 | v0.4 | v0.5 | 備註 |
| --- | --- | --- | --- |
| 部件選擇 | `parts` | 相同 | 單選/複選狀態 |
| 變體選擇 | `variants` | 相同 | 含 `enabled` |
| 圖層覆寫 | `layerVisibility`/`layerParams` | `layerVisibility`/`layerOverrides` | 命名統一 |
| 畫布覆寫 | 有時混入 | 建議獨立成匯出選項 | 避免快照污染畫布設定 |

---

## 13. 驗收案例（20 條）
**A. 基本顯示**
A1 單選部件；A2 複選部件；A3 覆寫隱藏優先。
**B. 變體**
B4 boundLayers 顯示；B5 attachments 顯示/關閉；B6 與部件同時顯示不互斥；B7 關閉變體回復。
**C. 遮罩/混合**
C8 alpha 遮罩；C9 luma+反轉；C10 群組遮罩（如啟用）；C11 混合與透明度。
**D. 優先序**
D12 覆寫高於一切；D13 Layer visible=true 自行顯示；D14 visible=false 但被部件選中仍顯示。
**E. 匯出**
E15 單張；E16 多 Presets 批次與命名；E17 Preset 覆寫模板。
**F. 邊界**
F18 遮罩遺失警告；F19 圖像載入錯誤不崩潰；F20 循環參照防呆。

> 詳述步驟與預期輸出可直接取自 `docs/spec-audit.md` 的對應條目或本檔附錄（如需我可展開逐步腳本）。

---

## 14. 測試與品質
- 單元測試：`visibility` 決策、`exporter` 命名；`compositor` 可以素近似比對（允許 1–2px 偏差）。
- 端到端：以 Playwright 模擬 UI 操作（開關變體、切換部件、匯出）。
- Lint/格式：可選 Prettier；若啟用，請在 README 註明 `npm run format`。

---

## 15. CI/CD（建議）
- CI：`npm ci` → type-check → lint → test → build。
- Deploy（GH Pages）：`vite.config.ts` 設 `base:'./'`，將 `dist` 推至 `gh-pages`。
- itch.io：Butler 推送 `dist` 至 `{user}/{game}:{channel}`；Secrets 檢查清單：`BUTLER_API_KEY / ITCH_USER / ITCH_GAME / ITCH_CHANNEL`。

---

## 16. 里程碑
- v0.5：專案化、功能等價、事件匯流排、批次匯出、文件完成。
- v1.0：i18n（繁中/英文）、檔名規則匯入器、綁定 Wizard/CSV。
- v1.1：主題/擴充框架、圖層相對移動（x/y 覆寫，記錄於變體）。
- v1.2：旋轉/縮放/錨點、對齊/吸附、工作坊草案。

---

### 附錄 A：UI 命名建議表（舊→新）
（保持舊 id；新增新 id 供未來過渡。若你決定立即改名，可用此表批次替換。）
- `sizePreset → canvasSizePreset`；`customSize → canvasCustomSize`；`w/h → canvasWidth/canvasHeight`；`applySize → applyCanvasSize`
- `zoom/zoomLabel → previewZoom/previewZoomLabel`；`toggleBG → toggleBackground`；`exportPNG → exportSingle`
- `loadDemo → loadDemoProject`；`saveProject → saveProjectLocalLocal`；`exportJSON → exportProjectJSON`；`importJSON → importProjectInput`；`importBtn → importProjectButton`；`resetAll → resetProject`
- `canvas → canvasPreview`；`previewWrap → previewViewport`
- `parts → panelParts`；`partEditor → panelPartEditor`；`layers → panelLayers`；`presets → panelPresets`；`masksList → panelMasks`
- `refreshUI → refreshLayersUI`；`addLayer → addLayerButton`；`newLayerZ → newLayerZIndex`；`reorderZ → reorderLayersByZIndex`
- `toggleBulk → toggleLayersBulkMode`；`bulkBtns → layersBulkToolbar`；`deletePicked → deleteSelectedLayers`；`pickAll/pickNone → selectAllLayers/selectNoLayers`
- `groupFilter → layerGroupFilter`；`onlyVisible → filterVisibleLayersOnly`；`toggleAllGroups → toggleLayerGroupsCollapse`
- Drawer：`drawerOv → drawerOverlay`；`drawer → drawerRoot`；`drawerSub → drawerSubtitle`；`drawerSearch → drawerSearchInput`；`drawerClose → drawerCloseButton`；`drawerTools → drawerToolbar`；`drawerBody → drawerBody`；`allGroupsList → layerGroupsDatalist`

---

### 附錄 B：非目標與回退
- 若 v0.4 功能存在但與新模型衝突，優先確保舊行為等價；必要時於 `migrate()` 寫入向後相容補丁並於 CHANGELOG 註記「行為差異」。
- 任何未完成的 Drawer 子功能以灰階/禁用狀態呈現，避免誤導。

---

（本規格為實作的唯一依據；若程式碼與本檔不一致，以本檔為準，並於合併前修正。）
