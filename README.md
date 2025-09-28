# DiffLab

🎨 **DiffLab** — 差分立繪與表情管理的自由實驗室
> 一款專為 **噗浪創作企劃玩家**、**TRPG 玩家** 打造的差分立繪工具，也適合插畫師與獨立遊戲開發者使用。

- 🚀 完全免費、純前端、無需伺服器
- 🧩 支援部件、變體、圖層、遮罩的完整管理
- 📑 快照預設（Presets）與批次 PNG 匯出
- 💾 JSON 匯入/匯出，方便跨專案共用
- 🌍 未來支援多語言（繁中 / 英文起步）

---

## ✨ 功能一覽

### 畫布與顯示
- 畫布尺寸調整、縮放倍率
- 背景切換：棋盤格（透明）、黑、白
- 即時預覽所有部件、變體、遮罩效果

### 部件（Parts）
- 單選/複選模式（例：眼睛只能二選一；配件可多選）
- 選項與圖層綁定
- 與變體互相配合使用

### 變體（Variants）
- 可分類（姿勢 / 表情 / 配件 / 自訂）
- 可啟用/停用
- **boundLayers**：直接綁定的圖層
- **attachments**：附屬差分（可標記 kind，獨立啟用）

### 圖層（Layers）
- zIndex 排序
- 透明度 (opacity)
- 混合模式 (blendMode)
- 可見性開關
- 群組管理：折疊、批次刪除
- 遮罩：alpha / luma，支援群組遮罩
- 在 Drawer 中檢視綁定狀態

### 遮罩（Masks）
- 新增、刪除
- 上傳圖片
- 模式：alpha / luma

### 預設（Presets）
- 快照當前狀態
- 快速套用
- 批次匯出 PNG
- 自訂命名

### 匯出
- 單張 PNG 匯出
- 批次 PNG 匯出（依勾選的 Presets）
- 支援透明背景
- 檔名模板（v0.5 起）：`{project}`, `{preset}`, `{index}`, `{timestamp}`

### 專案資料
- LocalStorage：自動保存當前專案
- JSON 匯入/匯出
- Demo 專案載入

---

## 📦 安裝與使用

### 開發環境
- Node.js 18+
- 建議使用 npm 或 pnpm

### 初始化
```bash
git clone https://github.com/boochu/diff-lab.git
cd diff-lab
npm install
````

### 指令

```bash
npm run dev        # 啟動開發伺服器
npm run build      # 打包 dist/ 靜態檔
npm run preview    # 本地預覽打包結果
npm run type-check # 型別檢查
npm run lint       # 程式碼檢查
npm run test       # 單元測試
```

---

## 🛠 架構概要

```
src/
  lib/         # 工具：bus, id, validate, imageCache
  state/       # 狀態：project, storage, visibility
  draw/        # 渲染：canvas, compositor, exporter
  ui/          # 介面：parts, variants, layers, masks, presets, toolbar, drawer, toast
  types/       # 型別定義
  importers/   # (預留) 檔名規則匯入
  i18n/        # (預留) 語言包
  themes/      # (預留) 主題
  extensions/  # (預留) 擴充
```

---

## 🗺 Roadmap

### 表格版

| 版本    | 重點功能                                                        |
| ----- | ----------------------------------------------------------- |
| v0.5  | 專案化、模組化、CI/CD、命名模板 `{project}/{preset}/{index}/{timestamp}` |
| v1.0  | i18n 中/英、檔名規則匯入器、綁定流程優化（Wizard/CSV）                         |
| v1.1  | 主題系統 (CSS variables)、擴充框架、或圖層 x/y 覆寫                        |
| v1.2  | 圖層旋轉/縮放/錨點、工作坊套件打包草案                                        |
| v1.3+ | CLI/Node 工具、雲端儲存、更多語言                                       |

### 敘述版

* **v0.5**

  * 單檔 → Vite + TypeScript 專案化
  * 功能等價遷移
  * 基礎 CI/CD
  * 檔名模板化匯出

* **v1.0**

  * 正式版
  * 至少繁中/英文多語
  * 檔名規則匯入器（支援自訂格式、Dry-run 預覽）
  * 簡化綁定流程（Wizard 或 CSV 匯入）

* **v1.1**

  * 主題切換（Light/Dark，CSS 變數）
  * 擴充框架（manifest + 最小 API）
  * 圖層相對移動 (x/y) 變體覆寫

* **v1.2**

  * 進階圖層變形：旋轉/縮放/錨點
  * 對齊/吸附
  * 工作坊打包格式雛形

* **v1.3+**

  * CLI/Node 工具（批次匯出整合遊戲 pipeline）
  * 雲端儲存/分享（可能作為贊助功能）
  * 更多語言支援（社群貢獻）

---

## 📜 授權

MIT License © 2025 Boochu
