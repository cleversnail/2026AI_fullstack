/**
 * 人工补录 — 把用户输入组装成可参与确定性审查的 StudyRecord。
 *
 * 人工录入的字段视为用户已确认（status=confirmed, origin=manual），
 * 但不带原文引用，UI 与报告中必须显示为“人工”来源。
 */
import type { EffectDirection, StudyRecord } from "@shared/contracts/index.js";

export interface ManualStudyInput {
  title: string;
  design: "RCT" | "other";
  sampleSize: string;
  population: string;
  intervention: string;
  comparator: string;
  outcomeName: string;
  construct: string;
  measure: string;
  timepoint: string;
  direction: EffectDirection;
}

export type ManualStudyResult =
  | { ok: true; study: StudyRecord }
  | { ok: false; errors: string[] };

export function createManualStudy(input: ManualStudyInput): ManualStudyResult {
  const errors: string[] = [];

  const required: Array<[keyof ManualStudyInput, string]> = [
    ["population", "人群"],
    ["intervention", "干预"],
    ["comparator", "对照"],
    ["construct", "结局构念"],
    ["measure", "量表或指标"],
    ["timepoint", "测量时点"],
  ];

  for (const [key, label] of required) {
    if (String(input[key]).trim() === "") {
      errors.push(`请填写${label}`);
    }
  }

  if (input.direction === "unclear") {
    errors.push("请选择明确的效应方向");
  }

  let sampleSize: number | null = null;
  if (input.sampleSize.trim() !== "") {
    const n = Number(input.sampleSize);
    if (!Number.isInteger(n) || n <= 0) {
      errors.push("样本量必须是正整数");
    } else {
      sampleSize = n;
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  const textField = (value: string) => ({
    value: value.trim(),
    status: "confirmed" as const,
    origin: "manual" as const,
    quotes: [],
  });

  const study: StudyRecord = {
    paperId: `manual-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`,
    title: input.title.trim() || "人工补录研究",
    design: {
      value: input.design,
      status: "confirmed",
      origin: "manual",
      quotes: [],
    },
    sampleSize: {
      value: sampleSize,
      status: sampleSize === null ? "missing" : "confirmed",
      origin: "manual",
      quotes: [],
    },
    population: textField(input.population),
    intervention: textField(input.intervention),
    comparator: textField(input.comparator),
    outcomes: [
      {
        name: input.outcomeName.trim() || "主要结局",
        construct: input.construct.trim(),
        measure: input.measure.trim(),
        timepoint: input.timepoint.trim(),
        direction: input.direction,
        status: "confirmed",
        origin: "manual",
        quotes: [],
      },
    ],
    qualityFlags: [],
    limitations: {
      value: [],
      status: "missing",
      origin: "manual",
      quotes: [],
    },
  };

  return { ok: true, study };
}
