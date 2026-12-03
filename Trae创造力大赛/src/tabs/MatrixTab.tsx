import type { StudyRecord } from "@shared/contracts/index.js";

interface Props {
  studies: StudyRecord[];
  comparableIds: string[];
}

type FieldKey = "population" | "intervention" | "comparator";

const fields: { key: FieldKey; label: string }[] = [
  { key: "population", label: "人群" },
  { key: "intervention", label: "干预" },
  { key: "comparator", label: "对照" },
];

export default function MatrixTab({ studies, comparableIds }: Props) {
  return (
    <div className="matrix-tab">
      <div className="card">
        <h3 className="card-title">字段矩阵</h3>
        <p className="hint">纵向展示每篇论文的关键字段，横向与结论范围比对。绿色背景表示与结论范围一致。</p>

        <div className="matrix-wrap">
          <table className="matrix-table">
            <thead>
              <tr>
                <th className="matrix-th matrix-th-field">论文</th>
                {fields.map((f) => (
                  <th key={f.key} className="matrix-th">
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {studies.map((s) => {
                const isComparable = comparableIds.includes(s.paperId);
                return (
                  <tr key={s.paperId} className={isComparable ? "row-ok" : "row-warn"}>
                    <td className="matrix-td paper-cell">
                      <span className="paper-id-cell">{s.paperId}</span>
                      {!isComparable && <span className="badge-bad">不可比</span>}
                      {isComparable && <span className="badge-ok">可比</span>}
                    </td>
                    {fields.map((f) => {
                      const field = s[f.key];
                      const status = field.status;
                      const tone = status === "confirmed" ? "cell-ok" : status === "unverified" ? "cell-warn" : "cell-missing";
                      return (
                        <td key={f.key} className={`matrix-td ${tone}`}>
                          <span className="cell-value">{field.value ?? "—"}</span>
                          {Array.isArray(field.quotes) && field.quotes.length > 0 && (
                            <span className="cell-quote-count">{field.quotes.length} 锚点</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
