/**
 * 报告生成 — 纯函数，输入全部显式传入（含生成日期），便于单测。
 * 报告必须完整呈现：状态理由、不可比原因、缺失字段、引用、质量提示与边界声明。
 */
import type {
  AuditResult,
  ClaimSpec,
  OutcomeRecord,
  StudyRecord,
  VerificationStatus,
} from "@shared/contracts/index.js";

export const DIRECTION_TEXT: Record<OutcomeRecord["direction"], string> = {
  benefit: "有利",
  harm: "有害",
  no_difference: "无差异",
  unclear: "方向不明",
};

export const OUTCOME_STATUS_TEXT: Record<OutcomeRecord["status"], string> = {
  confirmed: "已确认",
  unverified: "待核验",
  missing: "未报告",
};

const FIELD_STATUS_TEXT: Record<VerificationStatus, string> = {
  confirmed: "已确认",
  unverified: "待核验",
  missing: "未报告",
};

const AUDIT_STATUS_TEXT: Record<AuditResult["status"], string> = {
  supported: "支持",
  conditional: "条件支持",
  conflicting: "存在冲突",
  incomparable: "不可比较",
  insufficient: "证据不足",
};

const CLAIM_DIRECTION_TEXT: Record<ClaimSpec["effectDirection"], string> = {
  benefit: "预期有利",
  harm: "预期有害",
  no_difference: "预期无差异",
};

export function outcomeSummary(study: StudyRecord | undefined): string {
  if (!study || study.outcomes.length === 0) return "未报告结局";
  return study.outcomes
    .map((o) => {
      const anchors =
        o.quotes.length > 0 ? `，原文 p.${o.quotes[0]?.page}` : "，无原文锚点";
      return `${o.construct} · ${o.measure}（${o.timepoint}，${DIRECTION_TEXT[o.direction]}，${OUTCOME_STATUS_TEXT[o.status]}${anchors}）`;
    })
    .join("；");
}

export interface StudyQuote {
  page: number;
  text: string;
  label: string;
}

