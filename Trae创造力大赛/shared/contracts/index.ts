import { z } from "zod";

// ============================================================
// 基础枚举
// ============================================================

export const VerificationStatusSchema = z.enum([
  "unverified",
  "confirmed",
  "missing",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const EvidenceOriginSchema = z.enum(["ai", "manual", "demo"]);
export type EvidenceOrigin = z.infer<typeof EvidenceOriginSchema>;

export const EffectDirectionSchema = z.enum([
  "benefit",
  "harm",
  "no_difference",
  "unclear",
]);
export type EffectDirection = z.infer<typeof EffectDirectionSchema>;

export const StudyDesignSchema = z.enum(["RCT", "other"]);
export type StudyDesign = z.infer<typeof StudyDesignSchema>;

export const AuditStatusSchema = z.enum([
  "supported",
  "conditional",
  "conflicting",
  "incomparable",
  "insufficient",
]);
export type AuditStatus = z.infer<typeof AuditStatusSchema>;

export const ScopeStatusSchema = z.enum(["draft", "reviewable"]);
export type ScopeStatus = z.infer<typeof ScopeStatusSchema>;

export const RulesVersionSchema = z.literal("audit-rules-v1");
export type RulesVersion = z.infer<typeof RulesVersionSchema>;

// ============================================================
// EvidenceQuote — 原文引用锚定
// ============================================================

export const EvidenceQuoteSchema = z.object({
  page: z.number().int().positive(),
  printedPage: z.string().optional(),
  section: z.string().optional(),
  text: z.string().min(1),
  startOffset: z.number().int().nonnegative().optional(),
  endOffset: z.number().int().nonnegative().optional(),
});
export type EvidenceQuote = z.infer<typeof EvidenceQuoteSchema>;

// ============================================================
// EvidenceField — 带原文锚定的证据字段
// ============================================================

export function evidenceFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.object({
    value: valueSchema.nullable(),
    status: VerificationStatusSchema,
    origin: EvidenceOriginSchema,
    quotes: z.array(EvidenceQuoteSchema).max(3).default([]),
    note: z.string().optional(),
  });
}

export const StringEvidenceFieldSchema = evidenceFieldSchema(z.string());
export const NumberEvidenceFieldSchema = evidenceFieldSchema(z.number());
export const DesignEvidenceFieldSchema = evidenceFieldSchema(StudyDesignSchema);
export const StringArrayEvidenceFieldSchema = evidenceFieldSchema(
  z.array(z.string())
);

export type StringEvidenceField = z.infer<typeof StringEvidenceFieldSchema>;
export type NumberEvidenceField = z.infer<typeof NumberEvidenceFieldSchema>;
export type DesignEvidenceField = z.infer<typeof DesignEvidenceFieldSchema>;
export type StringArrayEvidenceField = z.infer<
  typeof StringArrayEvidenceFieldSchema
>;

// ============================================================
// ClaimSpec — 待审查结论
// ============================================================

export const ClaimSpecSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1, "结论文本不能为空"),
  population: z.string().min(1, "需要指定研究人群"),
  intervention: z.string().min(1, "需要指定干预措施"),
  comparator: z.string().min(1, "需要指定对照条件"),
  outcome: z.string().min(1, "需要指定结局指标"),
  timepoint: z.string().min(1, "需要指定测量时点"),
  effectDirection: EffectDirectionSchema.exclude(["unclear"]),
  scopeStatus: ScopeStatusSchema,
  createdAt: z.string().datetime(),
});
export type ClaimSpec = z.infer<typeof ClaimSpecSchema>;

export function computeScopeStatus(
  claim: Omit<ClaimSpec, "scopeStatus">
): ScopeStatus {
  const allFilled =
    claim.population.trim() !== "" &&
    claim.intervention.trim() !== "" &&
    claim.comparator.trim() !== "" &&
    claim.outcome.trim() !== "" &&
    claim.timepoint.trim() !== "";
  return allFilled ? "reviewable" : "draft";
}

// ============================================================
// OutcomeRecord — 单篇论文的单个结局
// ============================================================

export const OutcomeRecordSchema = z.object({
  name: z.string().min(1),
  construct: z.string().min(1),
  measure: z.string().min(1),
  timepoint: z.string().min(1),
  effectType: z.string().optional(),
  reportedEffect: z.string().optional(),
  confidenceInterval: z.string().optional(),
  direction: EffectDirectionSchema,
  // 结局同样需要原文锚定与人工确认，规则只信任 confirmed 的方向
  status: VerificationStatusSchema.default("unverified"),
  origin: EvidenceOriginSchema.default("ai"),
  quotes: z.array(EvidenceQuoteSchema).max(3).default([]),
  note: z.string().optional(),
});
export type OutcomeRecord = z.infer<typeof OutcomeRecordSchema>;

