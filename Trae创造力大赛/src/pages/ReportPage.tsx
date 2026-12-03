import { useState } from "react";
import type { AppStore } from "../store/useAppStore.js";
import { StatusBadge } from "../app/App.js";
import {
  buildReportMarkdown,
  collectStudyQuotes,
  humanizeStudyIds,
  outcomeSummary,
  studySource,
} from "../services/report/markdown.js";

export function ReportPage({ store }: { store: AppStore }) {
  const { claim, studies, auditResult, showToast } = store;
  const [copied, setCopied] = useState(false);

  const statusKind: "confirmed" | "pending" | "conflict" | "neutral" | "missing" =
    auditResult.status === "supported" ? "confirmed"
    : auditResult.status === "conditional" ? "pending"
    : auditResult.status === "conflicting" ? "conflict"
    : auditResult.status === "incomparable" ? "neutral"
    : "missing";

  const statusLabel = auditResult.status === "conditional" ? "条件支持"
    : auditResult.status === "supported" ? "支持"
    : auditResult.status === "conflicting" ? "存在冲突"
    : auditResult.status === "incomparable" ? "不可比较"
    : "证据不足";

  const today = new Date().toISOString().slice(0, 10);
  const humanize = (text: string) => humanizeStudyIds(text, studies);

  const buildMarkdown = () =>
    buildReportMarkdown({
      claim,
      auditResult,
      studies,
      generatedDate: today,
    });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      showToast("Markdown 已复制");
    } catch {
      showToast("无法访问剪贴板，可使用下载 .md 保存报告");
    }
  };

  const handleDownload = () => {
    const blob = new Blob([buildMarkdown()], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "evidence-review-memo.md";
    a.click();
    URL.revokeObjectURL(url);
    showToast("审查备忘已下载");
  };

  return (
    <>
      <article className="report">
        <header className="report-header">
          <p className="report-kicker">证衡 · 给一句医学结论做“证据体检”</p>
          <h1>证据审查备忘</h1>
          <p className="report-date">生成日期：{today}</p>
          <p className="report-date">
            科研阅读辅助，不构成诊疗建议；未报告字段不作推断。
          </p>
        </header>

        <section className="report-section tint-block tint-scope">
          <h2>研究结论</h2>
          <p className="report-claim">{claim.text || "未填写"}</p>
          <p className="report-cell-meta">
            人群：{claim.population || "未填写"} · 干预：
            {claim.intervention || "未填写"} · 对照：
            {claim.comparator || "未填写"}
          </p>
          <p className="report-cell-meta">
            结局：{claim.outcome || "未填写"} · 时点：
            {claim.timepoint || "未填写"}
          </p>
        </section>

        <section className="report-section tint-block tint-review">
          <h2>审查状态</h2>
          <p><StatusBadge kind={statusKind} label={statusLabel} /></p>
          {auditResult.reasons.length > 0 ? (
            <ul className="report-list">
              {auditResult.reasons.map((reason, index) => (
                <li key={index}>{humanize(reason)}</li>
              ))}
            </ul>
          ) : (
            <p className="body-copy">暂无审查理由。</p>
          )}
        </section>

        {auditResult.mismatches.length > 0 && (
          <section className="report-section tint-block tint-scope">
            <h2>不可比与差异</h2>
            <ul className="report-list">
              {auditResult.mismatches.map((mismatch, index) => (
                <li key={index}>{humanize(mismatch)}</li>
              ))}
            </ul>
          </section>
        )}

        {auditResult.missingFields.length > 0 && (
          <section className="report-section tint-block tint-review">
            <h2>缺失与未确认字段</h2>
            <ul className="report-list">
              {auditResult.missingFields.map((field, index) => (
                <li key={index}>{humanize(field)}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="report-section tint-block tint-evidence">
          <h2>证据概览</h2>
          {studies.length === 0 ? (
            <p className="body-copy">暂无研究数据。</p>
          ) : (
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr><th>研究</th><th>结局与时点</th></tr>
                </thead>
                <tbody>
                  {studies.map((study, index) => (
                    <tr key={study.paperId}>
                      <td>
                        {study.title ?? `研究 ${index + 1}`}
                        <span className="report-cell-meta">
                          {studySource(study)} ·{" "}
                          {study.design.value === "RCT" ? "RCT" : "其他设计"}
                          {study.sampleSize.value !== null
                            ? ` · n=${study.sampleSize.value}`
                            : " · n 未报告"}
                        </span>
                      </td>
                      <td>{outcomeSummary(study)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {studies.length > 0 && (
          <section className="report-section">
            <h2>质量提示与研究局限</h2>
            <ul className="report-list">
              {studies.map((study, index) => (
                <li key={study.paperId}>
                  <strong>{study.title ?? `研究 ${index + 1}`}</strong>
                  <span>
                    质量提示：
                    {study.qualityFlags.length > 0
                      ? study.qualityFlags.join("、")
                      : "未报告"}
                  </span>
                  <span>
                    研究局限：
                    {study.limitations.value && study.limitations.value.length > 0
                      ? study.limitations.value.join("、")
                      : "未报告"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {studies.length > 0 && (
          <section className="report-section tint-block tint-scope">
            <h2>引用与原文</h2>
            <ol className="citation-list">
              {studies.map((study, index) => {
                const allQuotes = collectStudyQuotes(study);
                const quotes = allQuotes.slice(0, 2);
                return (
                  <li key={study.paperId}>
                    <button
                      className="citation-item"
                      type="button"
                      onClick={() => store.setSheetPaper(index)}
                    >
                      <span className="citation-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="citation-copy">
                        <strong>{study.title ?? `研究 ${index + 1}`}</strong>
                        <span>
                          {studySource(study)} · {outcomeSummary(study)}
                          {allQuotes.length > 0
                            ? ` · ${allQuotes.length} 条原文引用`
                            : " · 无原文锚点"}
                        </span>
                        {quotes.map((quote) => (
                          <span key={`${quote.page}-${quote.text}`}>
                            p.{quote.page}「{quote.text}」
                          </span>
                        ))}
                      </span>
                      <span className="citation-arrow">→</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <section className="report-section">
          <h2>规则版本</h2>
          <p>
            {auditResult.rulesVersion} · 确定性规则审查（不做效应量合并、不做跨量表换算）
          </p>
        </section>

        <section className="report-section report-boundary">
          <h2>边界声明</h2>
          <p>本备忘仅用于科研阅读与证据核对，不构成诊疗建议；未报告字段不作推断，未进行效应量合并或系统综述。</p>
        </section>
      </article>

      <footer className="action-bar">
        <button
          className="button button-secondary"
          type="button"
          onClick={handleCopy}
          disabled={studies.length === 0}
        >
          {copied ? "已复制" : "复制 Markdown"}
        </button>
        <button
          className="button button-primary"
          type="button"
          onClick={handleDownload}
          disabled={studies.length === 0}
        >
          下载 .md
        </button>
      </footer>
    </>
  );
}
