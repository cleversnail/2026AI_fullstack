import { hasVerifiedKeyFields } from "../contracts/index.js";
import type {
  AuditResult,
  ClaimSpec,
  StudyRecord,
  OutcomeRecord,
  EffectDirection,
} from "../contracts/index.js";

/**
 * 确定性审查引擎 — 纯函数，无 I/O、无日期、无随机数。
 * 只读取已确认关键字段的 StudyRecord[] 和 ClaimSpec。
 *
 * 判定优先级（高 → 低）：
 * 1. 任一研究关键字段未确认 → insufficient
 * 2. 合格 RCT < 2 篇 → insufficient
 * 3. 完全可比研究 < 2 篇 → incomparable
 * 4. 研究间方向相反，或方向与结论相反 → conflicting
 * 5. 方向一致但覆盖不全 / 部分可比 / 含无差异 → conditional
 * 6. 全部完全可比且方向与结论一致 → supported
 */
export function auditEvidence(
  claim: ClaimSpec,
  studies: StudyRecord[],
  _rulesVersion: "audit-rules-v1" = "audit-rules-v1"
): AuditResult {
  const result: AuditResult = {
    status: "insufficient",
    reasons: [],
    comparableStudyIds: [],
    conflictingPairs: [],
    mismatches: [],
    missingFields: [],
    reviewQuestions: [],
    rulesVersion: "audit-rules-v1",
  };

  // Step 1: 任一研究存在未确认关键字段 → 不输出最终结论
  const unverified = studies.filter((s) => !hasVerifiedKeyFields(s));

  if (unverified.length > 0) {
    result.missingFields.push(
      ...unverified.map(
        (s) =>
          `论文 ${s.paperId} 存在未确认的关键字段（设计/人群/干预/对照/结局方向）`
      )
    );
    result.reasons.push(
      `${unverified.length} 篇研究的关键字段尚未全部确认，暂不输出最终审查结论`
    );
    result.reviewQuestions.push(
      "请在论文详情中逐项确认研究设计、样本量、人群、干预、对照与结局方向（含原文引用）后再审查"
    );
    return result;
  }

  const verifiedRCTs = studies.filter((s) => s.design.value === "RCT");

  if (verifiedRCTs.length < 2) {
    result.status = "insufficient";
    result.reasons.push(
      `合格的完整 RCT 研究仅 ${verifiedRCTs.length} 篇，需要至少 2 篇`
    );
    result.reviewQuestions.push("当前证据量不足，考虑补充符合条件的 RCT");
    return result;
  }

  // Step 2: 逐篇评估可比性（人群 / 干预 / 对照 / 结局构念 / 时点）
  const assessments = verifiedRCTs.map((s) => assessStudy(s, claim));
  const fullyComparable = assessments.filter((a) => a.level === "fully");
  const partiallyComparable = assessments.filter((a) => a.level === "partial");

  result.comparableStudyIds = fullyComparable.map((a) => a.study.paperId);

  for (const a of assessments) {
    if (a.reasons.length === 0) continue;
    const prefix = a.level === "none" ? "不可比" : "条件可比";
    result.mismatches.push(
      `${a.study.paperId} (${prefix}): ${a.reasons.join("; ")}`
    );
  }

  if (fullyComparable.length < 2) {
    result.status = "incomparable";
    result.reasons.push(
      `仅 ${fullyComparable.length} 篇研究与结论完全可比，缺乏共同口径`
    );
    result.reviewQuestions.push(
      "考虑收窄结论范围（如特定亚组、明确结局量表、限定时点）"
    );
    return result;
  }

  // Step 3: 方向对齐 — 先看研究之间，再看研究对结论
  const directions = fullyComparable.map((a) => ({
    paperId: a.study.paperId,
    direction: a.matchedOutcome!.direction,
  }));

  const pairs = findOppositeDirectionPairs(directions);
  if (pairs.length > 0) {
    result.status = "conflicting";
    result.conflictingPairs = pairs;
    result.reasons.push(`存在 ${pairs.length} 对方向相反的可比研究`);
    result.reviewQuestions.push(
      "冲突可能源于研究人群亚型、干预剂量或结局定义的差异，建议逐一核对"
    );
    return result;
  }

  const allNoDifference = directions.every(
    (d) => d.direction === "no_difference"
  );

  if (allNoDifference && claim.effectDirection !== "no_difference") {
    result.status = "conflicting";
    result.reasons.push(
      "完全可比研究一致报告无差异，与结论声称的效应方向不一致"
    );
    result.reviewQuestions.push(
      "证据未显示该效应，建议核对结论表述或补充更敏感的研究结局"
    );
    return result;
  }

  const opposite = directions.filter((d) =>
    isOpposite(d.direction, claim.effectDirection)
  );
  const agreesWithClaim = directions.filter(
    (d) => d.direction === claim.effectDirection
  );
  const neutral = directions.filter((d) => d.direction === "no_difference");

  if (opposite.length > 0) {
    result.status = "conflicting";
    result.reasons.push(
      agreesWithClaim.length === 0
        ? `完全可比研究的方向均与结论相反（结论: ${directionLabel(
            claim.effectDirection
          )}）`
        : `${opposite.length} 篇完全可比研究与结论方向相反`
    );
    result.reviewQuestions.push(
      "请核对结论的效应方向，并确认相反结果是否来自人群、剂量或结局定义差异"
    );
    return result;
  }

  if (
    neutral.length > 0 ||
    partiallyComparable.length > 0 ||
    fullyComparable.length < verifiedRCTs.length
  ) {
    result.status = "conditional";
    result.reasons.push(
      `方向一致，但仅 ${fullyComparable.length}/${verifiedRCTs.length} 篇研究完全可比`
    );
    for (const a of partiallyComparable) {
      result.reviewQuestions.push(
        `论文 ${a.study.paperId} 提示 "${a.reasons.join(
          "、"
        )}" 条件下结论可能不同`
      );
    }
    if (neutral.length > 0) {
      result.reviewQuestions.push(
        `${neutral.length} 篇完全可比研究报告无差异，结论可能只在部分人群或场景成立`
      );
    }
    return result;
  }

  result.status = "supported";
  result.reasons.push(
    `${fullyComparable.length} 篇完全可比研究方向一致，支持结论`
  );
  return result;
}

