import { useState } from "react";
import type { AppStore } from "../store/useAppStore.js";
import type { ClaimSpec } from "@shared/contracts/index.js";
import { ResponsiveSelect } from "../components/ResponsiveSelect.js";

const rangeLabels = ["人群", "干预", "对照", "结局", "时点"] as const;

const DIRECTION_OPTIONS: Array<{
  value: ClaimSpec["effectDirection"];
  label: string;
}> = [
  { value: "benefit", label: "预期有利" },
  { value: "harm", label: "预期有害" },
  { value: "no_difference", label: "预期无差异" },
];

export function EditPage({ store }: { store: AppStore }) {
  const { claim, navigate, updateClaim, showToast } = store;
  const [form, setForm] = useState({
    claim: claim.text,
    人群: claim.population,
    干预: claim.intervention,
    对照: claim.comparator,
    结局: claim.outcome,
    时点: claim.timepoint,
    effectDirection: claim.effectDirection,
  });

  const [errors, setErrors] = useState<Record<string, boolean>>({});

  const save = () => {
    const errs: Record<string, boolean> = {};
    if (!form.claim.trim()) errs["claim"] = true;
    for (const label of rangeLabels) {
      if (!form[label].trim()) errs[label] = true;
    }
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    updateClaim({
      text: form.claim.trim(),
      population: form.人群.trim(),
      intervention: form.干预.trim(),
      comparator: form.对照.trim(),
      outcome: form.结局.trim(),
      timepoint: form.时点.trim(),
      effectDirection: form.effectDirection,
    });
    showToast("研究范围已保存，审查结果已更新");
    navigate("home");
  };

  return (
    <>
      <h1 className="page-title">编辑审查条件</h1>

      <div className="field">
        <label htmlFor="claim-input">研究结论</label>
        <textarea
          id="claim-input"
          value={form.claim}
          onChange={(e) => setForm({ ...form, claim: e.target.value })}
        />
        {errors["claim"] && <span className="field-error">请填写研究结论。</span>}
      </div>

      {rangeLabels.map((label) => (
        <div className="field" key={label}>
          <label htmlFor={`field-${label}`}>{label} <span aria-hidden>*</span></label>
          <input
            id={`field-${label}`}
            name={label}
            value={form[label]}
            onChange={(e) => setForm({ ...form, [label]: e.target.value })}
            autoComplete="off"
          />
          {errors[label] && <span className="field-error">请补充{label}范围。</span>}
        </div>
      ))}

      <div className="field">
        <label htmlFor="field-direction">预期效果方向</label>
        <ResponsiveSelect
          id="field-direction"
          label="预期效果方向"
          value={form.effectDirection}
          options={DIRECTION_OPTIONS}
          onChange={(value) =>
            setForm({
              ...form,
              effectDirection: value as ClaimSpec["effectDirection"],
            })
          }
        />
      </div>

      <div className="checklist tint-evidence">
        <strong>可审查条件</strong>
        <span className="check-item"><span className="check-ok">✓</span>人群、干预、对照和结局已填写</span>
        <span className="check-item"><span className="check-ok">✓</span>时点明确：{form.时点 || "未填写"}</span>
      </div>

      <footer className="action-bar">
        <button className="button button-secondary" type="button" onClick={() => navigate("home")}>取消</button>
        <button className="button button-primary" type="button" onClick={save}>保存并重新审查</button>
      </footer>
    </>
  );
}
