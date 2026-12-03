/**
 * 浏览器端 PDF 解析 — 文件不离开本地，只在内存中解析出文字层。
 *
 * 安全边界：
 * - 只接受 application/pdf / .pdf，并检查 %PDF- 魔数
 * - 单文件 ≤ 20 MB、≤ 50 页
 * - 无文字层的扫描件明确拒绝，不做 OCR 猜测
 */
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PaperDocument } from "@shared/contracts/index.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export const PDF_MAX_BYTES = 20 * 1024 * 1024;
export const PDF_MAX_PAGES = 50;
export const PDF_MIN_CHARS_PER_PAGE = 20;

const PDF_MAGIC = "%PDF-";

export type PDFParseErrorCode =
  | "INVALID_FILE"
  | "FILE_TOO_LARGE"
  | "TOO_MANY_PAGES"
  | "NO_TEXT_LAYER"
  | "ENCRYPTED"
  | "PARSE_FAILED";

export interface PDFParseError {
  code: PDFParseErrorCode;
  message: string;
}

export type PDFParseResult =
  | {
      ok: true;
      document: PaperDocument;
      avgCharsPerPage: number;
    }
  | { ok: false; error: PDFParseError };

function hasPDFMagic(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < PDF_MAGIC.length) return false;
  const head = new Uint8Array(buffer, 0, PDF_MAGIC.length);
  return PDF_MAGIC.split("").every((ch, i) => head[i] === ch.charCodeAt(0));
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function parsePDFFile(file: File): Promise<PDFParseResult> {
  const isPDFName = /\.pdf$/i.test(file.name);
  const isPDFType = file.type === "" || file.type === "application/pdf";

  if (!isPDFName || !isPDFType) {
    return {
      ok: false,
      error: { code: "INVALID_FILE", message: "请选择 PDF 文件" },
    };
  }

  if (file.size > PDF_MAX_BYTES) {
    return {
      ok: false,
      error: {
        code: "FILE_TOO_LARGE",
        message: `PDF ${(file.size / 1024 / 1024).toFixed(1)}MB 超出 20MB 上限`,
      },
    };
  }

  const buffer = await file.arrayBuffer();

  if (!hasPDFMagic(buffer)) {
    return {
      ok: false,
      error: { code: "INVALID_FILE", message: "文件头不是 %PDF，已拒绝解析" },
    };
  }

  // 先算哈希：pdf.js 解析时可能转移并分离 buffer
  const textHash = await sha256Hex(buffer);

  let doc;
  try {
    doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  } catch (err) {
    const message = ((err as Error).message ?? "").toLowerCase();
    if (message.includes("password") || message.includes("encrypt")) {
      return {
        ok: false,
        error: { code: "ENCRYPTED", message: "PDF 有密码保护，无法解析" },
      };
    }
    return {
      ok: false,
      error: { code: "PARSE_FAILED", message: "PDF 解析失败，请确认文件未损坏" },
    };
  }

  if (doc.numPages > PDF_MAX_PAGES) {
    const numPages = doc.numPages;
    await doc.destroy();
    return {
      ok: false,
      error: {
        code: "TOO_MANY_PAGES",
        message: `PDF 共 ${numPages} 页，超出 ${PDF_MAX_PAGES} 页上限`,
      },
    };
  }

  const pages: PaperDocument["pages"] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      pages.push({ page: i, text });
      page.cleanup();
    }
  } catch {
    await doc.destroy();
    return {
      ok: false,
      error: { code: "PARSE_FAILED", message: "读取 PDF 文字层失败，请换用可复制文字的 PDF" },
    };
  }

  const numPages = doc.numPages;
  await doc.destroy();

  const totalChars = pages.reduce((sum, p) => sum + p.text.length, 0);
  const avgCharsPerPage = Math.round(totalChars / Math.max(pages.length, 1));

  if (avgCharsPerPage < PDF_MIN_CHARS_PER_PAGE) {
    return {
      ok: false,
      error: {
        code: "NO_TEXT_LAYER",
        message: "未检测到可读取文字层（可能是扫描件），暂不支持",
      },
    };
  }

  return {
    ok: true,
    avgCharsPerPage,
    document: {
      paperId: `paper-${textHash.slice(0, 8)}`,
      title: file.name.replace(/\.pdf$/i, ""),
      textHash,
      coverage: "full",
      numPages,
      pages,
      importedAt: new Date().toISOString(),
    },
  };
}
