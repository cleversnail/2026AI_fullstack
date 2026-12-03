/**
 * API Client — 前端 /api proxy 下的 fetch 封装
 *
 * Vite dev server 已配置 /api → http://127.0.0.1:8787
 * 生产环境（如果同服务）直接 /api
 */
import type {
  APIRequest,
  APIResponse,
  HealthResponse,
  StudyRecord,
} from "@shared/contracts/index.js";

const API = "/api";

export async function getHealth(): Promise<HealthResponse> {
  const resp = await fetch(`${API}/health`);
  return resp.json();
}

export async function extractStudy(
  req: APIRequest
): Promise<{
  ok: boolean;
  data?: {
    studyRecord: StudyRecord;
    warnings: string[];
  };
  error?: APIResponse["error"];
  meta: APIResponse["meta"];
}> {
  const resp = await fetch(`${API}/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  return resp.json();
}
