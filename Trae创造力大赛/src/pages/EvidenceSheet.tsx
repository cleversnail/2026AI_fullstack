import { useEffect, useMemo, useState } from "react";
import { X, CheckCircle2, XCircle, AlertCircle, Edit3, Save, X as CancelIcon } from "lucide-react";
import type { AppStore } from "../store/useAppStore.js";
import { StatusBadge } from "../app/App.js";
import { ResponsiveSelect } from "../components/ResponsiveSelect.js";
import type {
  EffectDirection,
  VerificationStatus,
} from "@shared/contracts/index.js";

function FieldIcon({ status }: { status: string }) {
  if (status === "confirmed") return <CheckCircle2 size={14} color="var(--primary)" />;
  if (status === "unverified") return <AlertCircle size={14} color="var(--warning)" />;
  return <XCircle size={14} color="var(--danger)" />;
}

const FIELD_NAMES = ["design", "sampleSize", "population", "intervention", "comparator"] as const;
const FIELD_LABELS: Record<string, string> = {
  design: "研究设计", sampleSize: "样本量",
  population: "人群", intervention: "干预", comparator: "对照",
};

type EditableField = typeof FIELD_NAMES[number];

interface FieldEditState {
  value: string;
  status: VerificationStatus;
  note: string;
}

const DIRECTION_LABEL: Record<EffectDirection, string> = {
  benefit: "有利",
  harm: "有害",
  no_difference: "无差异",
  unclear: "方向不明",
};

const VERIFICATION_OPTIONS: Array<{ value: VerificationStatus; label: string }> = [
  { value: "confirmed", label: "已确认" },
  { value: "unverified", label: "待核验" },
  { value: "missing", label: "未报告" },
];

const HIGHLIGHT_PATTERN =
  "(rct|randomized|trial|anxiety|preoperative|postoperative|intervention|control)";
const HIGHLIGHT_SPLIT = new RegExp(`(${HIGHLIGHT_PATTERN})`, "gi");
const HIGHLIGHT_TEST = new RegExp(`^(${HIGHLIGHT_PATTERN})$`, "i");

