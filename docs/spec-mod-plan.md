# DiffLab v0.5 專案化模組設計

本文件定義「單檔版 v0.4 → 專案化 v0.5」的模組化規格，並列出未來 v1.0/v1.1 需要的擴充掛點。
（已依照 2025/09 討論審視結果更新命名與結構）

---

## 一、專案目標
- 保持 v0.4 的所有功能等價運作（功能/演算法/輸出結果完全一致）。
- 將 HTML/CSS/JS 混雜結構拆分為清晰的模組層次。
- 引入 TypeScript 型別與模組化，確保可維護性。
- 建立 CI/CD → 自動部署到 GitHub Pages 與 itch.io。
- 在 v0.5 就預留 i18n、檔名規則匯入器、圖層變形、主題與擴充的掛點。

---

## 二、目錄結構（Vite + TypeScript）
```

diff-lab/
├─ index.html
├─ public/                  # 靜態資產、範例專案
├─ src/
│  ├─ main.ts                # 啟動與初始化
│  ├─ styles/app.css         # 全域樣式 + CSS 變數
│  ├─ types/models.ts        # Project/Layer/Part/Variant/Mask/Preset 介面
│  ├─ lib/                   # 共用工具（純函式）
│  │   ├─ bus.ts             # 事件匯流排
│  │   ├─ id.ts              # uid 工具
│  │   ├─ validate.ts        # 型別驗證
│  │   └─ imageCache.ts      # 圖片快取
│  ├─ state/                 # 應用狀態
│  │   ├─ project.ts         # CRUD、migrate
│  │   ├─ storage.ts         # LocalStorage/JSON
│  │   └─ visibility.ts      # 計算最終可見層
│  ├─ draw/                  # 渲染與輸出
│  │   ├─ canvas.ts          # 畫布生命週期
│  │   ├─ compositor.ts      # blend/opacity/mask
│  │   └─ exporter.ts        # 單張/批次 PNG 匯出
│  ├─ ui/                    # DOM UI 元件
│  │   ├─ parts.ts
│  │   ├─ variants.ts
│  │   ├─ layers.ts
│  │   ├─ masks.ts
│  │   ├─ presets.ts
│  │   ├─ toolbar.ts
│  │   ├─ drawer/
│  │   │   ├─ bindings.ts    # Layer 綁定檢視
│  │   │   └─ attachments.ts # Variant 附屬差分
│  │   └─ toast.ts
│  ├─ importers/             # (預留) 檔名規則匯入
│  ├─ i18n/                  # (預留) 語言包
│  ├─ themes/                # (預留) 主題
│  └─ extensions/            # (預留) 擴充
├─ docs/
│  ├─ spec-audit.md
│  └─ spec-mod-plan.md
└─ .github/workflows/        # CI / Deploy

````

---

## 三、資料模型與型別（摘要）

### Project
```ts
interface Project {
  canvas: { width: number; height: number; scale: number; background: string; };
  parts: Part[];
  variants: Variant[];
  layers: Layer[];
  masks: Mask[];
  presets: Preset[];
  selections: SelectionSnapshot;
  meta: { version: string; createdAt: string; };
}
````

### Layer

* 基本屬性：`id`, `name`, `zIndex`, `opacity`, `blendMode`, `visible`
* 擴充屬性：`maskId`, `maskMode`, `group`
* **未來掛點**：`transform?: { x?: number; y?: number }`（預留，不在 v0.5 UI）

### Variant

* `id`, `name`, `type`（pose/expression/...）
* `boundLayers[]`（取代 linkedLayers）
* `attachments: AttachmentRef[]`（取代 attachLayers）
* `enabled`, `order`

### Preset

* `id`, `name`, `selections`, `layerOverrides?`, `exportNameTemplate?`

### 移除欄位

* `linkedBy`：改為衍生資料（UI 顯示時動態計算）
* `asMask`：用「是否被引用」判斷，不存布林值

---

## 四、事件匯流排（bus）

### 命名規範

* 一律「名詞 + 動詞過去式」
* CRUD 固定四種：`CREATED / UPDATED / DELETED / APPLIED`

### 常見事件

