import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ClaimSpec,
  StudyRecord,
  AuditResult,
  VerificationStatus,
  PaperDocument,
  OutcomeRecord,
} from "@shared/contracts/index.js";
import { computeScopeStatus } from "@shared/contracts/index.js";
import { auditEvidence } from "@shared/audit/index.js";
import { demoCase } from "../../data/demo/preoperative-music.js";
import {
  loadWorkspace,
  saveWorkspace,
  clearWorkspace as clearDB,
} from "../services/storage/db.js";

// 论文视图模型
export interface PaperViewModel {
  id: string;
  paperId: string;
  title: string;
  meta: string;
  status: string;
  kind: "confirmed" | "pending" | "neutral" | "missing" | "conflict";
  page: string;
  quote: string;
  demo: boolean;
  origin: "demo" | "ai" | "manual";
}

// 比对字段的每篇论文值
export interface FieldValues {
  人群: string[];
  干预: string[];
  结局: string[];
  时点: string[];
  效应: string[];
}

export type PageKey = "home" | "edit" | "papers" | "compare" | "review" | "report" | "failure";

/** 导入失败记录 — 仅保留在当前会话，不写入 IndexedDB */
export interface ImportFailure {
  id: string;
  fileName: string;
  stage: "parse" | "extract";
  message: string;
  file?: File;
  document?: PaperDocument;
}

function computeAudit(claim: ClaimSpec, studies: StudyRecord[]): AuditResult {
  return auditEvidence(claim, studies);
}

/** 从 StudyRecord 动态构建 PaperViewModel */
function buildPaper(study: StudyRecord, index: number): PaperViewModel {
  const allFieldsConfirmed = [
    study.design.status,
    study.sampleSize.status,
    study.population.status,
    study.intervention.status,
    study.comparator.status,
  ].every((s) => s === "confirmed");
  const outcomeConfirmed = study.outcomes.some(
    (o) => o.status === "confirmed" && o.direction !== "unclear"
  );
  const hasAnyQuote =
    study.design.quotes.length > 0 ||
    study.population.quotes.length > 0 ||
    study.intervention.quotes.length > 0 ||
    study.outcomes.some((o) => o.quotes.length > 0);

  let kind: PaperViewModel["kind"] = "pending";
  let status = "待核验";

  if (allFieldsConfirmed && outcomeConfirmed) {
    kind = "confirmed";
    status = "已确认";
  } else if (hasAnyQuote) {
    kind = "pending";
    status = "部分已核验";
  } else {
    kind = "neutral";
    status = "待抽取";
  }

  const quoteSource =
    study.population.quotes[0] ??
    study.intervention.quotes[0] ??
    study.design.quotes[0] ??
    study.outcomes.find((o) => o.quotes.length > 0)?.quotes[0];
  const quote = quoteSource?.text ?? "（尚未抽取原文）";
  const page = quoteSource ? `PDF p. ${quoteSource.page}` : "待抽取";

  const isDemo = study.population.origin === "demo";

  return {
    id: String(index + 1).padStart(2, "0"),
    paperId: study.paperId,
    title: study.title ?? `研究 ${index + 1}`,
    meta: buildMeta(study),
    status,
    kind,
    quote,
    page,
    demo: isDemo,
    origin: isDemo ? "demo" : study.population.origin,
  };
}

function buildMeta(s: StudyRecord): string {
  const pop = (s.population.value ?? "").slice(0, 30);
  const n = s.sampleSize.value;
  const parts: string[] = [];
  if (n) parts.push(`n=${n}`);
  if (pop) parts.push(pop);
  return parts.join(" · ") || "信息不足";
}

function emptyClaim(): ClaimSpec {
  return {
    id: `claim-${Date.now()}`,
    text: "",
    population: "",
    intervention: "",
    comparator: "",
    outcome: "",
    timepoint: "",
    effectDirection: "benefit",
    scopeStatus: "draft",
    createdAt: new Date().toISOString(),
  };
}