/** 原文安全高亮：只按纯文本拆分，不拼接 HTML */
function HighlightedQuote({ text }: { text: string }) {
  return (
    <>
      {text.split(HIGHLIGHT_SPLIT).map((part, i) =>
        part && HIGHLIGHT_TEST.test(part) ? (
          <mark key={i}>{part}</mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function outcomeBadgeKind(
  status: VerificationStatus
): "confirmed" | "pending" | "missing" {
  if (status === "confirmed") return "confirmed";
  if (status === "missing") return "missing";
  return "pending";
}

export function EvidenceSheet({ store }: { store: AppStore }) {
  const {
    sheetPaper, papers, studies,
    closeSheet, showToast, updateStudyField, updateOutcome,
  } = store;

  const [editingField, setEditingField] = useState<EditableField | null>(null);
  const [editState, setEditState] = useState<FieldEditState>({ value: "", status: "unverified", note: "" });

  useEffect(() => {
    if (sheetPaper !== null) {
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = ""; };
    }
    return undefined;
  }, [sheetPaper]);

  // 切换论文时关闭编辑
  useEffect(() => {
    setEditingField(null);
  }, [sheetPaper]);

  if (sheetPaper === null) return null;

  const paper = papers[sheetPaper];
  const study = studies[sheetPaper];
  if (!paper || !study) return null;

  const fieldStatusList = useMemo(
    () => FIELD_NAMES.map((fname) => {
      const f = (study as any)[fname];
      return {
        key: fname,
        label: FIELD_LABELS[fname] ?? fname,
        value: f?.value ?? null,
        status: f?.status ?? "missing",
        origin: f?.origin ?? "manual",
        quotes: f?.quotes ?? [],
        note: f?.note ?? "",
      };
    }),
    [study]
  );

  const allConfirmed =
    fieldStatusList.every((f) => f.status === "confirmed") &&
    study.outcomes.every((o) => o.status === "confirmed");
  const mainQuote = paper.quote;

  const startEdit = (fname: EditableField) => {
    const f = (study as any)[fname];
    setEditState({
      value: f?.value?.toString() ?? "",
      status: f?.status ?? "unverified",
      note: f?.note ?? "",
    });
    setEditingField(fname);
  };

  const cancelEdit = () => {
    setEditingField(null);
  };

  const saveEdit = (fname: EditableField) => {
    const numericFields: EditableField[] = ["sampleSize"];
    let value: string | number | null = editState.value;
    if (numericFields.includes(fname)) {
      value = editState.value ? Number(editState.value) : null;
      if (value !== null && isNaN(value)) value = null;
    }
    if (value === "") value = null;

    updateStudyField(sheetPaper, fname, {
      value,
      status: editState.status,
      note: editState.note || undefined,
    });
    setEditingField(null);
    showToast(`${FIELD_LABELS[fname]} 已更新`);
  };

  const handleConfirmAll = () => {
    for (const fname of FIELD_NAMES) {
      const f = (study as any)[fname];
      if (f?.value !== null && f?.value !== undefined) {
        updateStudyField(sheetPaper, fname as any, { status: "confirmed" });
      }
    }
    study.outcomes.forEach((o, index) => {
      if (o.direction !== "unclear") {
        updateOutcome(sheetPaper, index, { status: "confirmed" });
      }
    });
    closeSheet();
    showToast("已批量确认所有有值的字段与结局方向");
  };

  const handleMarkMissing = () => {
    for (const fname of FIELD_NAMES) {
      updateStudyField(sheetPaper, fname as any, { status: "unverified" });
    }
    study.outcomes.forEach((_, index) => {
      updateOutcome(sheetPaper, index, { status: "unverified" });
    });
    closeSheet();
    showToast("已标记该论文所有字段为待核验");
  };

  return (
    <>
      <div className="sheet-scrim" onClick={closeSheet} />
      <section className="evidence-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <header className="sheet-head">
          <div>
            <h2 id="sheet-title">{paper.title}</h2>
            <p className="sheet-paper">{paper.meta}</p>
            <p className="sheet-field">原文 · {paper.page}</p>
            <StatusBadge
              kind={paper.kind}
              label={paper.demo ? "演示数据" : paper.origin === "ai" ? "AI 抽取" : "人工"}
            />
            {allConfirmed && (
              <span className="status status-confirmed" style={{ marginLeft: 8 }}>
                <CheckCircle2 size={14} />全部已确认
              </span>
            )}
          </div>
          <button
            className="icon-button od-touch"
            type="button"
            onClick={closeSheet}
            aria-label="关闭证据详情"
          >
            <X size={20} />
          </button>
        </header>

        <div className="sheet-body">
          <p className="meta">原文摘录（{paper.page}）</p>
          <blockquote className="quote">
            <HighlightedQuote text={mainQuote} />
          </blockquote>

          <div className="section-head">
            <h2 className="section-title">字段核验状态</h2>
          </div>
          <div className="checklist">
            {fieldStatusList.map((f) => {
              const isEditing = editingField === f.key;
              return (
                <div key={f.key} style={{ padding: "8px 0", borderBottom: "1px solid var(--rule)" }}>
                  {/* 字段标题行 */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%" }}>
                    <FieldIcon status={f.status} />
                    <strong style={{ fontWeight: 500, flex: 1 }}>{f.label}</strong>
                    {!isEditing && (
                      <span style={{ fontSize: 12, color: "var(--ink-muted)", marginRight: 8 }}>
                        {f.value ?? "未报告"}
                      </span>
                    )}
                    <button
                      className="text-button"
                      type="button"
                      style={{ minHeight: 32, minWidth: 32, padding: "0 8px", fontSize: 13 }}
                      onClick={() => isEditing ? cancelEdit() : startEdit(f.key)}
                    >
                      {isEditing ? <CancelIcon size={14} /> : <Edit3 size={14} />}
                      {isEditing ? "取消" : "编辑"}
                    </button>
                  </div>

                  {/* 引用信息 */}
                  {f.quotes.length > 0 && !isEditing && (
                    <span style={{ fontSize: 11, color: "var(--ink-muted)", paddingLeft: 22, display: "block", marginTop: 2 }}>
                      {f.quotes.length} 条原文锚点
                    </span>
                  )}

                  {/* 备注显示 */}
                  {f.note && !isEditing && (
                    <span style={{ fontSize: 11, color: "var(--ink-muted)", paddingLeft: 22, display: "block", marginTop: 2, fontStyle: "italic" }}>
                      备注：{f.note}
                    </span>
                  )}

                  {/* 编辑表单 */}
                  {isEditing && (
                    <div style={{ marginTop: 12, paddingLeft: 22 }}>
                      <div className="field" style={{ margin: "8px 0" }}>
                        <label style={{ fontSize: 13, fontWeight: 500 }}>字段值</label>
                        <input
                          type={f.key === "sampleSize" ? "number" : "text"}
                          value={editState.value}
                          onChange={(e) => setEditState({ ...editState, value: e.target.value })}
                          placeholder={f.key === "sampleSize" ? "输入数字" : "输入字段值"}
                          style={{ fontSize: 14, minHeight: 40 }}
                        />
                      </div>

                      <div className="field" style={{ margin: "8px 0" }}>
                        <label style={{ fontSize: 13, fontWeight: 500 }}>核验状态</label>
                        <ResponsiveSelect
                          label="核验状态"
                          value={editState.status}
                          options={VERIFICATION_OPTIONS}
                          onChange={(value) =>
                            setEditState({ ...editState, status: value as VerificationStatus })
                          }
                        />
                      </div>

                      <div className="field" style={{ margin: "8px 0" }}>
                        <label style={{ fontSize: 13, fontWeight: 500 }}>备注（可选）</label>
                        <textarea
                          value={editState.note}
                          onChange={(e) => setEditState({ ...editState, note: e.target.value })}
                          placeholder="补充说明..."
                          rows={2}
                          style={{ fontSize: 14, minHeight: 60 }}
                        />
                      </div>

                      <button
                        className="button button-primary"
                        type="button"
                        style={{ marginTop: 8, minHeight: 40, fontSize: 14 }}
                        onClick={() => saveEdit(f.key)}
                      >
                        <Save size={14} style={{ marginRight: 4 }} />
                        保存
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="section-head">
            <h2 className="section-title">结局与方向</h2>
          </div>
          <div className="checklist">
            {study.outcomes.map((o, index) => (
              <div className="outcome-row" key={`${o.name}-${index}`}>
                <div className="outcome-main">
                  <div className="outcome-title">
                    <strong>{o.name}</strong>
                    <StatusBadge
                      kind={outcomeBadgeKind(o.status)}
                      label={
                        o.status === "confirmed"
                          ? "已确认"
                          : o.status === "missing"
                            ? "未报告"
                            : "待核验"
                      }
                    />
                  </div>
                  <span className="outcome-meta">
                    {o.construct} · {o.measure} · {o.timepoint}
                  </span>
                  <span className="outcome-meta">
                    {o.quotes.length > 0
                      ? `${o.quotes.length} 条原文锚点 · p.${o.quotes[0]?.page}`
                      : "无原文锚点"}
                    {o.note ? ` · ${o.note}` : ""}
                  </span>
                </div>
                <div className="outcome-actions">
                  <ResponsiveSelect
                    label={`${o.name} 方向`}
                    ariaLabel={`${o.name} 方向`}
                    value={o.direction}
                    options={(Object.keys(DIRECTION_LABEL) as EffectDirection[]).map((direction) => ({
                      value: direction,
                      label: DIRECTION_LABEL[direction],
                    }))}
                    onChange={(value) =>
                      updateOutcome(sheetPaper, index, {
                        direction: value as EffectDirection,
                      })
                    }
                  />
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={o.direction === "unclear"}
                    onClick={() =>
                      updateOutcome(sheetPaper, index, { status: "confirmed" })
                    }
                  >
                    确认方向
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="inline-alert">
            <strong>核对说明</strong>
            <p>请对照原文确认字段与研究结论范围一致。确认后这些字段与结局方向将作为审查依据。未报告内容不作推断。</p>
          </div>
        </div>

        <footer className="sheet-actions">
          <button
            className="button button-primary"
            type="button"
            onClick={handleConfirmAll}
          >
            确认所有字段
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={handleMarkMissing}
          >
            <Edit3 size={16} />标记为待核验
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              closeSheet();
              store.navigate("edit");
            }}
          >
            编辑研究范围
          </button>
        </footer>
      </section>
    </>
  );
}
