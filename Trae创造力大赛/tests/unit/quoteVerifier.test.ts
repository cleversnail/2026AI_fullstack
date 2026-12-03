import { describe, it, expect } from "vitest";
import { verifyAllQuotes, normalizeText, looseText } from "../../server/services/quoteVerifier.js";
import type {
  APIRequest,
  EvidenceQuote,
  StudyRecord,
  VerificationStatus,
} from "@shared/contracts/index.js";

const PAGE_TEXT =
  "Methods: We conducted a randomized controlled trial in 120 adult surgical patients. " +
  "Participants received preoperative music intervention or usual care. " +
  "Anxiety was measured with the STAI scale before surgery. " +
  "All assays used single-\nstained slides. " +
  "Ｒesults: anxiety scores were lower in the music group.";

function quote(text: string, page = 1): EvidenceQuote {
  return { page, text };
}

function field<T>(
  value: T | null,
  quotes: EvidenceQuote[],
  status: VerificationStatus = "confirmed"
) {
  return { value, status, origin: "ai" as const, quotes };
}

function makeReq(): APIRequest {
  return {
    requestId: "11111111-1111-4111-8111-111111111111",
    claim: {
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
    },
    paper: {
      paperId: "paper-1",
      textHash: "a".repeat(64),
      coverage: "full",
      pages: [{ page: 1, text: PAGE_TEXT }],
    },
    schemaVersion: "1.0",
  };
}

function makeStudy(overrides: Partial<StudyRecord> = {}): StudyRecord {
  return {
    paperId: "paper-1",
    title: "Demo study",
    design: field("RCT", [quote("randomized controlled trial")]),
    sampleSize: field(120, [quote("120 adult surgical patients")]),
    population: field("adult surgical patients", [quote("adult surgical patients")]),
    intervention: field("preoperative music intervention", [
      quote("preoperative music intervention"),
    ]),
    comparator: field("usual care", [quote("usual care")]),
    outcomes: [
      {
        name: "anxiety",
        construct: "焦虑",
        measure: "STAI",
        timepoint: "术前",
        direction: "benefit",
        status: "confirmed",
        origin: "ai",
        quotes: [quote("Anxiety was measured with the STAI scale")],
      },
    ],
    qualityFlags: ["随机化"],
    limitations: field(["单中心"], [quote("Anxiety was measured with the STAI scale")]),
    ...overrides,
  };
}

describe("normalizeText", () => {
  it("全角字符归一为半角", () => {
    expect(normalizeText("Ｒesults：")).toBe("Results:");
  });

  it("连续空白归一，宽松形式去掉空白与连字符", () => {
    expect(normalizeText("single -   stained")).toBe("single - stained");
    expect(looseText("single -   stained")).toBe("singlestained");
  });
});

describe("verifyAllQuotes", () => {
  it("全角字符与断行连字符引用可通过校验", () => {
    const study = makeStudy({
      design: field("RCT", [quote("Ｒesults: anxiety scores were lower")]),
      population: field("adult surgical patients", [quote("single-stained slides")]),
    });

    const { study: out, warnings } = verifyAllQuotes(study, makeReq());

    expect(out.design.status).toBe("confirmed");
    expect(out.design.quotes).toHaveLength(1);
    expect(out.population.status).toBe("confirmed");
    expect(out.population.quotes).toHaveLength(1);
    expect(warnings).toHaveLength(0);
  });

  it("引用全部失效且有值时降级为待核验", () => {
    const study = makeStudy({
      population: field("adult surgical patients", [quote("这段原文并不存在")]),
    });

    const { study: out, warnings } = verifyAllQuotes(study, makeReq());

    expect(out.population.quotes).toHaveLength(0);
    expect(out.population.status).toBe("unverified");
    expect(out.population.value).toBe("adult surgical patients");
    expect(out.population.note).toContain("人工核对");
    expect(warnings.some((w) => w.includes("降级为待核验"))).toBe(true);
  });

  it("引用全部失效且无值时标记为未报告", () => {
    const study = makeStudy({
      sampleSize: field<number>(null, [quote("987 patients")]),
    });

    const { study: out } = verifyAllQuotes(study, makeReq());

    expect(out.sampleSize.quotes).toHaveLength(0);
    expect(out.sampleSize.status).toBe("missing");
  });

  it("部分引用失效时保留有效引用且不降级", () => {
    const study = makeStudy({
      intervention: field("preoperative music intervention", [
        quote("preoperative music intervention"),
        quote("这段原文并不存在"),
      ]),
    });

    const { study: out, warnings } = verifyAllQuotes(study, makeReq());

    expect(out.intervention.quotes).toHaveLength(1);
    expect(out.intervention.status).toBe("confirmed");
    expect(warnings).toHaveLength(1);
  });

  it("人工补录字段不参与校验", () => {
    const study = makeStudy({
      comparator: {
        value: "常规照护",
        status: "confirmed",
        origin: "manual",
        quotes: [quote("这段原文并不存在")],
      },
    });

    const { study: out, warnings } = verifyAllQuotes(study, makeReq());

    expect(out.comparator.quotes).toHaveLength(1);
    expect(out.comparator.status).toBe("confirmed");
    expect(warnings).toHaveLength(0);
  });

  it("结局引用有效时保持 confirmed", () => {
    const { study: out, warnings } = verifyAllQuotes(makeStudy(), makeReq());

    expect(out.outcomes[0]?.quotes).toHaveLength(1);
    expect(out.outcomes[0]?.status).toBe("confirmed");
    expect(warnings).toHaveLength(0);
  });

  it("结局引用全部失效时方向降级为待核验", () => {
    const base = makeStudy();
    const study = makeStudy({
      outcomes: [
        {
          ...base.outcomes[0]!,
          status: "confirmed",
          quotes: [quote("这段原文并不存在")],
        },
      ],
    });

    const { study: out, warnings } = verifyAllQuotes(study, makeReq());

    expect(out.outcomes[0]?.quotes).toHaveLength(0);
    expect(out.outcomes[0]?.status).toBe("unverified");
    expect(out.outcomes[0]?.note).toContain("人工核对");
    expect(warnings.some((w) => w.includes("结局"))).toBe(true);
  });

  it("方向不明且无有效引用 → 结局标为未报告", () => {
    const base = makeStudy();
    const study = makeStudy({
      outcomes: [
        {
          ...base.outcomes[0]!,
          direction: "unclear",
          status: "missing",
          quotes: [quote("这段原文并不存在")],
        },
      ],
    });

    const { study: out } = verifyAllQuotes(study, makeReq());

    expect(out.outcomes[0]?.status).toBe("missing");
    expect(out.outcomes[0]?.quotes).toHaveLength(0);
  });
});
