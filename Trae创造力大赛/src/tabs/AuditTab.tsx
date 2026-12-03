import {
  CheckCircle2,
  AlertCircle,
  XCircle,
  AlertTriangle,
  Scale,
  Download,
  FileWarning,
  MessageCircleQuestion,
} from "lucide-react";
import type { AuditResult } from "@shared/contracts/index.js";

interface Props {
  auditResult: AuditResult;
}

const statusConfig: Record<
  AuditResult["status"],
  { label: string; icon: typeof Scale; tone: string; desc: string }
> = {
  supported: {
    label: "支持结论",
    icon: CheckCircle2,
    tone: "tone-safe",
    desc: "所有可比研究方向一致，支持该医学结论。",
  },
  conditional: {
    label: "条件支持",
    icon: AlertCircle,
    tone: "tone-warn",
    desc: "方向大体一致，但存在部分不可比研究或条件限制，需结合追问判断。",
  },
  conflicting: {
    label: "方向冲突",
    icon: AlertTriangle,
    tone: "tone-warn",
    desc: "存在方向相反的可比研究，结论不明确，建议排查差异原因。",
  },
  incomparable: {
    label: "缺乏共同口径",
    icon: XCircle,
    tone: "tone-danger",
    desc: "现有研究与结论范围不匹配，无法形成共同参照。",
  },
  insufficient: {
    label: "证据不足",
    icon: AlertTriangle,
    tone: "tone-muted",
    desc: "合格研究数量不足，或关键字段尚未核验。",
  },
};

export default function AuditTab({ auditResult }: Props) {
  const cfg = statusConfig[auditResult.status];
  const Icon = cfg.icon;

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      ...auditResult,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zhenghc-audit-${auditResult.status}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="audit-tab">
      {/* 状态大卡片 */}
      <div className={`audit-hero ${cfg.tone}`}>
        <Icon size={40} />
        <div className="audit-hero-text">
          <div className="audit-status-label">{cfg.label}</div>
          <div className="audit-status-desc">{cfg.desc}</div>
        </div>
      </div>

      {/* 理由 */}
      {auditResult.reasons.length > 0 && (
        <div className="card">
          <h3 className="card-title">审查理由</h3>
          <ol className="reason-list numbered">
            {auditResult.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
        </div>
      )}

      {/* 不可比原因 */}
      {auditResult.mismatches.length > 0 && (
        <div className="card">
          <h3 className="card-title">
            <FileWarning size={16} />
            不可比 / 条件可比原因
          </h3>
          <ul className="mismatch-list">
            {auditResult.mismatches.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 追问清单 */}
      {auditResult.reviewQuestions.length > 0 && (
        <div className="card">
          <h3 className="card-title">
            <MessageCircleQuestion size={16} />
            追问清单
          </h3>
          <ul className="question-list">
            {auditResult.reviewQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 冲突对 */}
      {auditResult.conflictingPairs.length > 0 && (
        <div className="card">
          <h3 className="card-title">方向相反的研究对</h3>
          <div className="conflict-pairs">
            {auditResult.conflictingPairs.map((pair, i) => (
              <div key={i} className="conflict-pair">
                <span className="conflict-id">{pair[0]}</span>
                <span className="vs">vs</span>
                <span className="conflict-id">{pair[1]}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 缺失字段 */}
      {auditResult.missingFields.length > 0 && (
        <div className="card">
          <h3 className="card-title">未确认的关键字段</h3>
          <ul className="missing-list">
            {auditResult.missingFields.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 导出 */}
      <button className="btn-primary" onClick={handleExport}>
        <Download size={16} />
        导出审查结果（JSON）
      </button>
    </div>
  );
}
