import { useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, Trash2 } from "lucide-react";
import type { PaperDocument } from "@shared/contracts/index.js";
import { parsePDFFile } from "../services/pdf/parse.js";
import { extractPaperDocument } from "../services/import/extract.js";
import type { AppStore } from "../store/useAppStore.js";
import { StatusBadge } from "../app/App.js";

const MAX_BATCH = 6;
const IMPORT_CONCURRENCY = 3;

type ImportStatus = "queued" | "parsing" | "extracting" | "done" | "error" | "skipped";

interface ImportTask {
  id: string;
  name: string;
  status: ImportStatus;
  message: string;
}

const STATUS_LABEL: Record<ImportStatus, string> = {
  queued: "排队中",
  parsing: "本地解析",
  extracting: "AI 抽取",
  done: "已导入",
  error: "失败",
  skipped: "已跳过",
};

const STATUS_CLASS: Record<ImportStatus, string> = {
  queued: "status-pending",
  parsing: "status-pending",
  extracting: "status-pending",
  done: "status-confirmed",
  error: "status-conflict",
  skipped: "status-neutral",
};

function isRunning(status: ImportStatus): boolean {
  return status === "queued" || status === "parsing" || status === "extracting";
}

/** 固定并发上限的任务调度，单篇失败不影响其余任务 */
async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (cursor < items.length) {
        const current = items[cursor];
        cursor += 1;
        if (current === undefined) continue;
        await worker(current);
      }
    }
  );
  await Promise.all(runners);
}

