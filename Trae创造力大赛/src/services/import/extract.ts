/**
 * 论文抽取服务 — 导入与重试共用。
 * 只发送浏览器解析出的页面文本，不上传 PDF 文件。
 */
import { APIRequestSchema } from "@shared/contracts/index.js";
import type {
  ClaimSpec,
  PaperDocument,
  StudyRecord,
} from "@shared/contracts/index.js";
import { extractStudy } from "../../api/client.js";

export type ExtractPaperOutcome =
  | {
      status: "done";
      study: StudyRecord;
      document: PaperDocument;
      warnings: number;
      model?: string;
      durationMs?: number;
    }
  | {
      status: "error";
      message: string;
      document: PaperDocument;
    };

export async function extractPaperDocument(
  document: PaperDocument,
  claim: ClaimSpec
): Promise<ExtractPaperOutcome> {
  const req = APIRequestSchema.parse({
    requestId: crypto.randomUUID(),
    claim,
    paper: {
      paperId: document.paperId,
      title: document.title,
      textHash: document.textHash,
      coverage: document.coverage,
      pages: document.pages.map(({ page, text }) => ({ page, text })),
    },
    schemaVersion: "1.0",
  });

  const res = await extractStudy(req);

  if (!res.ok || !res.data) {
    return {
      status: "error",
      message: res.error?.message ?? "抽取失败",
      document,
    };
  }

  return {
    status: "done",
    study: res.data.studyRecord,
    document,
    warnings: res.data.warnings.length,
    model: res.meta?.model,
    durationMs: res.meta?.durationMs,
  };
}
