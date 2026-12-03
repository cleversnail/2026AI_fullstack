/**
 * 生成参赛提交用产品截图（390×844）。
 * 前置：开发服务器已在 http://127.0.0.1:5173 运行。
 * 用法：PLAYWRIGHT_EXECUTABLE_PATH=... node scripts/capture-screenshots.mjs
 */
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const BASE_URL = process.env.SCREENSHOT_BASE_URL ?? "http://127.0.0.1:5173";
const OUT_DIR = "docs/submission/screenshots";

await mkdir(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

async function shot(name) {
  await page.screenshot({
    path: `${OUT_DIR}/${name}.png`,
    animations: "disabled",
  });
  console.log(`saved ${OUT_DIR}/${name}.png`);
}

await page.goto(BASE_URL);
await page.getByText("成人手术患者在术前接受音乐干预，可降低焦虑评分。").first().waitFor();
await shot("01-home");

await page.getByRole("button", { name: "论文", exact: true }).click();
await page.getByText("4 篇研究").waitFor();
await shot("02-papers");

await page.locator(".paper-row").first().click();
await page.getByRole("dialog").waitFor();
await shot("03-evidence-sheet");
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "比对", exact: true }).click();
await shot("04-compare");

await page.getByRole("button", { name: "审查", exact: true }).click();
await shot("05-review");

await page.getByRole("button", { name: "导出审查备忘" }).click();
await shot("06-report");

await browser.close();