export function PapersPage({ store }: { store: AppStore }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [tasks, setTasks] = useState<ImportTask[]>([]);
  const {
    papers, documents, navigate, auditResult, setSheetPaper,
    claim, failures,
    addPaper, addFailure, showToast, loadDemoCase, clearWorkspace,
  } = store;

  const comparableCount = auditResult.comparableStudyIds.length;
  const running = tasks.some((t) => isRunning(t.status));

  const handleImportClick = () => {
    fileRef.current?.click();
  };

  const updateTask = (id: string, patch: Partial<ImportTask>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
    );
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;

    // 结论范围不完整时不解析、不调用模型
    if (claim.scopeStatus !== "reviewable") {
      showToast("请先填写结论范围（研究结论 → 编辑）");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    if (files.length > MAX_BATCH) {
      showToast(`单次最多导入 ${MAX_BATCH} 篇，本次选择了 ${files.length} 篇`);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    const existingHashes = new Set(documents.map((d) => d.textHash));
    const batch: ImportTask[] = files.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      status: "queued",
      message: STATUS_LABEL.queued,
    }));
    setTasks(batch);

    const counters = { done: 0, error: 0, skipped: 0 };

    await runWithConcurrency(
      files.map((file, index) => ({ file, task: batch[index]! })),
      IMPORT_CONCURRENCY,
      async ({ file, task }) => {
        updateTask(task.id, { status: "parsing", message: "本地解析…" });

        let parsedDoc: PaperDocument | undefined;

        try {
          // Step 1: 浏览器端解析 PDF，文件本身不发出
          const parsed = await parsePDFFile(file);
          if (!parsed.ok) {
            counters.error += 1;
            addFailure({
              id: task.id,
              fileName: file.name,
              stage: "parse",
              message: parsed.error.message,
              file,
            });
            updateTask(task.id, {
              status: "error",
              message: parsed.error.message,
            });
            return;
          }

          const doc = parsed.document;
          parsedDoc = doc;

          // 同一 PDF 不重复调用模型
          if (existingHashes.has(doc.textHash)) {
            counters.skipped += 1;
            updateTask(task.id, {
              status: "skipped",
              message: "同一 PDF 已在工作区",
            });
            return;
          }
          existingHashes.add(doc.textHash);

          updateTask(task.id, {
            status: "extracting",
            message: `已解析 ${doc.numPages} 页，AI 抽取中…`,
          });

          // Step 2: 只发送抽取所需的页面文本
          const extractRes = await extractPaperDocument(doc, claim);

          if (extractRes.status === "error") {
            counters.error += 1;
            addFailure({
              id: task.id,
              fileName: file.name,
              stage: "extract",
              message: extractRes.message,
              file,
              document: doc,
            });
            updateTask(task.id, {
              status: "error",
              message: extractRes.message,
            });
            return;
          }

          // Step 3: 论文全文留在本地 IndexedDB，抽取结果进入审查
          addPaper(extractRes.study, extractRes.document);
          counters.done += 1;

          updateTask(task.id, {
            status: "done",
            message:
              extractRes.warnings > 0
                ? `已导入，${extractRes.warnings} 条引用待核验`
                : "已导入",
          });
        } catch (err) {
          counters.error += 1;
          const message = (err as Error).message;
          addFailure({
            id: task.id,
            fileName: file.name,
            stage: parsedDoc ? "extract" : "parse",
            message,
            file,
            ...(parsedDoc ? { document: parsedDoc } : {}),
          });
          updateTask(task.id, {
            status: "error",
            message,
          });
        }
      }
    );

    if (fileRef.current) fileRef.current.value = "";

    showToast(
      `导入完成：成功 ${counters.done} 篇` +
        (counters.error > 0 ? `，失败 ${counters.error} 篇` : "") +
        (counters.skipped > 0 ? `，跳过 ${counters.skipped} 篇` : "")
    );
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        style={{ display: "none" }}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) handleFiles(files);
        }}
      />

      <h1 className="page-title">{papers.length} 篇研究</h1>

      {tasks.length > 0 && (
        <div className="inline-alert">
          <strong>{running ? "正在批量导入" : "本次导入完成"}</strong>
          <div className="import-queue">
            {tasks.map((task) => (
              <div className={`import-task is-${task.status}`} key={task.id}>
                <span className="import-task-name">{task.name}</span>
                <span className={`status ${STATUS_CLASS[task.status]}`}>
                  {task.message || STATUS_LABEL[task.status]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!running && claim.scopeStatus !== "reviewable" && (
        <div className="inline-alert">
          <strong>先定义结论范围，再导入论文</strong>
          <p>
            论文会按人群 · 干预 · 对照 · 结局 · 时点逐项比对；范围未填写时无法判断可比性，抽取会被跳过。
          </p>
          <button
            className="button button-secondary"
            type="button"
            style={{ marginTop: 12 }}
            onClick={() => navigate("edit")}
          >
            去填写结论范围
          </button>
        </div>
      )}

      <div className="summary-line tint-block tint-scope">
        <span>{comparableCount} 篇可比</span>
        <span>·</span>
        <span>{papers.length - comparableCount} 篇不可比</span>
      </div>

      <button className="degradation-entry" type="button" onClick={() => navigate("failure")}>
        <span className="degradation-entry-icon"><AlertTriangle size={20} /></span>
        <span className="degradation-entry-copy">
          <strong>查看处理状态与降级选项</strong>
          <span>
            {failures.length > 0
              ? `${failures.length} 篇导入失败 · 可重试或人工补录`
              : "失败原因、重试与人工补录"}
          </span>
        </span>
        <span className="degradation-entry-arrow"><ChevronLeft size={16} /></span>
      </button>

      <div className="paper-list">
        {papers.length === 0 ? (
          <div style={{ padding: "32px 16px", textAlign: "center" }}>
            <p className="body-copy" style={{ color: "var(--ink-muted)", marginBottom: 16 }}>
              暂无研究。导入 PDF 开始审查，或加载演示案例快速体验。
            </p>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => { loadDemoCase(); showToast("已加载演示案例"); }}
            >
              加载演示案例
            </button>
          </div>
        ) : (
          papers.map((paper, index) => (
            <button
              key={paper.id + "-" + paper.paperId}
              className="paper-row"
              type="button"
              aria-label={`查看 ${paper.title}`}
              onClick={() => setSheetPaper(index)}
            >
              <span className="paper-index">{paper.id}</span>
              <span className="paper-main">
                <span className="paper-title">{paper.title}</span>
                <span className="paper-meta">{paper.meta}</span>
                <span className="paper-state">
                  <StatusBadge kind={paper.kind} label={paper.status} />
                  {paper.demo && <span className="demo-tag">演示数据</span>}
                  {paper.origin === "ai" && <span className="demo-tag">AI 抽取</span>}
                </span>
              </span>
            </button>
          ))
        )}
      </div>

      <button
        className="button button-primary primary-action"
        type="button"
        onClick={handleImportClick}
        disabled={running}
      >
        {running ? "导入中…" : "导入论文"}
      </button>
      <p className="meta">
        可一次选择最多 6 篇 PDF，最多 3 篇并行抽取；同一 PDF 会自动跳过。文件在本地解析、不上传，仅抽取所需的页面文本会临时发送给模型服务（≤20 MB、≤50 页）。
      </p>

      {/* 本地存储声明 + 清空工作区 */}
      <div style={{ marginTop: 24, padding: "16px 0", borderTop: "1px solid var(--rule)" }}>
        <p className="meta" style={{ marginBottom: 12 }}>
          工作区与 PDF 文本保存在当前浏览器（IndexedDB）；服务端不保存 PDF、结论或审查结果。
        </p>
        {papers.length > 0 && (
          <button
            className="button button-secondary"
            type="button"
            style={{ fontSize: 14, color: "var(--danger)" }}
            onClick={() => setShowClearConfirm(true)}
          >
            <Trash2 size={14} style={{ marginRight: 4 }} />
            清空工作区
          </button>
        )}
      </div>

      {/* 二次确认弹窗 */}
      {showClearConfirm && (
        <>
          <div className="sheet-scrim" onClick={() => setShowClearConfirm(false)} />
          <div style={{
            position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)",
            zIndex: 20, background: "var(--surface)", borderRadius: 16, padding: 24,
            maxWidth: 360, width: "calc(100% - 32px)", boxShadow: "0 8px 32px rgba(0,0,0,.15)",
          }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 18 }}>确认清空工作区？</h3>
            <p style={{ margin: "0 0 20px", color: "var(--ink-muted)", fontSize: 14 }}>
              将删除所有 {papers.length} 篇研究、结论范围和审查结果。此操作不可恢复。
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="button button-secondary"
                type="button"
                style={{ flex: 1 }}
                onClick={() => setShowClearConfirm(false)}
              >
                取消
              </button>
              <button
                className="button button-primary"
                type="button"
                style={{ flex: 1, background: "var(--danger)" }}
                onClick={async () => {
                  await clearWorkspace();
                  setShowClearConfirm(false);
                  showToast("工作区已清空");
                }}
              >
                确认清空
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
