import { useState } from "react";
import { AlertTriangle, RotateCcw, UserPlus } from "lucide-react";
import type { EffectDirection } from "@shared/contracts/index.js";
import type { AppStore, ImportFailure } from "../store/useAppStore.js";
import { ResponsiveSelect } from "../components/ResponsiveSelect.js";
import { parsePDFFile } from "../services/pdf/parse.js";
import { extractPaperDocument } from "../services/import/extract.js";
import {
  createManualStudy,
  type ManualStudyInput,
} from "../services/manual/createStudy.js";

const EMPTY_MANUAL: ManualStudyInput = {
  title: "",
  design: "RCT",
  sampleSize: "",
  population: "",
  intervention: "",
  comparator: "",
  outcomeName: "",
  construct: "",
  measure: "",
  timepoint: "",
  direction: "benefit",
};

export function FailurePage({ store }: { store: AppStore }) {
  const {
    failures, claim, navigate, showToast,
    addPaper, addManualStudy, updateFailure, removeFailure,
  } = store;

  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [manual, setManual] = useState<ManualStudyInput>(EMPTY_MANUAL);
  const [manualErrors, setManualErrors] = useState<string[]>([]);

  const setManualField = <K extends keyof ManualStudyInput>(
    key: K,
    value: ManualStudyInput[K]
  ) => {
    setManual((prev) => ({ ...prev, [key]: value }));
  };

  const handleRetry = async (failure: ImportFailure) => {
    if (claim.scopeStatus !== "reviewable") {
      showToast("请先完成结论范围，再重试抽取");
      navigate("edit");
      return;
    }

    setRetryingId(failure.id);
    try {
      let doc = failure.document;

      // 解析阶段失败的论文需要先用内存中的 File 重新解析
      if (!doc) {
        if (!failure.file) {
          showToast("原文件已不可用，请重新导入 PDF");
          return;
        }
        const parsed = await parsePDFFile(failure.file);
        if (!parsed.ok) {
          updateFailure(failure.id, {
            stage: "parse",
            message: parsed.error.message,
          });
          showToast(`重试失败：${parsed.error.message}`);
          return;
        }
        doc = parsed.document;
        updateFailure(failure.id, { document: doc });
      }

      const result = await extractPaperDocument(doc, claim);

      if (result.status === "error") {
        updateFailure(failure.id, {
          stage: "extract",
          message: result.message,
          document: doc,
        });
        showToast(`重试失败：${result.message}`);
        return;
      }

      addPaper(result.study, result.document);
      removeFailure(failure.id);
      showToast("重试成功，论文已加入工作区");
    } catch (err) {
      const message = (err as Error).message;
      updateFailure(failure.id, { message });
      showToast(`重试失败：${message}`);
    } finally {
      setRetryingId(null);
    }
  };

  const handleManualSubmit = () => {
    const result = createManualStudy(manual);
    if (!result.ok) {
      setManualErrors(result.errors);
      return;
    }

    addManualStudy(result.study);
    setManual(EMPTY_MANUAL);
    setManualErrors([]);
    setShowManual(false);
    showToast("人工补录已加入审查");
    navigate("papers");
  };

  return (
    <>
      <h1 className="page-title">处理状态</h1>

      {failures.length === 0 ? (
        <div className="inline-alert">
          <strong>当前没有失败的导入</strong>
          <p>
            PDF 解析或模型抽取失败的论文会显示在这里。你也可以直接人工补录一篇研究。
          </p>
        </div>
      ) : (
        <div className="failure-list">
          {failures.map((failure) => (
            <div className="failure-row tint-block tint-review" key={failure.id}>
              <h2>{failure.fileName}</h2>
              <p>
                {failure.stage === "parse" ? "解析失败" : "抽取失败"}：
                {failure.message}
              </p>
              <div className="failure-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={retryingId === failure.id}
                  onClick={() => handleRetry(failure)}
                >
                  <RotateCcw size={16} />
                  {retryingId === failure.id ? "重试中…" : "重试"}
                </button>
                <button
                  className="button button-ghost"
                  type="button"
                  onClick={() => setShowManual(true)}
                >
                  <UserPlus size={16} />
                  人工补录
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="section-head">
        <h2 className="section-title">人工补录</h2>
        {!showManual && (
          <button
            className="text-button"
            type="button"
            onClick={() => setShowManual(true)}
          >
            <UserPlus size={16} />
            开始补录
          </button>
        )}
      </div>

      {!showManual ? (
        <p className="body-copy">
          没有模型或 PDF 无法解析时，可以手动录入研究设计、人群、干预、对照与结局方向，继续完成规则审查。
        </p>
      ) : (
        <div className="manual-form tint-block tint-evidence">
          <div className="field">
            <label htmlFor="manual-title">标题（可选）</label>
            <input
              id="manual-title"
              value={manual.title}
              onChange={(e) => setManualField("title", e.target.value)}
              placeholder="例如：术前音乐干预对焦虑的影响"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-design">研究设计</label>
            <ResponsiveSelect
              id="manual-design"
              label="研究设计"
              value={manual.design}
              options={[
                { value: "RCT", label: "RCT" },
                { value: "other", label: "其他设计" },
              ]}
              onChange={(value) => setManualField("design", value as "RCT" | "other")}
            />
          </div>

          <div className="field">
            <label htmlFor="manual-sample">样本量（可选）</label>
            <input
              id="manual-sample"
              type="number"
              min={1}
              value={manual.sampleSize}
              onChange={(e) => setManualField("sampleSize", e.target.value)}
              placeholder="例如：120"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-population">人群</label>
            <input
              id="manual-population"
              value={manual.population}
              onChange={(e) => setManualField("population", e.target.value)}
              placeholder="例如：成人择期手术患者"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-intervention">干预</label>
            <input
              id="manual-intervention"
              value={manual.intervention}
              onChange={(e) => setManualField("intervention", e.target.value)}
              placeholder="例如：术前 30 分钟音乐干预"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-comparator">对照</label>
            <input
              id="manual-comparator"
              value={manual.comparator}
              onChange={(e) => setManualField("comparator", e.target.value)}
              placeholder="例如：常规照护"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-outcome">结局名称（可选）</label>
            <input
              id="manual-outcome"
              value={manual.outcomeName}
              onChange={(e) => setManualField("outcomeName", e.target.value)}
              placeholder="例如：主要结局"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-construct">结局构念</label>
            <input
              id="manual-construct"
              value={manual.construct}
              onChange={(e) => setManualField("construct", e.target.value)}
              placeholder="例如：焦虑水平"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-measure">量表或指标</label>
            <input
              id="manual-measure"
              value={manual.measure}
              onChange={(e) => setManualField("measure", e.target.value)}
              placeholder="例如：STAI-S"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-timepoint">测量时点</label>
            <input
              id="manual-timepoint"
              value={manual.timepoint}
              onChange={(e) => setManualField("timepoint", e.target.value)}
              placeholder="例如：术前 30 分钟"
            />
          </div>

          <div className="field">
            <label htmlFor="manual-direction">效应方向</label>
            <ResponsiveSelect
              id="manual-direction"
              label="效应方向"
              value={manual.direction}
              options={[
                { value: "benefit", label: "有利" },
                { value: "harm", label: "有害" },
                { value: "no_difference", label: "无差异" },
                { value: "unclear", label: "方向不明" },
              ]}
              onChange={(value) => setManualField("direction", value as EffectDirection)}
            />
          </div>

          {manualErrors.length > 0 && (
            <ul className="manual-errors">
              {manualErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}

          <div className="manual-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setShowManual(false);
                setManualErrors([]);
              }}
            >
              取消
            </button>
            <button
              className="button button-primary"
              type="button"
              onClick={handleManualSubmit}
            >
              保存并加入审查
            </button>
          </div>

          <p className="meta">
            人工补录的字段视为已确认，但会标记为人工来源、无原文引用，审查理由与报告中会明确显示。
          </p>
        </div>
      )}

      <div className="failure-footnote">
        <AlertTriangle size={14} />
        <span>
          失败记录仅保留在当前会话；刷新后需重新导入 PDF。无模型时仍可人工补录并完成审查。
        </span>
      </div>
    </>
  );
}
