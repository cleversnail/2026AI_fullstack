import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  ClaimSpec,
  StudyRecord,
  AuditResult,
  PaperDocument,
} from "@shared/contracts/index.js";

interface WorkspaceValue {
  claim: ClaimSpec;
  studies: StudyRecord[];
  auditResult: AuditResult;
  documents: PaperDocument[];
}

interface ZhengHeDB extends DBSchema {
  workspace: {
    key: string;
    value: WorkspaceValue;
  };
}

const DB_NAME = "zhenghc-workspace";
const STORE_NAME = "workspace";
const WORKSPACE_KEY = "current";

let dbPromise: Promise<IDBPDatabase<ZhengHeDB>> | null = null;

function getDB(): Promise<IDBPDatabase<ZhengHeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ZhengHeDB>(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export type PersistedWorkspace = WorkspaceValue;

/** 读取工作区 */
export async function loadWorkspace(): Promise<PersistedWorkspace | null> {
  try {
    const db = await getDB();
    const data = await db.get(STORE_NAME, WORKSPACE_KEY);
    if (data?.claim && data?.studies && data?.auditResult) {
      return {
        claim: data.claim,
        studies: data.studies,
        auditResult: data.auditResult,
        // 旧版本工作区没有 documents 字段
        documents: data.documents ?? [],
      };
    }
  } catch (err) {
    console.warn("[IndexedDB] 读取失败:", err);
  }
  return null;
}

/** 保存工作区 */
export async function saveWorkspace(data: PersistedWorkspace): Promise<void> {
  try {
    const db = await getDB();
    await db.put(STORE_NAME, data, WORKSPACE_KEY);
  } catch (err) {
    console.warn("[IndexedDB] 保存失败:", err);
  }
}

/** 清空工作区 */
export async function clearWorkspace(): Promise<void> {
  try {
    const db = await getDB();
    await db.delete(STORE_NAME, WORKSPACE_KEY);
  } catch (err) {
    console.warn("[IndexedDB] 清空失败:", err);
  }
}
