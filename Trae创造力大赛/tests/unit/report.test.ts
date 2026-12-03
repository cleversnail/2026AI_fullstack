import { describe, it, expect } from "vitest";
import { auditEvidence } from "@shared/audit/index.js";
import {
  demoAuditResult,
  demoClaim,
  demoStudies,
} from "../../data/demo/preoperative-music.js";
import { buildReportMarkdown } from "../../src/services/report/markdown.js";

function build(studies = demoStudies, audit = demoAuditResult): string {
  return buildReportMarkdown({
    claim: demoClaim,
    auditResult: audit,
    studies,
    generatedDate: "2026-12-02",
  });
}

describe("buildReportMarkdown", () => {
  it("完整呈现状态、不可比原因、引用、质量提示与边界声明", () => {
    const markdown = build();

    expect(markdown).toContain("审查状态：条件支持");
    expect(markdown).toContain("不可比与差异");
    expect(markdown).toContain("Music and white noise during third molar surgery");
    expect(markdown).not.toContain("paper-03");
    expect(markdown).toContain("证据清单（4 篇）");
    expect(markdown).toContain("p.5「Anxiety scores were lower");
    expect(markdown).toContain("质量提示：随机化");
    expect(markdown).toContain("研究局限：仅纳入女性患者");
    expect(markdown).toContain("audit-rules-v1");
    expect(markdown).toContain("不构成诊疗建议");
  });

  it("未确认字段会出现在缺失章节并阻断最终结论", () => {
    const first = demoStudies[0]!;
    const study = {
      ...first,
      population: { ...first.population, status: "unverified" as const },
    };
    const audit = auditEvidence(demoClaim, [study, demoStudies[1]!]);
    const markdown = build([study, demoStudies[1]!], audit);

    expect(audit.status).toBe("insufficient");
    expect(markdown).toContain("缺失与未确认字段");
    expect(markdown).toContain("尚未全部确认");
  });
});