/** 汇总一篇研究的所有原文锚点，按页码与文本去重 */
export function collectStudyQuotes(study: StudyRecord): StudyQuote[] {
  const groups: Array<[string, Array<{ page: number; text: string }>]> = [
    // 结局引用优先展示，便于快速核对核心证据
    ...study.outcomes.map(
      (o): [string, Array<{ page: number; text: string }>] => [
        `结局：${o.name}`,
        o.quotes,
      ]
    ),
    ["研究设计", study.design.quotes],
    ["样本量", study.sampleSize.quotes],
    ["人群", study.population.quotes],
    ["干预", study.intervention.quotes],
    ["对照", study.comparator.quotes],
  ];

  const seen = new Set<string>();
  const quotes: StudyQuote[] = [];

  for (const [label, items] of groups) {
    for (const quote of items) {
      const key = `${quote.page}|${quote.text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      quotes.push({ page: quote.page, text: quote.text, label });
      if (quotes.length >= 8) return quotes;
    }
  }

  return quotes;
}

/** 把审查文案中的内部 paperId 替换为可读标题 */
export function humanizeStudyIds(
  text: string,
  studies: StudyRecord[]
): string {
  let result = text;
  const ordered = [...studies].sort(
    (a, b) => b.paperId.length - a.paperId.length
  );
  for (const study of ordered) {
    const label = `《${study.title ?? "未命名研究"}》`;
    result = result.split(study.paperId).join(label);
  }
  return result;
}

export function studySource(study: StudyRecord): string {
  switch (study.population.origin) {
    case "demo":
      return "演示数据";
    case "manual":
      return "人工补录";
    default:
      return "AI 抽取";
  }
}

function fieldLine(
  label: string,
  field: { value: unknown; status: VerificationStatus }
): string {
  const value = field.value;
  const isEmpty =
    value === null ||
    value === undefined ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "string" && value.trim() === "");
  const text = isEmpty
    ? "未报告"
    : Array.isArray(value)
      ? value.join("、")
      : String(value);
  return `- ${label}：${text}（${FIELD_STATUS_TEXT[field.status]}）`;
}

export interface ReportInput {
  claim: ClaimSpec;
  auditResult: AuditResult;
  studies: StudyRecord[];
  generatedDate: string;
}

export function buildReportMarkdown({
  claim,
  auditResult,
  studies,
  generatedDate,
}: ReportInput): string {
  const status = AUDIT_STATUS_TEXT[auditResult.status];
  const humanize = (text: string) => humanizeStudyIds(text, studies);

  const reasons =
    auditResult.reasons.length > 0
      ? auditResult.reasons.map((r) => `- ${humanize(r)}`).join("\n")
      : "- 暂无审查理由。";
  const followups =
    auditResult.reviewQuestions.length > 0
      ? auditResult.reviewQuestions.map((q) => `- ${humanize(q)}`).join("\n")
      : "- 无待追问问题。";
  const mismatches =
    auditResult.mismatches.length > 0
      ? auditResult.mismatches.map((m) => `- ${humanize(m)}`).join("\n")
      : "- 无不可比或差异记录。";
  const missingFields =
    auditResult.missingFields.length > 0
      ? auditResult.missingFields.map((m) => `- ${humanize(m)}`).join("\n")
      : "- 无未确认或缺失的关键字段。";

  const evidence =
    studies.length > 0
      ? studies
          .map((study, index) => {
            const quotes = collectStudyQuotes(study);
            const quoteLines =
              quotes.length > 0
                ? quotes
                    .map((q) => `  - p.${q.page}「${q.text}」（${q.label}）`)
                    .join("\n")
                : study.population.origin === "manual"
                  ? "  - 无原文锚点（人工补录）"
                  : "  - 无原文锚点";

            const limitations =
              study.limitations.value && study.limitations.value.length > 0
                ? study.limitations.value.join("、")
                : "未报告";
            const qualityFlags =
              study.qualityFlags.length > 0
                ? study.qualityFlags.join("、")
                : "未报告";

            return [
              `### ${String(index + 1).padStart(2, "0")}. ${
                study.title ?? `研究 ${index + 1}`
              }`,
              `- 来源：${studySource(study)}`,
              fieldLine("研究设计", study.design),
              fieldLine("样本量", study.sampleSize),
              fieldLine("人群", study.population),
              fieldLine("干预", study.intervention),
              fieldLine("对照", study.comparator),
              `- 结局：${outcomeSummary(study)}`,
              `- 质量提示：${qualityFlags}`,
              `- 研究局限：${limitations}`,
              "- 原文引用：",
              quoteLines,
            ].join("\n");
          })
          .join("\n\n")
      : "暂无研究数据。";

  return `# 证据审查备忘

生成日期：${generatedDate}
边界声明：科研阅读辅助，不构成诊疗建议；未报告字段不作推断。

## 研究结论

${claim.text || "未填写"}

- 研究人群：${claim.population || "未填写"}
- 干预措施：${claim.intervention || "未填写"}
- 对照条件：${claim.comparator || "未填写"}
- 结局指标：${claim.outcome || "未填写"}
- 测量时点：${claim.timepoint || "未填写"}
- 预期方向：${CLAIM_DIRECTION_TEXT[claim.effectDirection]}

## 审查状态：${status}

${reasons}

## 不可比与差异

${mismatches}

## 缺失与未确认字段

${missingFields}

## 证据清单（${studies.length} 篇）

${evidence}

## 待追问

${followups}

## 规则版本

${auditResult.rulesVersion} · 确定性规则审查（不做效应量合并、不做跨量表换算）

## 边界声明

本备忘仅用于科研阅读与证据核对，不构成诊疗建议；未报告字段不作推断，未进行效应量合并或系统综述。`;
}
