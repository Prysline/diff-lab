import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("workspace reflows without horizontal page overflow", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "DiffLab" })).toBeVisible();
  await expect(page.locator("#canvasPreview")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("main creator workflow remains operational", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Run the full workflow once.");

  await page.getByRole("button", { name: "載入範例專案" }).click();
  await expect(page.locator(".part-item")).toHaveCount(1);
  await expect(page.locator(".layer-row")).toHaveCount(3);

  await page.locator("#canvasSizePreset").selectOption("200x200");
  await expect(page.locator("#canvasPreview")).toHaveAttribute("width", "200");
  await page.locator("#previewZoomInput").fill("150");
  await expect(page.locator("#previewZoom")).toHaveValue("150");
  await expect(page.locator("#canvasPreview")).toHaveCSS("width", "300px");
  await expect(page.locator("#canvasPreview")).toHaveCSS(
    "image-rendering",
    "auto"
  );
  await page.getByRole("button", { name: "重設畫布縮放為 100%" }).click();
  await expect(page.locator("#previewZoomInput")).toHaveValue("100");
  await expect(page.locator("#previewZoom")).toHaveValue("100");
  await expect(page.locator("#canvasPreview")).toHaveCSS("width", "200px");
  await page.getByRole("button", { name: "切換畫布左右鏡射" }).click();
  await expect(page.locator("#toggleMirrorX")).toHaveText("鏡射：開");

  await page.getByRole("button", { name: "新增圖層" }).click();
  await expect(page.locator(".layer-row")).toHaveCount(4);
  await page.getByRole("button", { name: "新增遮罩" }).click();
  await expect(page.locator(".mask-row")).toHaveCount(1);

  await page.locator("#newPresetName").fill("測試差分");
  await page.getByRole("button", { name: "儲存目前為差分" }).click();
  await expect(page.locator(".preset-row")).toHaveCount(1);
  await expect(page.locator(".preset-name")).toHaveText("測試差分");

  page.once("dialog", (dialog) => dialog.accept("重新命名差分"));
  await page.getByRole("button", { name: "重新命名" }).click();
  await expect(page.locator(".preset-name")).toHaveText("重新命名差分");
  await page.getByRole("button", { name: "套用" }).click();

  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "匯出 JSON" }).click();
  const downloadedProject = await jsonDownload;
  await expect(downloadedProject.suggestedFilename()).toMatch(/\.json$/);
  const downloadedProjectPath = await downloadedProject.path();
  expect(downloadedProjectPath).not.toBeNull();
  await page.locator("#importProjectJSON").setInputFiles(downloadedProjectPath!);
  await expect(page.locator(".part-item")).toHaveCount(1);

  const pngDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "匯出 PNG" }).click();
  await expect((await pngDownload).suggestedFilename()).toMatch(/\.png$/);

  await page.locator('.layer-row [data-act="bind"]').first().click();
  await expect(page.locator("#drawerRoot")).toHaveClass(/open/);
  await page.getByRole("button", { name: "關閉" }).click();

  await page.getByRole("button", { name: "全選" }).click();
  await page.evaluate(() => {
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: undefined,
    });
  });
  const presetPngDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "匯出勾選 Presets" }).click();
  await expect((await presetPngDownload).suggestedFilename()).toMatch(/\.png$/);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "刪除勾選 Presets" }).click();
  await expect(page.locator("#panelPresets .empty-state")).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "重設", exact: true }).click();
  await expect(page.locator("#partsList .empty-state")).toBeVisible();
});
