import { defineConfig } from 'vite';

// 以相對路徑為基準，確保在 itch.io 或子路徑部署時資源可正確載入
export default defineConfig({
  base: './'
});
