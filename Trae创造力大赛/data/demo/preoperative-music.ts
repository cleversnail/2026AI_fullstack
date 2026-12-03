/**
 * 预置静态案例 — 成人术前音乐干预降低焦虑
 * 
 * 所有字段已人工核验（status=confirmed, origin=demo），
 * 可在无模型服务的情况下完整走通审查流程。
 * 
 * 案例设计：
 * - 论文 01（Ding 2025）：完全可比，benefit
 * - 论文 02（关节置换高基线焦虑亚组）：条件可比，benefit（仅亚组）
 * - 论文 03（口腔门诊 + VAS-A 量表）：不可比（场景 + 量表不同）
 * - 论文 04（CABG + 时点含术后）：不可比（时点超出范围）
 * 
 * 预期审查结果：conditional（条件支持）
 */
import type {
  ClaimSpec,
  StudyRecord,
  OutcomeRecord,
  AuditResult,
} from "@shared/contracts/index.js";
import { auditEvidence } from "@shared/audit/index.js";

// ------------------------------------------------------------
// Claim — 成人手术患者术前音乐干预降低焦虑
// ------------------------------------------------------------
export const demoClaim: ClaimSpec = {
  id: "claim-demo-001",
  text: "成人手术患者在术前接受音乐干预，可降低焦虑评分。",
  population: "成人择期手术患者",
  intervention: "术前音乐干预",
  comparator: "常规照护或无音乐",
  outcome: "焦虑量表评分",
  timepoint: "术前至麻醉诱导前",
  effectDirection: "benefit",
  scopeStatus: "reviewable",
  createdAt: "2026-12-01T08:00:00.000Z",
};

// ------------------------------------------------------------
// Outcome 辅助：带原文锚定的结局
// ------------------------------------------------------------
function outcome(
  name: string,
  construct: string,
  measure: string,
  timepoint: string,
  direction: OutcomeRecord["direction"],
  page: number,
  quote: string
): OutcomeRecord {
  return {
    name,
    construct,
    measure,
    timepoint,
    direction,
    status: "confirmed",
    origin: "demo",
    quotes: [{ page, text: quote }],
  };
}

// ------------------------------------------------------------
// Study 01 — Ding et al. 2025 妇科择期手术
// 完全可比，benefit
// ------------------------------------------------------------
const study01: StudyRecord = {
  paperId: "paper-01",
  title: "Effect of music intervention on preoperative anxiety",
  doi: "10.0000/demo-01",
  design: {
    value: "RCT",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "This study was a randomized controlled trial." }],
  },
  sampleSize: {
    value: 95,
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 4, text: "A total of 95 women were analyzed." }],
  },
  population: {
    value: "成人妇科择期手术患者",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "Adult women undergoing elective gynecological surgery." }],
  },
  intervention: {
    value: "术前 30 分钟听舒缓音乐",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 4, text: "Participants listened to calming music 30 minutes preoperatively." }],
  },
  comparator: {
    value: "常规照护无音乐",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 4, text: "Control group received routine care without music." }],
  },
  outcomes: [
    outcome(
      "主要结局",
      "焦虑水平",
      "STAI-S 量表",
      "术前 30 分钟",
      "benefit",
      5,
      "Anxiety scores were lower in the music group before induction."
    ),
  ],
  qualityFlags: ["随机化"],
  limitations: {
    value: ["仅纳入女性患者"],
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 17, text: "Study limitation: only female participants." }],
  },
};

// ------------------------------------------------------------
// Study 02 — 关节置换高基线焦虑亚组
// 条件可比，benefit（仅亚组）
// ------------------------------------------------------------
const study02: StudyRecord = {
  paperId: "paper-02",
  title: "Personalized perioperative music listening",
  doi: "10.0000/demo-02",
  design: {
    value: "RCT",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 2, text: "Randomized controlled trial." }],
  },
  sampleSize: {
    value: 120,
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "120 patients undergoing joint replacement." }],
  },
  population: {
    value: "成人关节置换手术患者（高基线焦虑亚组）",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "Adults undergoing joint replacement, subgroup with high baseline anxiety." }],
  },
  intervention: {
    value: "术前个性化音乐干预",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 4, text: "Personalized music intervention before surgery." }],
  },
  comparator: {
    value: "常规照护",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 4, text: "Usual care control." }],
  },
  outcomes: [
    outcome(
      "主要结局",
      "焦虑水平",
      "STAI 量表",
      "术前",
      "benefit",
      5,
      "State anxiety decreased significantly in the music group preoperatively."
    ),
  ],
  qualityFlags: [],
  limitations: {
    value: ["仅高基线焦虑亚组显著", "关节置换场景"],
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 18, text: "Effect significant only in high baseline anxiety subgroup." }],
  },
};

