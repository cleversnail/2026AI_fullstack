import { FileText, CheckCircle2, XCircle, AlertCircle, Plus, RotateCcw } from "lucide-react";
import type { StudyRecord } from "@shared/contracts/index.js";

interface Props {
  studies: StudyRecord[];
  comparableIds: string[];
  resetToDemo: () => void;
}

const originLabel: Record<string, string> = {
  demo: "预置",
  ai: "AI 抽取",
  manual: "人工",
};

const statusTone: Record<string, string> = {
  confirmed: "confirmed",
  unverified: "unverified",
  missing: "missing",
};

export default function PapersTab({ studies, comparableIds, resetToDemo }: Props) {
  const comparable = studies.filter((s) => comparableIds.includes(s.paperId));
  const incomparable = studies.filter((s) => !comparableIds.includes(s.paperId));

  return (
    <div className="papers-tab">
      {/* 分组展示 */}
      <div className="section">
        <h3 className="section-title">
          <CheckCircle2 size={16} className="ok" />
          完全可比（{comparable.length}）
        </h3>
        <div className="paper-list">
          {comparable.map((s) => (
            <PaperCard key={s.paperId} study={s} comparable />
          ))}
        </div>
      </div>

      {incomparable.length > 0 && (
        <div className="section">
          <h3 className="section-title">
            <AlertCircle size={16} className="warn" />
            条件可比 / 不可比（{incomparable.length}）
          </h3>
          <div className="paper-list">
            {incomparable.map((s) => (
              <PaperCard key={s.paperId} study={s} comparable={false} />
            ))}
          </div>
        </div>
      )}

      {/* 操作栏 */}
      <div className="actions">
        <button className="btn-secondary" disabled>
          <Plus size={16} />
          导入 PDF（待实现）
        </button>
        <button className="btn-ghost" onClick={resetToDemo}>
          <RotateCcw size={16} />
          重置为预置案例
        </button>
      </div>
    </div>
  );
}

function PaperCard({ study, comparable }: { study: StudyRecord; comparable: boolean }) {
  const hasQuotes = (field: { quotes?: unknown[] }) =>
    Array.isArray(field.quotes) && field.quotes.length > 0;

  return (
    <div className={`paper-card ${comparable ? "ok" : "warn"}`}>
      <div className="paper-header">
        <FileText size={16} />
        <span className="paper-id">{study.paperId}</span>
        <span className="paper-origin">{originLabel[study.limitations.origin] ?? "预置"}</span>
        {study.title && <span className="paper-title">{study.title}</span>}
      </div>

      <div className="paper-fields">
        <FieldRow
          label="设计"
          value={study.design.value ?? "—"}
          status={study.design.status}
          hasQuote={hasQuotes(study.design)}
        />
        <FieldRow
          label="样本量"
          value={study.sampleSize.value?.toString() ?? "—"}
          status={study.sampleSize.status}
          hasQuote={hasQuotes(study.sampleSize)}
        />
        <FieldRow
          label="人群"
          value={study.population.value ?? "—"}
          status={study.population.status}
          hasQuote={hasQuotes(study.population)}
        />
        <FieldRow
          label="干预"
          value={study.intervention.value ?? "—"}
          status={study.intervention.status}
          hasQuote={hasQuotes(study.intervention)}
        />
        <FieldRow
          label="对照"
          value={study.comparator.value ?? "—"}
          status={study.comparator.status}
          hasQuote={hasQuotes(study.comparator)}
        />
      </div>

      <div className="paper-outcomes">
        <div className="outcomes-label">结局方向</div>
        <div className="outcomes-row">
          {study.outcomes.map((o, i) => (
            <span
              key={i}
              className={`direction-tag dir-${o.direction}`}
              title={`${o.measure} @ ${o.timepoint}`}
            >
              {directionLabel(o.direction)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function FieldRow({
  label,
  value,
  status,
  hasQuote,
}: {
  label: string;
  value: string;
  status: string;
  hasQuote: boolean;
}) {
  const StatusIcon = status === "confirmed" ? CheckCircle2 : status === "unverified" ? AlertCircle : XCircle;
  return (
    <div className="field-row">
      <span className="field-label">{label}</span>
      <span className={`field-status ${statusTone[status]}`}>
        <StatusIcon size={12} />
      </span>
      <span className="field-value">{value}</span>
      {hasQuote && <span className="field-quote-mark">📎</span>}
    </div>
  );
}

function directionLabel(d: string): string {
  return { benefit: "有利", harm: "有害", no_difference: "无差异", unclear: "不明" }[d] ?? d;
}
