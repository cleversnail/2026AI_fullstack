import { describe, it, expect } from "vitest";
import { auditEvidence } from "@shared/audit/index.js";
import type {
  ClaimSpec,
  StudyRecord,
  EffectDirection,
} from "@shared/contracts/index.js";

function makeClaim(overrides: Partial<ClaimSpec> = {}): ClaimSpec {
  return {
    id: "claim-1",
    text: "成人手术患者术前接受音乐干预可以降低焦虑",
    population: "成人手术患者",
    intervention: "术前音乐干预",
    comparator: "常规照护",
    outcome: "焦虑量表评分",
    timepoint: "术前",
    effectDirection: "benefit",
    scopeStatus: "reviewable",
    createdAt: new Date("2026-12-01").toISOString(),
    ...overrides,
  };
}

function makeStudy(opts: {
  paperId: string;
  population?: string;
  intervention?: string;
  comparator?: string;
  outcomeDirection?: EffectDirection;
  outcomeConstruct?: string;
  outcomeTimepoint?: string;
  outcomeStatus?: "confirmed" | "unverified" | "missing";
  status?: "confirmed" | "unverified" | "missing";
  design?: "RCT" | "other";
}): StudyRecord {
  const {
    paperId,
    population = "成人手术患者",
    intervention = "术前音乐干预",
    comparator = "常规照护",
    outcomeDirection = "benefit",
    outcomeConstruct = "焦虑水平",
    outcomeTimepoint = "术前 1 小时",
    outcomeStatus = "confirmed",
    status = "confirmed",
    design = "RCT",
  } = opts;

  return {
    paperId,
    title: `测试论文 ${paperId}`,
    doi: `10.0000/test-${paperId}`,
    design: { value: design, status, origin: "demo", quotes: [] },
    sampleSize: { value: 100, status: "confirmed", origin: "demo", quotes: [] },
    population: { value: population, status, origin: "demo", quotes: [] },
    intervention: { value: intervention, status, origin: "demo", quotes: [] },
    comparator: { value: comparator, status, origin: "demo", quotes: [] },
    outcomes: [
      {
        name: "主要结局",
        construct: outcomeConstruct,
        measure: "STAI 量表评分",
        timepoint: outcomeTimepoint,
        direction: outcomeDirection,
        status: outcomeStatus,
        origin: "demo",
        quotes:
          outcomeStatus === "confirmed"
            ? [{ page: 1, text: `${outcomeConstruct} was measured.` }]
            : [],
      },
    ],
    qualityFlags: [],
    limitations: { value: [], status: "confirmed", origin: "demo", quotes: [] },
  };
}

