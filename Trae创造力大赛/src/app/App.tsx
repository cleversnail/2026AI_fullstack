import { useEffect } from "react";
import {
  FileText, Files, GitCompare, ClipboardCheck,
  ChevronLeft, MoreHorizontal, Check, Bookmark, CheckCircle2, Clock, XCircle, AlertTriangle
} from "lucide-react";
import { useAppStore, type AppStore, type PageKey } from "../store/useAppStore.js";
import { HomePage } from "../pages/HomePage.js";
import { EditPage } from "../pages/EditPage.js";
import { PapersPage } from "../pages/PapersPage.js";
import { ComparePage } from "../pages/ComparePage.js";
import { ReviewPage } from "../pages/ReviewPage.js";
import { ReportPage } from "../pages/ReportPage.js";
import { FailurePage } from "../pages/FailurePage.js";
import { EvidenceSheet } from "../pages/EvidenceSheet.js";

const navItems: { label: string; icon: typeof FileText; page: PageKey }[] = [
  { label: "研究结论", icon: FileText, page: "home" },
  { label: "论文", icon: Files, page: "papers" },
  { label: "比对", icon: GitCompare, page: "compare" },
  { label: "审查", icon: ClipboardCheck, page: "review" },
];

function Topbar({ store }: { store: AppStore }) {
  const { page, navigate, saved } = store;
  const noTabs = page === "edit" || page === "report";

  if (page === "home") {
    return (
      <header className="topbar">
        <span className="brand">证衡</span>
        <div className="top-context">
          <span className="top-title">给一句医学结论做“证据体检”</span>
        </div>
        <span className="saved" title="已保存到本地">
          {saved ? <Check size={14} /> : <Bookmark size={14} />}
          <span>已保存</span>
        </span>
      </header>
    );
  }

  if (page === "report") {
    return (
      <header className="topbar">
        <button className="icon-button od-touch" onClick={() => navigate("review")} aria-label="返回">
          <ChevronLeft size={20} />
        </button>
        <span className="brand">证衡</span>
        <div className="top-context">
          <span className="top-title">报告预览</span>
        </div>
        <button className="icon-button od-touch" onClick={() => store.showToast("报告已保存在当前工作区")} aria-label="更多操作">
          <MoreHorizontal size={20} />
        </button>
      </header>
    );
  }

  return (
    <header className="topbar">
      {noTabs && (
        <button className="icon-button od-touch" onClick={() => navigate("home")} aria-label="返回">
          <ChevronLeft size={20} />
        </button>
      )}
      {!noTabs && <span className="brand">证衡</span>}
      <div className="top-context">
        <span className="top-title">{navItems.find(n => n.page === page)?.label ?? "证衡"}</span>
      </div>
      <span className="saved">{saved ? <Check size={14} /> : <Bookmark size={14} />}<span>已保存</span></span>
    </header>
  );
}

function BottomNav({ store }: { store: AppStore }) {
  const { page, currentTab, navigate } = store;
  const activeLabel = navItems.find(n => n.page === page)?.label ?? currentTab;
  return (
    <nav className="bottom-nav" aria-label="主导航">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = activeLabel === item.label;
        return (
          <button
            key={item.page}
            className="tab-button"
            type="button"
            onClick={() => navigate(item.page)}
            aria-current={active ? "page" : undefined}
          >
            <span className="tab-icon"><Icon size={20} /></span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default function App() {
  const store = useAppStore();
  const { page, sheetPaper, toast, closeSheet } = store;

  const noTabs = page === "edit" || page === "report";

  let Page = HomePage;
  switch (page) {
    case "home": Page = HomePage; break;
    case "edit": Page = EditPage; break;
    case "papers": Page = PapersPage; break;
    case "compare": Page = ComparePage; break;
    case "review": Page = ReviewPage; break;
    case "report": Page = ReportPage; break;
    case "failure": Page = FailurePage; break;
  }

  // 键盘 ESC 关闭 sheet
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && sheetPaper !== null) closeSheet();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetPaper, closeSheet]);

  return (
    <div className="app-shell">
      <section className={`app-screen ${noTabs ? "no-tabs" : ""} ${page === "home" ? "home-screen" : ""}`}>
        <Topbar store={store} />
        <main className="scroll-area" id="page-scroll">
          <div className={`content ${page === "compare" || page === "report" ? "wide" : ""}`}>
            <Page store={store} />
          </div>
        </main>
        {!noTabs && <BottomNav store={store} />}
      </section>

      {sheetPaper !== null && <EvidenceSheet store={store} />}

      {toast && (
        <div className="toast" role="status">{toast}</div>
      )}
    </div>
  );
}

// 辅助：状态徽章
export function StatusBadge({ kind, label }: { kind: "confirmed" | "pending" | "missing" | "conflict" | "neutral"; label: string }) {
  const Icon = kind === "confirmed" ? CheckCircle2
    : kind === "pending" ? Clock
    : kind === "missing" ? XCircle
    : kind === "conflict" ? AlertTriangle
    : XCircle;
  const cls = kind === "confirmed" ? "status-confirmed"
    : kind === "pending" ? "status-pending"
    : kind === "missing" ? "status-missing"
    : kind === "conflict" ? "status-conflict"
    : "status-neutral";
  return (
    <span className={`status ${cls}`}>
      <Icon size={14} />
      {label}
    </span>
  );
}