* `PROJECT_LOADED / PROJECT_SAVED`
* `PART_SELECTION_CHANGED`
* `VARIANT_TOGGLED`
* `LAYER_UPDATED / LAYER_REORDERED`
* `MASK_CREATED / MASK_UPDATED / MASK_DELETED`
* `PRESET_CREATED / PRESET_APPLIED / PRESET_DELETED`
* `CANVAS_CONFIG_UPDATED`
* `BACKGROUND_CHANGED`

---

## 五、模組職責

### lib/

* **bus.ts**：事件訂閱/取消/廣播
* **id.ts**：產生唯一 ID
* **validate.ts**：輸入驗證
* **imageCache.ts**：快取與預載圖片

### state/

* **project.ts**：專案核心 CRUD、`migrate()` 負責版本升級
* **storage.ts**：LocalStorage 與 JSON 匯入匯出
* **visibility.ts**：輸入 selections + 綁定 → 輸出最終可見層

### draw/

* **canvas.ts**：畫布大小、背景、縮放
* **compositor.ts**：圖層繪製，套用 opacity/blend/mask
* **exporter.ts**：單張/批次 PNG 匯出，支援模板（`{project}`, `{preset}`, `{index}`, `{timestamp}`）

### ui/

* **parts.ts**：部件單選/複選
* **variants.ts**：變體與附屬差分
* **layers.ts**：圖層管理、群組、屬性
* **masks.ts**：遮罩管理
* **presets.ts**：快照建立與批次匯出
* **toolbar.ts**：畫布設定、匯出按鈕
* **drawer/bindings.ts**：Layer 綁定檢視
* **drawer/attachments.ts**：Variant 附屬差分
* **toast.ts**：輕量提示

---

## 六、未來擴充掛點

### i18n（1.0 必備）

* `i18n/locales/zh-TW.json`、`en-US.json`
* 所有 UI/提示改為字串 key

### 檔名規則匯入器（1.0 目標）

* `importers/rule-engine.ts`：分隔符 + 映射
* Dry-run 預覽 → 一鍵建立 Layers/Parts/Variants

### 簡化綁定流程（1.0 或 1.1）

* Wizard 三步驟完成綁定
* 或 CSV/JSON 匯入

### Layer Transform（1.1/1.2）

* `LayerTransform`：x/y → rotation/scale
* compositor 擴充 transform pipeline

### 主題（1.1 起）

* `themes/<id>/variables.css` + `theme.json`
* 設定頁切換

### 擴充（1.1 起）

* `extensions/<id>/manifest.json`
* 提供 UI/匯入/匯出 hooks

---

## 七、驗收清單

1. 所有 v0.4 功能完整遷移
2. LocalStorage 與 JSON 正常運作
3. 匯出檔名支援模板 `{project}`, `{preset}`, `{index}`, `{timestamp}`
4. i18n 可切換繁中/英文
5. 檔名規則匯入器能解析並預覽
6. 綁定 Wizard/CSV 匯入可用
7. 渲染管線可應用 transform
8. 主題可切換 Light/Dark
9. 擴充框架可載入官方範例插件

---

## 八、版本規劃（摘要）

* v0.5：專案化、模組化、CI/CD
* v1.0：i18n、中/英，檔名規則匯入，綁定流程優化
* v1.1：主題與擴充、或圖層 x/y 變體覆寫
* v1.2：旋轉/縮放/錨點、工作坊打包草案
* v1.3+：CLI/Node 工具、雲端儲存、更多語言

---

## 九、Glossary（術語表）

### 資料模型欄位

* **boundLayers**：變體直接綁定的圖層清單（舊稱 linkedLayers）
* **attachments**：變體的附屬差分集合，每個項目為 `AttachmentRef`
* **layerOverrides**：Preset 內的圖層屬性覆寫（舊稱 layerParams）
* **transform**：Layer 的位置與變形（目前僅預留 x, y）

### 衍生資料（不存模型，動態計算）

* **linkedBy**：某圖層被誰使用（由 UI 端計算）
* **asMask**：某圖層是否作為遮罩（由 maskId/groupMaskId 判斷）

### 事件名稱

* `*_CREATED`：建立
* `*_UPDATED`：屬性更新
* `*_DELETED`：刪除
* `*_APPLIED`：套用（例如 Preset）
* `*_CHANGED`：狀態改變（例如 Part 選項）
* `*_REORDERED`：順序調整