describe("auditEvidence — 确定性审查引擎", () => {
  describe("insufficient（证据不足）", () => {
    it("0 篇 → insufficient", () => {
      const r = auditEvidence(makeClaim(), []);
      expect(r.status).toBe("insufficient");
    });

    it("1 篇 → insufficient", () => {
      const r = auditEvidence(makeClaim(), [makeStudy({ paperId: "p1" })]);
      expect(r.status).toBe("insufficient");
    });

    it("有关键字段未确认 → insufficient + missingFields", () => {
      const s1 = makeStudy({ paperId: "p1" });
      s1.population.status = "unverified";
      const s2 = makeStudy({ paperId: "p2" });
      const r = auditEvidence(makeClaim(), [s1, s2]);
      expect(r.missingFields.length).toBeGreaterThan(0);
    });
  });

  describe("supported（支持）", () => {
    it("2 篇完全可比 benefit → supported", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeDirection: "benefit" }),
        makeStudy({ paperId: "p2", outcomeDirection: "benefit" }),
      ]);
      expect(r.status).toBe("supported");
      expect(r.comparableStudyIds).toHaveLength(2);
    });
  });

  describe("conflicting（存在冲突）", () => {
    it("benefit vs harm → conflicting", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeDirection: "benefit" }),
        makeStudy({ paperId: "p2", outcomeDirection: "harm" }),
      ]);
      expect(r.status).toBe("conflicting");
      expect(r.conflictingPairs.length).toBeGreaterThan(0);
    });

    it("neutral 不算冲突", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeDirection: "benefit" }),
        makeStudy({ paperId: "p2", outcomeDirection: "no_difference" }),
      ]);
      expect(r.status).not.toBe("conflicting");
    });
  });

  describe("incomparable（不可比较）", () => {
    it("人群完全不匹配 → incomparable", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", population: "儿科患者完全不相关" }),
        makeStudy({ paperId: "p2", population: "另一完全不同群体" }),
      ]);
      expect(r.status).toBe("incomparable");
    });
  });

  describe("边界", () => {
    it("非 RCT 不计入合格样本", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", design: "other" }),
        makeStudy({ paperId: "p2", design: "other" }),
      ]);
      expect(r.status).toBe("insufficient");
    });

    it("unclear 方向的研究无法形成共同口径", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeDirection: "unclear" }),
        makeStudy({ paperId: "p2", outcomeDirection: "no_difference" }),
      ]);
      expect(r.status).not.toBe("supported");
    });
  });

  describe("结局与确认状态", () => {
    it("结局未确认 → insufficient，且不输出最终结论", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeStatus: "unverified" }),
        makeStudy({ paperId: "p2", outcomeStatus: "unverified" }),
      ]);
      expect(r.status).toBe("insufficient");
      expect(r.missingFields.length).toBeGreaterThan(0);
    });

    it("结局构念与结论不同 → 不能 supported", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeConstruct: "疼痛程度" }),
        makeStudy({ paperId: "p2", outcomeConstruct: "疼痛程度" }),
      ]);
      expect(r.status).not.toBe("supported");
      expect(r.mismatches.some((m) => m.includes("结局"))).toBe(true);
    });

    it("时点超出结论范围 → incomparable", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeTimepoint: "术后 24 小时" }),
        makeStudy({ paperId: "p2", outcomeTimepoint: "术后 24 小时" }),
      ]);
      expect(r.status).toBe("incomparable");
      expect(r.mismatches.some((m) => m.includes("时点"))).toBe(true);
    });

    it("结论用量表名指代结局时仍可匹配", () => {
      const r = auditEvidence(makeClaim({ outcome: "STAI-S 评分" }), [
        makeStudy({ paperId: "p1" }),
        makeStudy({ paperId: "p2" }),
      ]);
      expect(r.status).toBe("supported");
    });

    it("结论点名不同量表 → 不可比", () => {
      const r = auditEvidence(makeClaim({ outcome: "HAMA 评分" }), [
        makeStudy({ paperId: "p1" }),
        makeStudy({ paperId: "p2" }),
      ]);
      expect(r.status).not.toBe("supported");
    });

    it("时点只部分覆盖 → conditional，不能 supported", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeTimepoint: "术前 1 小时" }),
        makeStudy({ paperId: "p2", outcomeTimepoint: "术前 30 分钟" }),
        makeStudy({ paperId: "p3", outcomeTimepoint: "术前 + 术后 24 小时" }),
      ]);
      expect(r.status).toBe("conditional");
    });
  });

  describe("结论效应方向对齐", () => {
    it("结论 benefit，研究一致 harm → conflicting", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeDirection: "harm" }),
        makeStudy({ paperId: "p2", outcomeDirection: "harm" }),
      ]);
      expect(r.status).toBe("conflicting");
      expect(r.reasons.some((x) => x.includes("与结论相反"))).toBe(true);
    });

    it("结论 harm，研究一致 benefit → conflicting", () => {
      const r = auditEvidence(makeClaim({ effectDirection: "harm" }), [
        makeStudy({ paperId: "p1", outcomeDirection: "benefit" }),
        makeStudy({ paperId: "p2", outcomeDirection: "benefit" }),
      ]);
      expect(r.status).toBe("conflicting");
    });

    it("结论 benefit，研究一致无差异 → conflicting", () => {
      const r = auditEvidence(makeClaim(), [
        makeStudy({ paperId: "p1", outcomeDirection: "no_difference" }),
        makeStudy({ paperId: "p2", outcomeDirection: "no_difference" }),
      ]);
      expect(r.status).toBe("conflicting");
    });

    it("方向与结论一致且完全可比 → supported", () => {
      const r = auditEvidence(makeClaim({ effectDirection: "harm" }), [
        makeStudy({ paperId: "p1", outcomeDirection: "harm" }),
        makeStudy({ paperId: "p2", outcomeDirection: "harm" }),
      ]);
      expect(r.status).toBe("supported");
    });
  });
});