// ============================================================
// 可比性评估
// ============================================================

type ComparabilityLevel = "fully" | "partial" | "none";

const LEVEL_RANK: Record<ComparabilityLevel, number> = {
  fully: 0,
  partial: 1,
  none: 2,
};

interface StudyAssessment {
  study: StudyRecord;
  level: ComparabilityLevel;
  reasons: string[];
  /** 与结论结局最匹配的结局；仅用于方向裁定 */
  matchedOutcome: OutcomeRecord | null;
}

interface OutcomeMatch {
  outcome: OutcomeRecord | null;
  level: ComparabilityLevel;
  reason?: string;
}

function assessStudy(study: StudyRecord, claim: ClaimSpec): StudyAssessment {
  const reasons: string[] = [];
  let level: ComparabilityLevel = "fully";

  const degrade = (next: ComparabilityLevel) => {
    if (LEVEL_RANK[next] > LEVEL_RANK[level]) level = next;
  };

  const popMatch = textOverlap(study.population.value ?? "", claim.population);
  if (popMatch === "none") {
    reasons.push(`人群不匹配（研究: "${study.population.value}"）`);
    degrade("none");
  } else if (popMatch === "partial") {
    reasons.push("人群部分重叠，可能是亚组");
    degrade("partial");
  }

  const intMatch = textOverlap(
    study.intervention.value ?? "",
    claim.intervention
  );
  if (intMatch === "none") {
    reasons.push(`干预不匹配（研究: "${study.intervention.value}"）`);
    degrade("none");
  } else if (intMatch === "partial") {
    reasons.push("干预强度或方式有差异");
    degrade("partial");
  }

  const compMatch = textOverlap(study.comparator.value ?? "", claim.comparator);
  if (compMatch === "none") {
    reasons.push(`对照条件无法映射（研究: "${study.comparator.value}"）`);
    degrade("partial");
  }

  // 结局构念 / 量表
  const outcomeMatch = matchOutcome(study.outcomes, claim.outcome);
  if (outcomeMatch.reason) reasons.push(outcomeMatch.reason);
  degrade(outcomeMatch.level);

  const matchedOutcome = outcomeMatch.outcome;

  // 目标结局必须已确认，否则不能作为方向依据
  if (matchedOutcome && matchedOutcome.status !== "confirmed") {
    reasons.push(`结局「${matchedOutcome.name}」尚未确认`);
    degrade("partial");
  }

  if (matchedOutcome && matchedOutcome.direction === "unclear") {
    reasons.push(`结局「${matchedOutcome.name}」未报告明确方向`);
    degrade("partial");
  }

  // 时点窗口
  if (matchedOutcome) {
    const tp = compareTimepoint(claim.timepoint, matchedOutcome.timepoint);
    if (tp.reason) reasons.push(tp.reason);
    degrade(tp.level);
  }

  return { study, level, reasons, matchedOutcome };
}

/** 结论未点名量表时，任何同构念量表都视为可接受 */
const NAMED_SCALE = /[A-Za-z]{2,}/;
const OUTCOME_GENERIC_WORDS =
  /(水平|评分|得分|分数|量表|指标|程度|变化值?|平均分|scores?|scale|level|measures?)/gi;

function stripGenericOutcomeText(s: string): string {
  return normalize(s.replace(OUTCOME_GENERIC_WORDS, ""));
}

