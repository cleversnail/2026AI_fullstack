import { Edit3, ChevronDown, ChevronUp } from "lucide-react";
import type { AppStore } from "../store/useAppStore.js";

export function HomePage({ store }: { store: AppStore }) {
  const {
    claim, auditResult, studies, papers, selectedCoveragePaper, showStatusHelp, showReviewSummary,
    setSelectedCoveragePaper, setShowStatusHelp, setShowReviewSummary, navigate,
  } = store;

  const comparableCount = auditResult.comparableStudyIds.length;
  const statusLabel = auditResult.status === "conditional" ? "条件支持"
    : auditResult.status === "supported" ? "支持"
    : auditResult.status === "conflicting" ? "存在冲突"
    : auditResult.status === "incomparable" ? "不可比较"
    : "证据不足";

  // 从 auditResult 动态生成审查摘要
  const reviewCopy = auditResult.reasons.length > 0
    ? auditResult.reasons.join(" ")
    : studies.length === 0
      ? "尚未导入研究。请先添加论文并填写结论范围。"
      : "正在等待足够的研究数据以生成审查结论。";

  const statusExplanation = auditResult.status === "conditional"
    ? "现有证据仅支持特定人群与场景，外推范围受研究差异限制。"
    : auditResult.status === "supported"
      ? "现有研究方向一致，但仍需关注研究质量和外推范围。"
      : auditResult.status === "conflicting"
        ? "不同研究对同一问题给出了方向相反的结论，需要进一步分析原因。"
        : auditResult.status === "incomparable"
          ? "研究之间在人群、干预或结局指标上差异过大，无法直接比较。"
          : "当前证据不足以支持或反驳该结论，需要更多高质量研究。";

  return (
    <>
      <p className="boundary-note">
        科研阅读辅助，不构成诊疗建议；未报告字段不作推断。
      </p>

      {/* 结论 + 状态 */}
      <div className="claim-block">
        <h1 className="claim">{claim.text || "尚未填写研究结论"}</h1>
        <button
          className="evidence-grade"
          type="button"
          onClick={() => setShowStatusHelp(!showStatusHelp)}
          aria-expanded={showStatusHelp}
        >
          <span className="grade-dot" aria-hidden />
          <span>{statusLabel}</span>
          <span className="grade-info" aria-hidden>i</span>
        </button>
        {showStatusHelp && (
          <p className="status-explanation">{statusExplanation}</p>
        )}
      </div>

      {/* 结论范围 */}
      <section className="home-section tint-block tint-scope">
        <div className="section-head">
          <h2 className="section-title">结论范围</h2>
          <button className="text-button section-link" type="button" onClick={() => navigate("edit")}>
            <Edit3 size={16} />编辑
          </button>
        </div>
        <div className="fields-grid">
          {[
            { key: "population", label: "人群" },
            { key: "intervention", label: "干预" },
            { key: "comparator", label: "对照" },
            { key: "outcome", label: "结局" },
            { key: "timepoint", label: "时点", wide: true },
          ].map((f) => (
            <div key={f.key} className={`field-pair ${f.wide ? "field-pair-wide" : ""}`}>
              <span>{f.label}</span>
              <strong>{claim[f.key as keyof typeof claim] as string || "未填写"}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* 证据分布 */}
      <section className="coverage-module tint-block tint-evidence" aria-label="证据分布">
        <div className="coverage-head">
          <div>
            <h2>证据分布</h2>
            <p>
              {papers.length} 篇研究
              {papers.some(p => p.demo) && <em> · 含演示数据</em>}
            </p>
          </div>
          <button className="text-button" type="button" onClick={() => navigate("compare")}>
            批量比对
          </button>
        </div>
        {papers.length === 0 ? (
          <p className="body-copy" style={{ padding: "16px 0", color: "var(--ink-muted)" }}>
            暂无研究。请前往"论文"标签导入 PDF 或加载演示案例。
          </p>
        ) : (
          <>
            <div className="coverage-track" role="group" aria-label="选择一篇研究">
              {papers.map((p, index) => {
                const comparable = auditResult.comparableStudyIds.includes(studies[index]?.paperId ?? "");
                const selected = selectedCoveragePaper === index;
                return (
                  <button
                    key={p.id}
                    className={`coverage-segment ${comparable ? "is-comparable" : "is-excluded"} ${selected ? "is-selected" : ""}`}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`研究 ${p.id}，${comparable ? "可比" : "不可比"}`}
                    onClick={() => setSelectedCoveragePaper(index)}
                  >
                    {p.id}
                  </button>
                );
              })}
            </div>
            <div className="coverage-legend">
              <span><i className="legend-dot comparable" />可比研究（{comparableCount}篇）</span>
              <span><i className="legend-dot excluded" />不可比研究（{papers.length - comparableCount}篇）</span>
            </div>
          </>
        )}
        <button
          className="button button-primary primary-action"
          type="button"
          onClick={() => navigate("compare")}
          disabled={papers.length === 0}
        >
          查看证据对比
        </button>
      </section>

      {/* 当前审查 */}
      <section className="review-module tint-block tint-review">
        <div className="section-head">
          <h2 className="section-title">当前审查</h2>
          <button className="text-button section-link" type="button" onClick={() => navigate("review")}>
            <Edit3 size={16} />查看审查理由
          </button>
        </div>
        <div className="review-summary-wrap">
          <p className={`review-copy ${showReviewSummary ? "is-expanded" : ""}`}>{reviewCopy}</p>
          <button
            className="expand-review"
            type="button"
            onClick={() => setShowReviewSummary(!showReviewSummary)}
            aria-expanded={showReviewSummary}
          >
            {showReviewSummary ? (
              <>收起<ChevronUp size={14} /></>
            ) : (
              <>展开<ChevronDown size={14} /></>
            )}
          </button>
        </div>
      </section>
    </>
  );
}
