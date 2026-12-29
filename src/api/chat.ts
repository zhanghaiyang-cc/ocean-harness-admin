import { authHeaders } from "./index";
import type {
  ChatAttachment,
  ChatPayload,
  ChatScope,
  ResolvedUser,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

export interface ChatRunStart {
  run_id: string;
  session_id: string;
  user_id: string;
  user_created: boolean;
  status: string;
  last_seq: number;
  stream_url: string;
}

export interface ChatRunSnapshot {
  run_id: string;
  session_id: string;
  agent_id: string;
  scenario_id: string;
  status: string;
  pipeline: string;
  action: string;
  user_message_id: number | null;
  message_id: number | null;
  error: string;
  request_id: string;
  trace_id: string;
  duration_ms: number;
  last_seq: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string | null;
}

export interface RunEventHandlers {
  onEvent: (event: string, data: Record<string, unknown>, seq: number) => void;
  signal?: AbortSignal;
}

async function parseError(response: Response): Promise<string> {
  let detail = `HTTP ${response.status}`;
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") detail = body.detail;
  } catch {
    /* ignore non-json error body */
  }
  return detail;
}

export async function listScopes(): Promise<{ items: ChatScope[] }> {
  const response = await fetch(`${API_BASE}/chat/scopes`, {
    headers: authHeaders(),
  });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()) as { items: ChatScope[] };
}

export async function resolveUser(payload: {
  user_id: string;
  api_key_id?: string;
}): Promise<ResolvedUser> {
  const response = await fetch(`${API_BASE}/chat/users/resolve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()) as ResolvedUser;
}

export async function uploadAttachment(
  file: File,
  payload: { user_id: string; api_key_id?: string },
): Promise<ChatAttachment> {
  const form = new FormData();
  form.append("file", file);
  form.append("user_id", payload.user_id);
  if (payload.api_key_id) form.append("api_key_id", payload.api_key_id);
  const response = await fetch(`${API_BASE}/chat/attachments`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()) as ChatAttachment;
}

export async function startRun(payload: ChatPayload): Promise<ChatRunStart> {  const response = await fetch(`${API_BASE}/chat/runs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()) as ChatRunStart;
}

export async function getRun(runId: string): Promise<ChatRunSnapshot> {
  const response = await fetch(`${API_BASE}/chat/runs/${runId}`, {
    headers: authHeaders(),
  });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()) as ChatRunSnapshot;
}

export async function cancelRun(runId: string): Promise<ChatRunSnapshot> {
  const response = await fetch(`${API_BASE}/chat/runs/${runId}/cancel`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()) as ChatRunSnapshot;
}

export async function subscribeRun(
  runId: string,
  lastEventId: number,
  handlers: RunEventHandlers,
): Promise<void> {
  const response = await fetch(
    `${API_BASE}/chat/runs/${runId}/events?last_event_id=${lastEventId}`,
    {
      headers: { Accept: "text/event-stream", ...authHeaders() },
      signal: handlers.signal,
    },
  );
  if (!response.ok || !response.body) {
    throw new Error(await parseError(response));
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      let event = "message";
      let seq = 0;
      const dataLines: string[] = [];
      for (const line of chunk.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("id:")) seq = Number(line.slice(3).trim()) || 0;
        if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length) {
        try {
          handlers.onEvent(event, JSON.parse(dataLines.join("\n")), seq);
        } catch {
          handlers.onEvent(event, { raw: dataLines.join("\n") }, seq);
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}