// ------------------------------------------------------------
// Study 03 — 口腔门诊手术 + VAS-A 量表
// 不可比：场景不同（口腔门诊 vs 择期手术）+ 量表不同（VAS-A vs STAI）
// ------------------------------------------------------------
const study03: StudyRecord = {
  paperId: "paper-03",
  title: "Music and white noise during third molar surgery",
  doi: "10.0000/demo-03",
  design: {
    value: "RCT",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 1, text: "RCT of dental patients." }],
  },
  sampleSize: {
    value: 80,
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 2, text: "80 adult dental outpatients." }],
  },
  population: {
    value: "成人口腔门诊第三磨牙拔除患者",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 1, text: "Adult dental outpatients undergoing third molar extraction." }],
  },
  intervention: {
    value: "术中音乐 + 白噪音",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "Intraoperative music and white noise." }],
  },
  comparator: {
    value: "常规牙科门诊照护",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "Standard dental care." }],
  },
  outcomes: [
    outcome(
      "主要结局",
      "焦虑水平",
      "VAS-A 视觉模拟焦虑量表",
      "术中",
      "benefit",
      4,
      "VAS-A anxiety scores were lower during third molar surgery."
    ),
  ],
  qualityFlags: [],
  limitations: {
    value: ["口腔门诊场景", "使用 VAS-A 量表", "时点在术中"],
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 15, text: "Dental setting, VAS-A scale, measured intraoperatively." }],
  },
};

// ------------------------------------------------------------
// Study 04 — CABG 心脏手术 + 时点含术后
// 不可比：时点超出范围（含术后测量）
// ------------------------------------------------------------
const study04: StudyRecord = {
  paperId: "paper-04",
  title: "Traditional Iranian music before CABG",
  doi: "10.0000/demo-04",
  design: {
    value: "RCT",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 1, text: "Randomized study in cardiac surgery." }],
  },
  sampleSize: {
    value: 60,
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 2, text: "60 patients undergoing CABG." }],
  },
  population: {
    value: "成人心脏 CABG 手术患者",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 1, text: "Adults undergoing coronary artery bypass grafting." }],
  },
  intervention: {
    value: "术前传统伊朗音乐",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "Traditional Iranian music before surgery." }],
  },
  comparator: {
    value: "体外循环心脏手术常规流程",
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 3, text: "Standard cardiopulmonary bypass protocol." }],
  },
  outcomes: [
    outcome(
      "主要结局",
      "焦虑水平",
      "STAI 量表",
      "术前 + 术后 24 小时",
      "benefit",
      5,
      "Anxiety was measured before surgery and 24 hours after surgery."
    ),
  ],
  qualityFlags: [],
  limitations: {
    value: ["时点包含术后测量超出结论范围", "心脏手术场景较特殊"],
    status: "confirmed",
    origin: "demo",
    quotes: [{ page: 14, text: "Anxiety measured preoperatively and at 24h postoperatively." }],
  },
};

// ------------------------------------------------------------
// 组装 + 预跑审查
// ------------------------------------------------------------
export const demoStudies: StudyRecord[] = [study01, study02, study03, study04];

export const demoAuditResult: AuditResult = auditEvidence(demoClaim, demoStudies);

// 断言：案例设计预期结果是 conditional
// eslint-disable-next-line no-console
console.assert(
  demoAuditResult.status === "conditional",
  `预置案例预期 status="conditional"，实际得到 "${demoAuditResult.status}"`
);

export const demoCase = {
  claim: demoClaim,
  studies: demoStudies,
  auditResult: demoAuditResult,
};
