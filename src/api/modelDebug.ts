import { authHeaders } from "./index";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

export interface ModelDebugMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelDebugPayload {
  messages: ModelDebugMessage[];
  model_name?: string;
  base_url?: string;
  temperature?: number | null;
  max_tokens?: number | null;
  reasoning_level?: string;
  reasoning_param_style?: string;
}

export interface ModelDebugHandlers {
  onEvent: (event: string, data: Record<string, unknown>) => void;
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

export async function streamModelDebug(
  providerId: number,
  payload: ModelDebugPayload,
  handlers: ModelDebugHandlers,
): Promise<void> {
  const response = await fetch(`${API_BASE}/llm/providers/${providerId}/debug-chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
    signal: handlers.signal,
  });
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
      const dataLines: string[] = [];
      for (const line of chunk.split("\n")) {
        if (line.startsWith(":")) continue;
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length) {
        try {
          handlers.onEvent(event, JSON.parse(dataLines.join("\n")));
        } catch {
          handlers.onEvent(event, { raw: dataLines.join("\n") });
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
