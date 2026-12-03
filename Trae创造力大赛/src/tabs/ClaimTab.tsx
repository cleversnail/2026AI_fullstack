import { Scale, AlertTriangle, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import type { ClaimSpec, AuditResult } from "@shared/contracts/index.js";
import type { StudyRecord } from "@shared/contracts/index.js";
import { ResponsiveSelect } from "../components/ResponsiveSelect.js";

interface Props {
  claim: ClaimSpec;
  studies: StudyRecord[];
  auditResult: AuditResult;
  comparableIds: string[];
  updateClaim: (patch: Partial<ClaimSpec>) => void;
}

const statusMeta: Record<AuditResult["status"], { label: string; icon: typeof Scale; tone: string }> = {
  supported: { label: "支持", icon: CheckCircle2, tone: "tone-safe" },
  conditional: { label: "条件支持", icon: AlertCircle, tone: "tone-warn" },
  conflicting: { label: "存在冲突", icon: AlertTriangle, tone: "tone-warn" },
  incomparable: { label: "不可比较", icon: XCircle, tone: "tone-danger" },
  insufficient: { label: "证据不足", icon: AlertTriangle, tone: "tone-muted" },
};

const fields: { key: keyof ClaimSpec; label: string }[] = [
  { key: "population", label: "研究人群" },
  { key: "intervention", label: "干预措施" },
  { key: "comparator", label: "对照条件" },
  { key: "outcome", label: "结局指标" },
  { key: "timepoint", label: "测量时点" },
];

export default function ClaimTab({
  claim,
  studies,
  auditResult,
  comparableIds,
  updateClaim,
}: Props) {
  const meta = statusMeta[auditResult.status];
  const Icon = meta.icon;
  const comparableCount = comparableIds.length;
  const totalRCTs = studies.filter((s) => s.design.value === "RCT" && s.design.status === "confirmed").length;

  return (
    <div className="claim-tab">
      {/* 审查状态带 */}
      <div className={`status-bar ${meta.tone}`}>
        <Icon size={20} />
        <div className="status-text">
          <div className="status-label">审查结果：{meta.label}</div>
          <div className="status-sub">
            {comparableCount}/{totalRCTs} 篇合格 RCT 与结论可比
          </div>
        </div>
      </div>

      {/* 理由列表 */}
      {auditResult.reasons.length > 0 && (
        <div className="card">
          <h3 className="card-title">审查理由</h3>
          <ul className="reason-list">
            {auditResult.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 结论文本 */}
      <div className="card">
        <h3 className="card-title">研究结论</h3>
        <textarea
          className="claim-textarea"
          value={claim.text}
          onChange={(e) => updateClaim({ text: e.target.value })}
        />
      </div>

      {/* PICO 可编辑字段 */}
      <div className="card">
        <h3 className="card-title">PICO 范围</h3>
        <div className="pico-grid">
          {fields.map((f) => (
            <label key={f.key} className="pico-field">
              <span className="pico-label">{f.label}</span>
              <input
                type="text"
                className="pico-input"
                value={claim[f.key] as string}
                onChange={(e) =>
                  updateClaim({ [f.key]: e.target.value } as Partial<ClaimSpec>)
                }
              />
            </label>
          ))}
          <label className="pico-field">
            <span className="pico-label">预期效果方向</span>
            <ResponsiveSelect
              className="pico-input"
              label="预期效果方向"
              value={claim.effectDirection}
              options={[
                { value: "benefit", label: "有利" },
                { value: "harm", label: "有害" },
                { value: "no_difference", label: "无差异" },
              ]}
              onChange={(value) =>
                updateClaim({ effectDirection: value as ClaimSpec["effectDirection"] })
              }
            />
          </label>
        </div>
      </div>
    </div>
  );
}
