import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const PDF_PATH = path.resolve("data/demo/test-study.pdf");

function mockStudyRecord() {
  return {
    paperId: "paper-e2e",
    title: "Playwright PDF",
    design: {
      value: "RCT",
      status: "unverified",
      origin: "ai",
      quotes: [{ page: 1, text: "randomized controlled trial" }],
    },
    sampleSize: {
      value: 120,
      status: "unverified",
      origin: "ai",
      quotes: [{ page: 1, text: "A total of 120 adult patients" }],
    },
    population: {
      value: "成人手术患者",
      status: "unverified",
      origin: "ai",
      quotes: [
        {
          page: 1,
          text: "adult patients undergoing elective surgery",
        },
      ],
    },
    intervention: {
      value: "术前音乐干预",
      status: "unverified",
      origin: "ai",
      quotes: [{ page: 1, text: "music intervention" }],
    },
    comparator: {
      value: "常规照护",
      status: "unverified",
      origin: "ai",
      quotes: [{ page: 1, text: "control group" }],
    },
    outcomes: [
      {
        name: "主要结局",
        construct: "焦虑",
        measure: "STAI-S",
        timepoint: "术前",
        direction: "benefit",
        status: "unverified",
        origin: "ai",
        quotes: [{ page: 1, text: "anxiety scores" }],
      },
    ],
    qualityFlags: [],
    limitations: {
      value: [],
      status: "missing",
      origin: "ai",
      quotes: [],
    },
  };
}

async function mockExtract(
  page: Page,
  onCall?: (pageCount: number) => void
): Promise<void> {
  await page.route("**/api/extract", async (route) => {
    const requestBody = route.request().postDataJSON() as {
      paper: { pages: Array<{ page: number; text: string }> };
    };
    onCall?.(requestBody.paper.pages.length);

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          studyRecord: mockStudyRecord(),
          warnings: [],
        },
        meta: {
          requestId: crypto.randomUUID(),
          model: "mock",
          durationMs: 1,
        },
      }),
    });
  });
}

async function openPapersWithDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "论文", exact: true }).click();
  // 首次进入应自动载入 4 篇演示研究
  await expect(page.getByText("4 篇研究")).toBeVisible();
}

test("parses a text PDF locally and only sends extracted text", async ({ page }) => {
  let uploadedPageCount = 0;
  const uploadRequests: string[] = [];

  await page.goto("/");
  // 首屏必须固定展示医疗边界声明
  await expect(
    page.getByText("科研阅读辅助，不构成诊疗建议")
  ).toBeVisible();

  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/upload")) {
      uploadRequests.push(request.url());
    }
  });

  await mockExtract(page, (count) => {
    uploadedPageCount = count;
  });

  await openPapersWithDemo(page);

  const extractResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/extract") &&
      response.request().method() === "POST"
  );

  await page.locator('input[type="file"]').setInputFiles(PDF_PATH);

  const extractResponse = await extractResponsePromise;
  expect(extractResponse.ok()).toBe(true);

  await expect(page.getByText("Playwright PDF")).toBeVisible();

  expect(uploadedPageCount).toBe(3);
  expect(uploadRequests).toHaveLength(0);
});

test("retries a failed extraction from the failure page", async ({ page }) => {
  let extractCalls = 0;

  await page.route("**/api/extract", async (route) => {
    extractCalls += 1;
    if (extractCalls === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          error: {
            code: "SERVICE_UNAVAILABLE",
            message: "模型服务暂时不可用",
            retryable: true,
          },
          meta: { requestId: crypto.randomUUID() },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: { studyRecord: mockStudyRecord(), warnings: [] },
        meta: {
          requestId: crypto.randomUUID(),
          model: "mock",
          durationMs: 1,
        },
      }),
    });
  });

  await openPapersWithDemo(page);
  await page.locator('input[type="file"]').setInputFiles(PDF_PATH);

  await expect(page.getByText("本次导入完成")).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("模型服务暂时不可用")).toBeVisible();

  await page
    .getByRole("button", { name: "查看处理状态与降级选项" })
    .click();
  await expect(page.getByText("抽取失败：模型服务暂时不可用")).toBeVisible();

  await page.getByRole("button", { name: "重试", exact: true }).click();
  await expect(page.getByText("当前没有失败的导入")).toBeVisible();

  await page.getByRole("button", { name: "论文", exact: true }).click();
  await expect(page.getByText("5 篇研究")).toBeVisible();
});

test("adds a manually entered study from the failure page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "论文", exact: true }).click();
  await expect(page.getByText("4 篇研究")).toBeVisible();

  await page
    .getByRole("button", { name: "查看处理状态与降级选项" })
    .click();
  await page.getByRole("button", { name: "开始补录" }).click();

  await page.getByLabel("人群").fill("成人择期手术患者");
  await page.getByLabel("干预").fill("术前音乐干预");
  await page.getByLabel("对照").fill("常规照护");
  await page.getByLabel("结局构念").fill("焦虑水平");
  await page.getByLabel("量表或指标").fill("STAI-S");
  await page.getByLabel("测量时点").fill("术前 30 分钟");
  await page.getByRole("button", { name: "保存并加入审查" }).click();

  await expect(page.getByText("5 篇研究")).toBeVisible();
});

test("report shows reasons, mismatches, citations and boundary", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "论文", exact: true }).click();
  await expect(page.getByText("4 篇研究")).toBeVisible();

  await page.getByRole("button", { name: "审查", exact: true }).click();
  await page.getByRole("button", { name: "导出审查备忘" }).click();

  await expect(page.getByText("不可比与差异")).toBeVisible();
  await expect(page.getByText("质量提示与研究局限")).toBeVisible();
  await expect(
    page.getByText(/p\.5「Anxiety scores were lower/)
  ).toBeVisible();
  await expect(
    page.getByText("本备忘仅用于科研阅读与证据核对")
  ).toBeVisible();
});

test("imports a batch and skips duplicate PDFs", async ({ page }) => {
  let extractCalls = 0;
  await mockExtract(page, () => {
    extractCalls += 1;
  });

  await openPapersWithDemo(page);

  await page
    .locator('input[type="file"]')
    .setInputFiles([PDF_PATH, PDF_PATH]);

  await expect(page.getByText("本次导入完成")).toBeVisible({
    timeout: 15_000,
  });

  expect(extractCalls).toBe(1);
  await expect(page.getByText("同一 PDF 已在工作区")).toBeVisible();
  await expect(page.getByText("5 篇研究")).toBeVisible();
});
