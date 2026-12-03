import { expect, test, type Page } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
});

/** 页面级横向溢出（表格内部滚动不算） */
async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

async function openDemoPapers(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "论文", exact: true }).click();
  await expect(page.getByText("4 篇研究")).toBeVisible();
}

test("mobile shell keeps first-screen boundary and 4-tab navigation", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByText("科研阅读辅助，不构成诊疗建议")
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "主导航" })
  ).toBeVisible();

  for (const label of ["研究结论", "论文", "比对", "审查"]) {
    const tab = page.getByRole("button", { name: label, exact: true });
    await expect(tab).toBeVisible();
    const box = await tab.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  await expectNoHorizontalOverflow(page);
});

test("primary pages fit 390px and 359px", async ({ page }) => {
  await openDemoPapers(page);

  for (const label of ["论文", "比对", "审查", "研究结论"]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expectNoHorizontalOverflow(page);
  }

  // 编辑页
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  await expectNoHorizontalOverflow(page);

  // 返回首页 → 审查页 → 报告页
  await page.getByRole("button", { name: "返回" }).click();
  await page.getByRole("button", { name: "审查", exact: true }).click();
  await page.getByRole("button", { name: "导出审查备忘" }).click();
  await expectNoHorizontalOverflow(page);

  // 最窄断点
  await page.setViewportSize({ width: 359, height: 640 });
  await expectNoHorizontalOverflow(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "返回" }).click();
  await page.getByRole("button", { name: "论文", exact: true }).click();
  await expectNoHorizontalOverflow(page);
});

test("edit form uses >=16px inputs and 44px touch targets", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "编辑", exact: true }).click();

  const input = page.getByLabel("人群");
  await expect(input).toBeVisible();

  const fontSize = await input.evaluate(
    (el) => Number.parseFloat(getComputedStyle(el).fontSize)
  );
  expect(fontSize).toBeGreaterThanOrEqual(16);

  const save = page.getByRole("button", { name: "保存并重新审查" });
  const box = await save.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test("mobile select opens a bottom sheet and only confirms the draft selection", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "编辑", exact: true }).click();

  const trigger = page.locator("#field-direction");
  await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  await trigger.click();

  const picker = page.getByRole("dialog", { name: "预期效果方向" });
  await expect(picker).toBeVisible();
  const box = await picker.boundingBox();
  expect(box).not.toBeNull();
  if (box) expect(box.y + box.height).toBeGreaterThanOrEqual(842);

  await picker.getByRole("radio", { name: "预期有害" }).click();
  await picker.getByRole("button", { name: "确认", exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(trigger).toHaveText("预期有害");

  await trigger.click();
  await picker.getByRole("radio", { name: "预期无差异" }).click();
  await picker.getByRole("button", { name: "取消", exact: true }).click();
  await expect(trigger).toHaveText("预期有害");
});

test("desktop viewport keeps a native select", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "编辑", exact: true }).click();

  const select = page.locator("#field-direction");
  await expect(select).toBeVisible();
  expect(await select.evaluate((element) => element.tagName)).toBe("SELECT");
  await expect(select).toHaveValue("benefit");
  await expect(page.locator(".select-trigger")).toHaveCount(0);
});

test("evidence sheet is a bottom drawer and closes with Escape", async ({
  page,
}) => {
  await openDemoPapers(page);

  await page.locator(".paper-row").first().click();

  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();

  const box = await sheet.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  expect(box.width).toBeGreaterThanOrEqual(388);
  expect(box.y + box.height).toBeGreaterThanOrEqual(842);
  expect(box.height).toBeGreaterThanOrEqual(844 * 0.7);

  await page.locator(".outcome-actions .select-trigger").first().click();
  const selectPicker = page.locator(".mobile-select-sheet");
  await expect(selectPicker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(selectPicker).toBeHidden();
  await expect(sheet).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});
