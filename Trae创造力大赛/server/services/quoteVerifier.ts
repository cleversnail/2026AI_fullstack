/**
 * Quote Verifier — 引用页码 + 原文匹配（docs/04 §6.2 步骤 6-7）
 *
 * 校验规则：
 * 1. NFKC 归一（全角 → 半角，如 Ｒesults → Results，：→ :）
 * 2. 合并连续空白为单个空格，统一引号、短横线（— – 都变 -）
 * 3. 规范化后 quote.text 必须是对应 page.text 的连续子串；
 *    直接匹配失败时退化为「去空白 + 去连字符」的宽松形式再比一次
 *    （PDF 文字层常把连字符断行拆成 "single- stained"）
 * 4. 每条 EvidenceField / OutcomeRecord 最多保留 3 个引用（Schema 已限）
 * 5. 引用全部失效 → 字段不得停留在 confirmed：
 *    有值 → unverified（待核验）；无值 → missing（未报告）
 * 6. 结局方向同样必须由原文支撑：无有效引用时方向不得被信任
 */
import type {
  EvidenceQuote,
  StudyRecord,
  APIRequest,
} from "@shared/contracts/index.js";

const WHITESPACE = /[\s\u3000]+/g;
const DASH = /[—–]/g;
const CURLEY_QUOTES = /[“”‘’]/g;
const HARD_HYPHEN = /\-+/g;
const LOOSE_DROP = /[\s-]+/g;

export function normalizeText(s: string): string {
  return s
    .normalize("NFKC") // 全角字母 / 数字 / 标点 → 半角
    .replace(WHITESPACE, " ")
    .replace(CURLEY_QUOTES, '"')
    .replace(DASH, "-")
    .replace(HARD_HYPHEN, "-")
    .trim();
}

/** 宽松形式：去掉全部空白与连字符，用于兜底匹配 PDF 断行拆字 */
export function looseText(s: string): string {
  return normalizeText(s).replace(LOOSE_DROP, "").toLowerCase();
}

interface PageIndex {
  page: number;        // 原始页码（用户可见）
  normalized: string;  // 规范化后的页文本
  loose: string;       // 去空白 + 去连字符的宽松页文本
}

function buildPageIndex(pages: APIRequest["paper"]["pages"]): Map<number, PageIndex> {
  const m = new Map<number, PageIndex>();
  for (const p of pages) {
    const normalized = normalizeText(p.text);
    m.set(p.page, { page: p.page, normalized, loose: looseText(normalized) });
  }
  return m;
}

/** 单条 quote 是否能在指定页找到原文 */
function verifyQuote(quote: EvidenceQuote, index: Map<number, PageIndex>): boolean {
  const target = index.get(quote.page);
  if (!target) return false;
  const needle = normalizeText(quote.text);
  if (!needle || needle.length < 3) return false;
  if (target.normalized.includes(needle)) return true;
  // 兜底：比对宽松形式，容忍断行连字符与字符间多余空白
  const looseNeedle = looseText(needle);
  if (looseNeedle.length < 3) return false;
  return target.loose.includes(looseNeedle);
}

/**
 * 对所有 ai 来源的 EvidenceField 执行引用校验。
 * 找不到引用的 quotes 会被过滤；若字段剩余有效 quotes 为空，则状态降级。
 * 返回被修改的 StudyRecord + 告警列表。
 */
export interface VerifyResult {
  study: StudyRecord;
  warnings: string[];  // QUOTE_NOT_FOUND 列表
}

const FIELD_NAMES = [
  "design",
  "sampleSize",
  "population",
  "intervention",
  "comparator",
  "limitations",
] as const;

interface MutableField {
  value?: unknown;
  status: string;
  origin: string;
  quotes: EvidenceQuote[];
  note?: string;
}

function hasUsableValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}

export function verifyAllQuotes(
  study: StudyRecord,
  req: APIRequest
): VerifyResult {
  const index = buildPageIndex(req.paper.pages);
  const warnings: string[] = [];
  const out: StudyRecord = JSON.parse(JSON.stringify(study)); // 深拷贝再改

  // 处理每个 EvidenceField
  for (const fname of FIELD_NAMES) {
    const field = (out as unknown as Record<string, MutableField | undefined>)[fname];
    if (!field) continue;
    if (field.origin !== "ai") continue; // 只校验模型生成的

    const totalQuotes = field.quotes.length;
    const validQuotes = field.quotes.filter((q) => verifyQuote(q, index));
    const removed = totalQuotes - validQuotes.length;

    if (removed > 0) {
      warnings.push(
        `QUOTE_NOT_FOUND: 字段「${fname}」有 ${removed} 条引用在原文中找不到，已移除`
      );
    }

    field.quotes = validQuotes;

    // 没有任何有效原文锚定时，不能让字段继续标为 confirmed
    if (validQuotes.length === 0) {
      if (!hasUsableValue(field.value)) {
        field.status = "missing";
      } else if (field.status === "confirmed") {
        field.status = "unverified";
        field.note = "原文引用未通过校验，请人工核对后确认";
        warnings.push(
          `QUOTE_NOT_FOUND: 字段「${fname}」无有效原文锚定，已降级为待核验`
        );
      }
    }
  }

  // 结局方向同样必须可回查：无有效引用的 confirmed 一律降级
  out.outcomes = out.outcomes.map((o) => {
    if (o.origin !== "ai") return o;

    const validQuotes = o.quotes.filter((q) => verifyQuote(q, index));
    const removed = o.quotes.length - validQuotes.length;
    if (removed > 0) {
      warnings.push(
        `QUOTE_NOT_FOUND: 结局「${o.name}」有 ${removed} 条引用在原文中找不到，已移除`
      );
    }

    const next = { ...o, quotes: validQuotes };
    if (validQuotes.length === 0) {
      if (next.direction === "unclear") {
        next.status = "missing";
      } else if (next.status === "confirmed") {
        next.status = "unverified";
        next.note = "结局方向的原文引用未通过校验，请人工核对后确认";
        warnings.push(
          `QUOTE_NOT_FOUND: 结局「${o.name}」无有效原文锚定，已降级为待核验`
        );
      }
    }
    return next;
  });

  return { study: out, warnings };
}