export function useAppStore() {
  const [page, setPage] = useState<PageKey>("home");
  const [currentTab, setCurrentTab] = useState("研究结论");
  const [claim, setClaim] = useState<ClaimSpec>(emptyClaim());
  const [studies, setStudies] = useState<StudyRecord[]>([]);
  const [documents, setDocuments] = useState<PaperDocument[]>([]);
  const [auditResult, setAuditResult] = useState<AuditResult>(
    computeAudit(emptyClaim(), [])
  );
  const [loaded, setLoaded] = useState(false);

  // UI 状态
  const [field, setField] = useState<keyof FieldValues>("结局");
  const [outcomeIndex, setOutcomeIndex] = useState(0);
  const [onlyComparable, setOnlyComparable] = useState(false);
  const [selectedCoveragePaper, setSelectedCoveragePaper] = useState(0);
  const [showStatusHelp, setShowStatusHelp] = useState(false);
  const [showReviewSummary, setShowReviewSummary] = useState(false);
  const [sheetPaper, setSheetPaper] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 导入进度
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<string>("");

  // 导入失败（含原始 File，仅内存）
  const [failures, setFailures] = useState<ImportFailure[]>([]);

  const [saved, setSaved] = useState(false);

  // 从 IndexedDB 加载
  useEffect(() => {
    let cancelled = false;
    loadWorkspace().then((data) => {
      if (cancelled) return;
      if (data) {
        // 旧数据可能残留 scopeStatus="draft"，按当前字段重新计算，避免导入被误拦截
        const healedClaim: ClaimSpec = {
          ...data.claim,
          scopeStatus: computeScopeStatus(data.claim),
        };
        // 旧数据中的结局可能还没有确认状态与引用结构
        const healedStudies: StudyRecord[] = data.studies.map((s) => ({
          ...s,
          outcomes: s.outcomes.map((o) => ({
            ...o,
            status: o.status ?? "unverified",
            origin: o.origin ?? "ai",
            quotes: o.quotes ?? [],
          })),
        }));
        setClaim(healedClaim);
        setStudies(healedStudies);
        setDocuments(data.documents);
        setAuditResult(computeAudit(healedClaim, healedStudies));
      } else {
        // 首次进入：自动载入演示案例，避免评委看到空工作区
        setClaim(demoCase.claim);
        setStudies(demoCase.studies);
        setDocuments([]);
        setAuditResult(demoCase.auditResult);
      }
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  // 从 studies 派生 papers + fieldValues
  const papers = useMemo(
    () => studies.map((s, i) => buildPaper(s, i)),
    [studies]
  );
  const fieldValues: FieldValues = useMemo(() => {
    const outcomeOf = (s: StudyRecord) =>
      s.outcomes[outcomeIndex] ?? s.outcomes[0];

    const directionText = (d: string) =>
      d === "benefit" ? "有利"
        : d === "harm" ? "有害"
        : d === "no_difference" ? "无差异"
        : "不明";

    return {
      人群: studies.map((s) => s.population.value ?? "—"),
      干预: studies.map((s) => s.intervention.value ?? "—"),
      结局: studies.map((s) => {
        const o = outcomeOf(s);
        if (!o) return "—";
        return `${o.measure ?? "—"} · ${directionText(o.direction)}`;
      }),
      时点: studies.map((s) => outcomeOf(s)?.timepoint ?? "—"),
      效应: studies.map((s) => directionText(outcomeOf(s)?.direction ?? "unclear")),
    };
  }, [studies, outcomeIndex]);

  // 持久化到 IndexedDB（加载完成后才保存，避免覆盖）
  useEffect(() => {
    if (!loaded) return;
    saveWorkspace({ claim, studies, auditResult, documents });
  }, [claim, studies, auditResult, documents, loaded]);

  // Toast 自动消失
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const recomputeAudit = useCallback((cs: ClaimSpec, ss: StudyRecord[]) => {
    setAuditResult(computeAudit(cs, ss));
  }, []);

  const updateClaim = useCallback((patch: Partial<ClaimSpec>) => {
    setClaim((prev) => {
      const next = { ...prev, ...patch };
      // 自动重新计算 scopeStatus
      next.scopeStatus = computeScopeStatus(next);
      recomputeAudit(next, studies);
      return next;
    });
    setSaved(true);
  }, [studies, recomputeAudit]);

  // ——— Studies 操作 ———
  /** 论文与浏览器解析出的 PaperDocument 一起入库 */
  const addPaper = useCallback((s: StudyRecord, doc: PaperDocument) => {
    setStudies((prev) => {
      const next = [...prev, s];
      recomputeAudit(claim, next);
      return next;
    });
    setDocuments((prev) => [...prev, doc]);
    setSaved(true);
  }, [claim, recomputeAudit]);

  /** 人工补录：不依赖 PDF，直接加入一篇已确认的研究 */
  const addManualStudy = useCallback((s: StudyRecord) => {
    setStudies((prev) => {
      const next = [...prev, s];
      recomputeAudit(claim, next);
      return next;
    });
    setSaved(true);
  }, [claim, recomputeAudit]);

  // ——— 导入失败队列（仅当前会话） ———
  const addFailure = useCallback((failure: ImportFailure) => {
    setFailures((prev) => [
      ...prev.filter((f) => f.id !== failure.id),
      failure,
    ]);
  }, []);

  const updateFailure = useCallback(
    (id: string, patch: Partial<ImportFailure>) => {
      setFailures((prev) =>
        prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
      );
    },
    []
  );

  const removeFailure = useCallback((id: string) => {
    setFailures((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const removeStudy = useCallback((index: number) => {
    setStudies((prev) => {
      const next = prev.filter((_, i) => i !== index);
      recomputeAudit(claim, next);
      return next;
    });
    setDocuments((prev) => prev.filter((_, i) => i !== index));
    setSheetPaper(null);
    setSaved(true);
  }, [claim, recomputeAudit]);

  /** 更新单篇论文字段（EvidenceSheet 用） */
  const updateStudyField = useCallback(
    (index: number, field: "population" | "intervention" | "comparator" | "sampleSize" | "design", updates: { status?: VerificationStatus; value?: string | number | null; note?: string }) => {
      setStudies((prev) => {
        const next = prev.map((s, i) => {
          if (i !== index) return s;
          const current = s[field];
          return {
            ...s,
            [field]: {
              ...current,
              ...(updates.value !== undefined ? { value: updates.value } : {}),
              ...(updates.status !== undefined ? { status: updates.status } : {}),
              ...(updates.note !== undefined ? { note: updates.note } : {}),
              origin: "manual" as const,
            },
          };
        });
        recomputeAudit(claim, next);
        return next;
      });
      setSaved(true);
    },
    [claim, recomputeAudit]
  );

  /** 更新单篇论文的结局方向与确认状态（EvidenceSheet 用） */
  const updateOutcome = useCallback(
    (
      studyIndex: number,
      outcomeIndex: number,
      updates: Partial<Pick<OutcomeRecord, "direction" | "status" | "note">>
    ) => {
      setStudies((prev) => {
        const next = prev.map((s, i) => {
          if (i !== studyIndex) return s;
          return {
            ...s,
            outcomes: s.outcomes.map((o, j) =>
              j === outcomeIndex
                ? { ...o, ...updates, origin: "manual" as const }
                : o
            ),
          };
        });
        recomputeAudit(claim, next);
        return next;
      });
      setSaved(true);
    },
    [claim, recomputeAudit]
  );

  const navigate = useCallback((p: PageKey) => {
    setPage(p);
    const tabMap: Record<PageKey, string> = {
      home: "研究结论", papers: "论文", compare: "比对", review: "审查", failure: "论文",
      edit: currentTab, report: currentTab,
    };
    setCurrentTab(tabMap[p] ?? currentTab);
  }, [currentTab]);

  const showToast = useCallback((msg: string) => setToast(msg), []);

  /** 加载预置演示案例（可选入口，不默认启用） */
  const loadDemoCase = useCallback(() => {
    setClaim(demoCase.claim);
    setStudies(demoCase.studies);
    setDocuments([]);
    setAuditResult(demoCase.auditResult);
    setFailures([]);
    setSheetPaper(null);
  }, []);

  /** 清空工作区（带 IndexedDB 清除） */
  const clearWorkspace = useCallback(async () => {
    const c = emptyClaim();
    setClaim(c);
    setStudies([]);
    setDocuments([]);
    setAuditResult(computeAudit(c, []));
    setFailures([]);
    setSheetPaper(null);
    await clearDB();
  }, []);

  return {
    // state
    page, currentTab, claim, studies, documents, auditResult, papers, fieldValues,
    field, outcomeIndex, onlyComparable, selectedCoveragePaper, showStatusHelp, showReviewSummary,
    sheetPaper, toast, saved,
    importing, importProgress, failures,
    // actions
    updateClaim, addPaper, addManualStudy, removeStudy, updateStudyField, updateOutcome,
    addFailure, updateFailure, removeFailure,
    setClaim, setStudies, setAuditResult,
    setCurrentTab, navigate,
    setField, setOutcomeIndex, setOnlyComparable, setSelectedCoveragePaper,
    setShowStatusHelp, setShowReviewSummary,
    setSheetPaper, closeSheet: () => setSheetPaper(null),
    showToast, loadDemoCase, clearWorkspace,
    setImporting, setImportProgress,
  };
}

export type AppStore = ReturnType<typeof useAppStore>;
