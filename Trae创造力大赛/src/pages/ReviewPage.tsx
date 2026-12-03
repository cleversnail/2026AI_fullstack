import { XCircle, ChevronLeft } from "lucide-react";
import type { AppStore } from "../store/useAppStore.js";
import { StatusBadge } from "../app/App.js";
import { humanizeStudyIds } from "../services/report/markdown.js";

export function ReviewPage({ store }: { store: AppStore }) {
  const { auditResult, navigate, studies } = store;

  const humanize = (text: string) => humanizeStudyIds(text, studies);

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

  // 从 auditResult 动态派生，空时显示引导语
  const reasons = auditResult.reasons.length > 0
    ? auditResult.reasons.map(humanize)
    : ["暂无审查理由。请导入研究并确认字段后，审查引擎将自动生成理由。"];

  const mismatches = auditResult.mismatches.length > 0
    ? auditResult.mismatches.map(humanize)
    : [];

  // 从 auditResult.reviewQuestions 动态生成追问
  const followups = auditResult.reviewQuestions.length > 0
    ? auditResult.reviewQuestions.map(humanize)
    : ["当前没有待追问的问题。导入更多研究或调整审查范围后，这里将显示建议追问的问题。"];

  // 从 auditResult.missingFields 动态生成缺失字段列表
  const missingFieldItems = auditResult.missingFields.length > 0
    ? auditResult.missingFields.map((field, i) => ({
        id: i,
        title: humanize(field),
        label: "未报告",
      }))
    : [];

  return (
    <>
      <StatusBadge kind={statusKind} label={statusLabel} />
      <p className="body-copy review-summary">
        {auditResult.reasons.length > 0
          ? humanize(auditResult.reasons[0] ?? "")
          : "尚未生成审查摘要。请先导入研究并填写结论范围。"}
      </p>

      {/* 审查理由 */}
      <section className="reason-block tint-block tint-evidence">
        <h2>审查理由</h2>
        <ol className="rule-list">
          {reasons.map((r, i) => (
            <li key={i}>
              <span className="list-number">{i + 1}</span>
              <span>{r}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* 不可比原因 — 只在有数据时显示 */}
      {mismatches.length > 0 && (
        <section className="reason-block tint-block tint-scope">
          <h2>不可比原因</h2>
          <ol className="rule-list">
            {mismatches.map((m, i) => (
              <li key={i}>
                <span className="list-number">{i + 1}</span>
                <span>{m}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 缺失字段 — 只在有数据时显示 */}
      {missingFieldItems.length > 0 && (
        <section className="reason-block tint-block tint-review">
          <h2>缺失字段</h2>
          {missingFieldItems.map((item) => (
            <button
              key={item.id}
              className="missing-field-link"
              type="button"
              onClick={() => navigate("compare")}
            >
              <span className="missing-field-icon"><XCircle size={20} /></span>
              <span className="missing-field-copy">
                <strong>{item.title}</strong>
                <span>
                  <StatusBadge kind="missing" label={item.label} />
                  <span className="missing-field-hint">查看对应字段</span>
                </span>
              </span>
              <span className="missing-field-arrow"><ChevronLeft size={16} /></span>
            </button>
          ))}
        </section>
      )}

      {/* 追问 */}
      <section className="reason-block">
        <h2>向导师或作者追问</h2>
        {followups.map((q, i) => (
          <p key={i} className="followup">{q}</p>
        ))}
      </section>

      <footer className="action-bar">
        <button
          className="button button-primary"
          type="button"
          onClick={() => navigate("report")}
          disabled={studies.length === 0}
        >
          导出审查备忘
        </button>
      </footer>
    </>
  );
}