function matchOutcome(
  outcomes: OutcomeRecord[],
  claimOutcome: string
): OutcomeMatch {
  const claimConstruct = stripGenericOutcomeText(claimOutcome);
  const claimNamesScale = NAMED_SCALE.test(claimOutcome);

  let best: OutcomeMatch | null = null;
  let bestScore = -1;

  for (const o of outcomes) {
    const measureMatch = claimNamesScale
      ? textOverlap(claimOutcome, o.measure)
      : "none";

    let constructMatch = textOverlap(
      claimConstruct,
      stripGenericOutcomeText(o.construct)
    );

    // 结论可能直接用具体量表名指代结局（如 "STAI-S 评分"）
    if (claimNamesScale && constructMatch === "none" && measureMatch !== "none") {
      constructMatch = measureMatch;
    }

    if (constructMatch === "none") continue;

    let level: ComparabilityLevel = constructMatch === "full" ? "fully" : "partial";
    let reason: string | undefined;

    if (constructMatch === "partial") {
      reason = `结局构念仅部分对应（研究: "${o.construct}"）`;
    }

    // 结论点名了具体量表时，量表不一致只能算部分可比
    if (claimNamesScale && measureMatch === "none") {
      level = "partial";
      reason = `量表不一致（研究: "${o.measure}"）`;
    }

    const score = level === "fully" ? 2 : 1;
    if (score > bestScore) {
      bestScore = score;
      best = { outcome: o, level, ...(reason ? { reason } : {}) };
    }
  }

  if (!best) {
    return {
      outcome: null,
      level: "none",
      reason: `未找到与结论结局「${claimOutcome}」对应的报告结局`,
    };
  }
  return best;
}

type TimePhase = "preop" | "intraop" | "postop";

const TIME_PHASE_LABEL: Record<TimePhase, string> = {
  preop: "术前",
  intraop: "术中",
  postop: "术后",
};

const TIME_PHASE_PATTERNS: Array<[TimePhase, RegExp]> = [
  ["preop", /(术前|麻醉诱导前|手术前|preoperative|pre-op|before surgery)/i],
  ["intraop", /(术中|手术中|intraoperative|intra-op|during surgery)/i],
  ["postop", /(术后|手术后|postoperative|post-op|after surgery)/i],
];

function parseTimePhases(raw: string): Set<TimePhase> {
  const phases = new Set<TimePhase>();
  for (const [phase, pattern] of TIME_PHASE_PATTERNS) {
    if (pattern.test(raw)) phases.add(phase);
  }
  return phases;
}

/** 时点比较：结论覆盖的时相必须包含研究的全部时相，超出即降级 */
function compareTimepoint(
  claimTimepoint: string,
  studyTimepoint: string
): { level: ComparabilityLevel; reason?: string } {
  const claimPhases = parseTimePhases(claimTimepoint);
  const studyPhases = parseTimePhases(studyTimepoint);

  if (claimPhases.size === 0 || studyPhases.size === 0) {
    const overlap = textOverlap(claimTimepoint, studyTimepoint);
    if (overlap === "full") return { level: "fully" };
    return {
      level: "partial",
      reason: `时点「${studyTimepoint}」无法自动对齐，需人工核对`,
    };
  }

  const shared = [...studyPhases].filter((p) => claimPhases.has(p));
  if (shared.length === 0) {
    return {
      level: "none",
      reason: `时点超出结论范围（研究: "${studyTimepoint}"）`,
    };
  }

  const extra = [...studyPhases].filter((p) => !claimPhases.has(p));
  if (extra.length > 0) {
    return {
      level: "partial",
      reason: `研究时点包含结论范围外的测量（${extra
        .map((p) => TIME_PHASE_LABEL[p])
        .join("、")}）`,
    };
  }

  return { level: "fully" };
}

// ============================================================
// 文本与方向辅助
// ============================================================

function isOpposite(
  direction: EffectDirection,
  claimDirection: EffectDirection
): boolean {
  if (claimDirection === "no_difference") {
    return direction === "benefit" || direction === "harm";
  }
  return (
    (direction === "benefit" && claimDirection === "harm") ||
    (direction === "harm" && claimDirection === "benefit")
  );
}

function directionLabel(direction: EffectDirection): string {
  switch (direction) {
    case "benefit":
      return "有利";
    case "harm":
      return "有害";
    case "no_difference":
      return "无差异";
    default:
      return "不明";
  }
}

function textOverlap(
  a: string,
  b: string
): "full" | "partial" | "none" {
  const A = normalize(a);
  const B = normalize(b);
  if (!A || !B) return "none";
  if (A === B) return "full";
  if (A.includes(B) || B.includes(A)) return "full";

  // 较小集合覆盖率：短字符串有多少比例的字符出现在长字符串中
  const setA = new Set([...A]);
  const setB = new Set([...B]);
  const intersection = [...setA].filter((c) => setB.has(c));
  const minSize = Math.min(setA.size, setB.size);
  const coverage = intersection.length / minSize;

  if (coverage >= 0.65) return "full";
  if (coverage >= 0.35) return "partial";
  return "none";
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s\u3000]+/g, "") // 完全去空白
    .replace(/[，。！？；：、""'"（）()【】\[\]—–-]+/g, "")
    .trim();
}

function findOppositeDirectionPairs(
  items: Array<{ paperId: string; direction: EffectDirection }>
): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  const n = items.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = items[i]!;
      const b = items[j]!;
      if (
        (a.direction === "benefit" && b.direction === "harm") ||
        (a.direction === "harm" && b.direction === "benefit")
      ) {
        pairs.push([a.paperId, b.paperId]);
      }
    }
  }
  return pairs;
}