// ============================================================
// StudyRecord — 单篇论文的结构化抽取结果
// ============================================================

export const StudyRecordSchema = z.object({
  paperId: z.string().min(1),
  title: z.string().optional(),
  doi: z.string().optional(),
  design: DesignEvidenceFieldSchema,
  sampleSize: NumberEvidenceFieldSchema,
  population: StringEvidenceFieldSchema,
  intervention: StringEvidenceFieldSchema,
  comparator: StringEvidenceFieldSchema,
  outcomes: z.array(OutcomeRecordSchema).min(1),
  qualityFlags: z.array(z.string()).default([]),
  limitations: StringArrayEvidenceFieldSchema,
});
export type StudyRecord = z.infer<typeof StudyRecordSchema>;

export function hasVerifiedKeyFields(study: StudyRecord): boolean {
  const fieldsToCheck = [
    study.design.status,
    study.population.status,
    study.intervention.status,
    study.comparator.status,
  ];
  const hasOutcome = study.outcomes.some(
    (o) =>
      o.status === "confirmed" &&
      o.direction !== "unclear" &&
      o.measure.trim() !== ""
  );
  return fieldsToCheck.every((s) => s === "confirmed") && hasOutcome;
}

// ============================================================
// PaperDocument — 浏览器端解析后的论文全文（存 IndexedDB，不上传文件）
// ============================================================

export const PaperDocumentSchema = z.object({
  paperId: z.string().min(1),
  title: z.string().optional(),
  textHash: z.string().length(64),
  coverage: z.enum(["full", "partial"]),
  numPages: z.number().int().positive(),
  pages: z
    .array(
      z.object({
        page: z.number().int().positive(),
        printedPage: z.string().optional(),
        text: z.string(),
      })
    )
    .min(1),
  importedAt: z.string().datetime(),
});
export type PaperDocument = z.infer<typeof PaperDocumentSchema>;

// ============================================================
// AuditResult — 审查引擎输出
// ============================================================

export const AuditResultSchema = z.object({
  status: AuditStatusSchema,
  reasons: z.array(z.string()).default([]),
  comparableStudyIds: z.array(z.string()).default([]),
  conflictingPairs: z.array(z.tuple([z.string(), z.string()])).default([]),
  mismatches: z.array(z.string()).default([]),
  missingFields: z.array(z.string()).default([]),
  reviewQuestions: z.array(z.string()).default([]),
  rulesVersion: RulesVersionSchema,
});
export type AuditResult = z.infer<typeof AuditResultSchema>;

// ============================================================
// API 契约
// ============================================================

export const APIRequestSchema = z.object({
  requestId: z.string().uuid(),
  claim: ClaimSpecSchema,
  paper: z.object({
    paperId: z.string().min(1),
    title: z.string().optional(),
    textHash: z.string().length(64),
    coverage: z.enum(["full", "partial"]),
    pages: z
      .array(
        z.object({
          page: z.number().int().positive(),
          printedPage: z.string().optional(),
          text: z.string().min(1),
        })
      )
      .min(1),
  }),
  schemaVersion: z.literal("1.0"),
});
export type APIRequest = z.infer<typeof APIRequestSchema>;

export const APIResponseSchema = z.object({
  ok: z.boolean(),
  data: z
    .object({
      studyRecord: StudyRecordSchema,
      warnings: z.array(z.string()).default([]),
    })
    .optional(),
  error: z
    .object({
      code: z.enum([
        "INVALID_REQUEST",
        "TEXT_TOO_LARGE",
        "MODEL_TIMEOUT",
        "MODEL_OUTPUT_INVALID",
        "QUOTE_NOT_FOUND",
        "RATE_LIMITED",
        "SERVICE_UNAVAILABLE",
      ]),
      message: z.string(),
      retryable: z.boolean(),
    })
    .optional(),
  meta: z.object({
    requestId: z.string().uuid(),
    provider: z.string().optional(),
    model: z.string().optional(),
    promptVersion: z.string().optional(),
    schemaVersion: z.string().optional(),
    durationMs: z.number().int().nonnegative().optional(),
  }),
});
export type APIResponse = z.infer<typeof APIResponseSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  modelConfigured: z.boolean(),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
