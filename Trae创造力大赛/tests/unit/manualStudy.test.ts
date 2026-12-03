import { describe, it, expect } from "vitest";
import { hasVerifiedKeyFields } from "@shared/contracts/index.js";
import {
  createManualStudy,
  type ManualStudyInput,
} from "../../src/services/manual/createStudy.js";

function makeInput(overrides: Partial<ManualStudyInput> = {}): ManualStudyInput {
  return {
    title: "人工补录研究",
    design: "RCT",
    sampleSize: "120",
    population: "成人择期手术患者",
    intervention: "术前音乐干预",
    comparator: "常规照护",
    outcomeName: "主要结局",
    construct: "焦虑水平",
    measure: "STAI-S",
    timepoint: "术前 30 分钟",
    direction: "benefit",
    ...overrides,
  };
}

describe("createManualStudy", () => {
  it("完整输入生成可直接参与审查的研究", () => {
    const result = createManualStudy(makeInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.study.paperId.startsWith("manual-")).toBe(true);
    expect(result.study.design.value).toBe("RCT");
    expect(result.study.sampleSize.value).toBe(120);
    expect(result.study.population.status).toBe("confirmed");
    expect(result.study.population.origin).toBe("manual");
    expect(result.study.population.quotes).toHaveLength(0);
    expect(result.study.outcomes[0]?.status).toBe("confirmed");
    expect(hasVerifiedKeyFields(result.study)).toBe(true);
  });

  it("缺少人群时拒绝保存", () => {
    const result = createManualStudy(makeInput({ population: "  " }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("人群"))).toBe(true);
  });

  it("方向不明时拒绝保存", () => {
    const result = createManualStudy(makeInput({ direction: "unclear" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("方向"))).toBe(true);
  });

  it("样本量必须为正整数", () => {
    const result = createManualStudy(makeInput({ sampleSize: "12.5" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("样本量"))).toBe(true);
  });

  it("样本量留空时标记为未报告", () => {
    const result = createManualStudy(makeInput({ sampleSize: "" }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.study.sampleSize.status).toBe("missing");
    expect(result.study.sampleSize.value).toBeNull();
  });
});
