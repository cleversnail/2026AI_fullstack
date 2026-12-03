import type { AppStore } from "../store/useAppStore.js";
import { StatusBadge } from "../app/App.js";
import { OUTCOME_STATUS_TEXT } from "../services/report/markdown.js";
import { ResponsiveSelect } from "../components/ResponsiveSelect.js";

const fieldTabs: Array<keyof import("../store/useAppStore.js").FieldValues> = ["人群", "干预", "结局", "时点", "效应"];
const outcomeFields: Array<keyof import("../store/useAppStore.js").FieldValues> = ["结局", "时点", "效应"];

export function ComparePage({ store }: { store: AppStore }) {
  const {
    papers, field, outcomeIndex, fieldValues, onlyComparable, studies, auditResult,
    setField, setOutcomeIndex, setOnlyComparable, setSheetPaper,
  } = store;

  const maxOutcomes = studies.reduce(
    (max, study) => Math.max(max, study.outcomes.length),
    0
  );
  const activeOutcomeIndex = Math.min(
    outcomeIndex,
    Math.max(maxOutcomes - 1, 0)
  );
  const showOutcomePicker =
    maxOutcomes > 1 && outcomeFields.includes(field);

  const outcomeOptionLabel = (index: number) => {
    const sample = studies.find((study) => study.outcomes[index]);
    const outcome = sample?.outcomes[index];
    return outcome
      ? `结局 ${index + 1} · ${outcome.name}（${outcome.measure}）`
      : `结局 ${index + 1}`;
  };

  const indexes = papers
    .map((_, i) => i)
    .filter((i) => !onlyComparable || auditResult.comparableStudyIds.includes(studies[i]?.paperId ?? ""));

  return (
    <>
      <h1 className="page-title">证据比对</h1>

      <div className="field-rail">
        <div className="od-rail" role="tablist">
          {fieldTabs.map((f) => (
            <button
              key={f}
              className="field-tab"
              type="button"
              role="tab"
              aria-pressed={field === f}
              onClick={() => setField(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {showOutcomePicker && (
        <div className="outcome-picker tint-block tint-evidence">
          <label htmlFor="compare-outcome">对比结局</label>
          <ResponsiveSelect
            id="compare-outcome"
            label="对比结局"
            value={String(activeOutcomeIndex)}
            options={Array.from({ length: maxOutcomes }, (_, index) => ({
              value: String(index),
              label: outcomeOptionLabel(index),
            }))}
            onChange={(value) => setOutcomeIndex(Number(value))}
          />
        </div>
      )}

      <div className="filter-row tint-block tint-scope">
        <span className="body-copy">{field} · {indexes.length} 篇研究</span>
        <label className="switch-wrap">
          <input
            type="checkbox"
            checked={onlyComparable}
            onChange={(e) => setOnlyComparable(e.target.checked)}
          />
          <span>仅显示可比研究</span>
        </label>
      </div>

      {papers.length === 0 ? (
        <p className="body-copy" style={{ padding: "24px 0", color: "var(--ink-muted)", textAlign: "center" }}>
          暂无研究数据。请先导入论文或加载演示案例。
        </p>
      ) : (
        <div>
          {indexes.map((index) => {
            const paper = papers[index];
            const study = studies[index];
            if (!paper || !study) return null;

            const activeOutcome =
              study.outcomes[activeOutcomeIndex] ?? study.outcomes[0];

            // 动态计算证据条数（字段 + 当前结局的 quotes 总数）
            const quoteCount =
              study.design.quotes.length +
              study.sampleSize.quotes.length +
              study.population.quotes.length +
              study.intervention.quotes.length +
              study.comparator.quotes.length +
              (activeOutcome?.quotes.length ?? 0);

            return (
              <button
                key={paper.id}
                className={`evidence-row ${paper.kind === "neutral" || paper.kind === "missing" ? "is-muted" : ""}`}
                type="button"
                onClick={() => setSheetPaper(index)}
              >
                <span className="evidence-value">{fieldValues[field][index]}</span>
                <span className="evidence-reason">{paper.title}</span>
                <span className="evidence-meta">
                  <StatusBadge kind={paper.kind} label={paper.status} />
                  <span>{paper.page}</span>
                  {showOutcomePicker &&
                    activeOutcome &&
                    activeOutcome.status !== "confirmed" && (
                      <span>
                        · 结局{OUTCOME_STATUS_TEXT[activeOutcome.status]}
                      </span>
                    )}
                  {quoteCount > 0 && (
                    <>
                      <span>·</span>
                      <span>{quoteCount} 条证据</span>
                    </>
                  )}
                  {paper.demo && <span>演示数据</span>}
                  {paper.origin === "ai" && <span>AI 抽取</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
