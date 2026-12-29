import { useEffect, useRef, useState } from "react";
import {
  Avatar,
  Button,
  Card,
  Input,
  List,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from "antd";
import {
  BranchesOutlined,
  ClearOutlined,
  MessageOutlined,
  PaperClipOutlined,
  RobotOutlined,
  SaveOutlined,
  SendOutlined,
  StopOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { formatTime } from "../utils/format";
import { useLocation, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import {
  cancelRun,
  getRun,
  listScopes,
  resolveUser,
  startRun,
  subscribeRun,
  uploadAttachment,
} from "../api/chat";
import type {
  Agent,
  ChatAttachment,
  ChatScope,
  ChatSession,
  ChatSessionDetail,
  ChatTraceState,
  ChatTraceStep,
  ChatTraceThinking,
  Scenario,
} from "../api/types";
import { AttachmentList } from "../components/AttachmentList";
import { ChatProcessPanel } from "../components/ChatProcessPanel";
import { CopyableId } from "../components/CopyableId";
import { MessageContent } from "../components/MessageContent";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

interface ChatBubble {
  key: string;
  role: "user" | "assistant";
  content: string;
  action?: string;
  terminal?: {
    kind?: string;
    code?: string;
    reason?: string;
    ticketId?: string;
    status?: string;
  };
  time: string;
  attachments?: ChatAttachment[];
  trace?: ChatTraceState;
  origin?: string;
}

function emptyTrace(): ChatTraceState {
  return { steps: [], thinking: [], suppressed: false };
}

function numberOrZero(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function stepFromPayload(data: Record<string, unknown>, key: string): ChatTraceStep {
  return {
    key,
    stage: String(data.stage || ""),
    title: String(data.title || data.stage || ""),
    status: data.status ? String(data.status) : undefined,
    durationMs: numberOrZero(data.duration_ms),
    elapsedMs: numberOrZero(data.elapsed_ms),
    tool: data.tool ? String(data.tool) : undefined,
    toolCount: numberOrZero(data.tool_count),
    resultCount:
      data.result_count === null || data.result_count === undefined
        ? null
        : numberOrZero(data.result_count),
    stepCount: numberOrZero(data.step_count),
    reused: Boolean(data.reused),
    retryCount: numberOrZero(data.retry_count),
    errorCode: data.error_code ? String(data.error_code) : undefined,
    summary: data.summary ? String(data.summary) : undefined,
  };
}

function thinkingFromPayload(
  data: Record<string, unknown>,
  key: string,
): ChatTraceThinking | null {
  if (data.suppressed) return null;
  const text = String(data.text || "");
  if (!text) return null;
  return {
    key,
    callPoint: String(data.call_point || data.stage || ""),
    text,
  };
}

function traceFromMessage(trace: unknown): ChatTraceState | undefined {
  if (!trace || typeof trace !== "object") return undefined;
  const raw = (trace as Record<string, unknown>).display_trace;
  if (!raw || typeof raw !== "object") return undefined;
  const data = raw as Record<string, unknown>;
  const stepsRaw = Array.isArray(data.steps) ? data.steps : [];
  const thinkingRaw = Array.isArray(data.thinking) ? data.thinking : [];
  const steps = stepsRaw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object",
    )
    .map((item, index) =>
      stepFromPayload(item, `history-step-${index}-${String(item.stage || "")}`),
    );
  const thinking = thinkingRaw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object",
    )
    .map((item, index) => thinkingFromPayload(item, `history-think-${index}`))
    .filter((item): item is ChatTraceThinking => item !== null);
  const suppressed = Boolean(data.suppressed);
  if (!steps.length && !thinking.length && !suppressed) return undefined;
  return {
    steps,
    thinking,
    suppressed,
    suppressedReason: data.suppressed_reason
      ? String(data.suppressed_reason)
      : undefined,
  };
}

function terminalFromMessage(
  trace: unknown,
  contentType: string,
): ChatBubble["terminal"] | undefined {
  const raw =
    trace && typeof trace === "object"
      ? (trace as Record<string, unknown>).terminal
      : undefined;
  const data =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!data) {
    if (contentType === "terminal_handoff") return { kind: "handoff" };
    if (contentType === "terminal_refuse") return { kind: "refuse" };
    return undefined;
  }
  const kind = data.kind
    ? String(data.kind)
    : contentType === "terminal_handoff"
      ? "handoff"
      : contentType === "terminal_refuse"
        ? "refuse"
        : "";
  if (!kind) return undefined;
  return {
    kind,
    code: data.code ? String(data.code) : undefined,
    reason: data.reason ? String(data.reason) : undefined,
    ticketId: data.ticket_id ? String(data.ticket_id) : undefined,
    status: data.status ? String(data.status) : undefined,
  };
}

const ADMIN_DEBUG_SCOPE_ID = "admin_debug";
const FALLBACK_SCOPE: ChatScope = {
  id: ADMIN_DEBUG_SCOPE_ID,
  name: "后台调试（内部）",
};
const MAX_ATTACHMENTS = 6;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const QUICK_PROMPTS = ["介绍一下六段管道", "现在几点", "我要退款"];
const REQUIRED_SLOT_COUNT = 2;

const CHAT_DEBUG_KEY = "ocean-harness.chat-debug";

interface ChatDebugState {
  agentId: string;
  scenarioId: string;
  sessionId: string;
  apiKeyId: string;
  runId: string;
  lastSeq: number;
}

const EMPTY_DEBUG_STATE: ChatDebugState = {
  agentId: "",
  scenarioId: "",
  sessionId: "",
  apiKeyId: "",
  runId: "",
  lastSeq: 0,
};

let cachedDebugState = loadDebugState();

function loadDebugState(): ChatDebugState {
  try {
    const raw = localStorage.getItem(CHAT_DEBUG_KEY);
    if (!raw) return EMPTY_DEBUG_STATE;
    const parsed = JSON.parse(raw) as Partial<ChatDebugState>;
    return {
      agentId: parsed.agentId || "",
      scenarioId: parsed.scenarioId || "",
      sessionId: parsed.sessionId || "",
      apiKeyId: parsed.apiKeyId || "",
      runId: parsed.runId || "",
      lastSeq: Number(parsed.lastSeq) || 0,
    };
  } catch {
    return EMPTY_DEBUG_STATE;
  }
}

function saveDebugState(patch: Partial<ChatDebugState>) {
  cachedDebugState = { ...cachedDebugState, ...patch };
  try {
    localStorage.setItem(CHAT_DEBUG_KEY, JSON.stringify(cachedDebugState));
  } catch {
    /* storage unavailable */
  }
}

export function ChatPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: adminUser, can } = useAuth();
  // 调试用户固定为当前管理员：按业务 ID 映射到平台终端用户，管理员无需填写。
  const adminUserRef = adminUser ? `admin:${adminUser.id}` : "";
  const [restored] = useState<ChatDebugState>(() => {
    const query = new URLSearchParams(location.search);
    const queryAgent = query.get("agent_id") || "";
    const queryScenario = query.get("scenario_id") || "";
    if (!queryAgent && !queryScenario) return cachedDebugState;
    // 从场景页「去调试」进来时以查询参数为准；同 Agent/场景则保留上次的会话与运行。
    const sameAgent = !queryAgent || queryAgent === cachedDebugState.agentId;
    const sameScenario = !queryScenario || queryScenario === cachedDebugState.scenarioId;
    if (sameAgent && sameScenario) return cachedDebugState;
    return { ...EMPTY_DEBUG_STATE, agentId: queryAgent, scenarioId: queryScenario };
  });
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentId, setAgentId] = useState("");
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [scenarioId, setScenarioId] = useState(restored.scenarioId);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [loadingMoreSessions, setLoadingMoreSessions] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [runId, setRunId] = useState(restored.runId);
  const [userId, setUserId] = useState("");
  const [sessionInput, setSessionInput] = useState(restored.sessionId);
  const [scopes, setScopes] = useState<ChatScope[]>([FALLBACK_SCOPE]);
  const [apiKeyId, setApiKeyId] = useState(restored.apiKeyId || ADMIN_DEBUG_SCOPE_ID);
  const [scopeLocked, setScopeLocked] = useState(false);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [savingIds, setSavingIds] = useState(false);
  const [bubbles, setBubbles] = useState<ChatBubble[]>([]);
  const [liveTrace, setLiveTrace] = useState<ChatTraceState>(emptyTrace);
  const liveTraceRef = useRef<ChatTraceState>(emptyTrace());
  const traceSeqRef = useRef(0);
  const traceAttachedRef = useRef(false);
  const [streamText, setStreamText] = useState("");
  const [status, setStatus] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // 本轮尚未产出任何 delta/message 时才展示思考占位，避免回复落地后占位气泡再闪一次。
  const [awaitingReply, setAwaitingReply] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef("");
  const runIdRef = useRef(restored.runId);
  const lastSeqRef = useRef(restored.lastSeq);
  const restoreAttemptedRef = useRef(false);
  const pendingLoadRef = useRef<ChatSessionDetail | null>(null);
  const composingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const scenario = scenarios.find((item) => item.id === scenarioId);
  const agent = agents.find((item) => item.id === agentId);
  const welcomePreview =
    !sessionId && !bubbles.some((item) => item.key === "welcome-preview")
      ? (scenario?.welcome_message || "").trim()
      : "";
  const displayBubbles: ChatBubble[] = welcomePreview
    ? [
        {
          key: "welcome-preview",
          role: "assistant",
          content: welcomePreview,
          action: "welcome",
          time: "",
        },
        ...bubbles,
      ]
    : bubbles;

  useEffect(() => {
    listScopes()
      .then((result) => {
        const items = result.items.length ? result.items : [FALLBACK_SCOPE];
        if (!items.some((item) => item.id === ADMIN_DEBUG_SCOPE_ID)) {
          items.unshift(FALLBACK_SCOPE);
        }
        setScopes(items);
        setApiKeyId((current) => current || ADMIN_DEBUG_SCOPE_ID);
      })
      .catch(() => {
        setScopes([FALLBACK_SCOPE]);
        setApiKeyId((current) => current || ADMIN_DEBUG_SCOPE_ID);
      });
  }, []);

  useEffect(() => {
    if (!adminUserRef || sessionId) return;
    let cancelled = false;
    resolveUser({
      user_id: adminUserRef,
      api_key_id: apiKeyId || ADMIN_DEBUG_SCOPE_ID,
    })
      .then((resolved) => {
        if (cancelled) return;
        setUserId(resolved.user_id);
        if (resolved.api_key_id) {
          setApiKeyId(resolved.api_key_id);
          saveDebugState({ apiKeyId: resolved.api_key_id });
        }
      })
      .catch((error) => {
        if (!cancelled) message.error(getErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [adminUserRef, apiKeyId, sessionId]);

  useEffect(() => {
    api.agents
      .list()
      .then((result) => {
        setAgents(result.items);
        const query = new URLSearchParams(location.search);
        const queryAgent = query.get("agent_id");
        const queryScenario = query.get("scenario_id");
        const restoredAgent = result.items.some((item) => item.id === restored.agentId)
          ? restored.agentId
          : "";
        const nextAgent = queryAgent || restoredAgent || result.items[0]?.id || "";
        setAgentId(nextAgent);
        if (queryScenario) setScenarioId(queryScenario);
        if (queryAgent || queryScenario) {
          saveDebugState({ agentId: nextAgent, scenarioId: queryScenario || "", sessionId: "" });
        }
      })
      .catch((error) => message.error(getErrorMessage(error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyDetail(detail: ChatSessionDetail) {
    const nextUserId = detail.session.user_id || "";
    sessionIdRef.current = detail.session.id;
    setSessionId(detail.session.id);
    setSessionInput(detail.session.id);
    setUserId(nextUserId);
    const boundScope = detail.session.api_key_id || "";
    if (boundScope) {
      setApiKeyId(boundScope);
    }
    setScopeLocked(Boolean(boundScope));
    setBubbles(
      detail.messages.map((item) => {
        const traceRecord = item.trace as Record<string, unknown> | null;
        return {
          key: String(item.id),
          role: item.role === "assistant" ? "assistant" : "user",
          content: item.content,
          action: (traceRecord as { action?: string } | null)?.action,
          terminal: terminalFromMessage(item.trace, item.content_type),
          time: formatTime(item.created_at, "HH:mm"),
          attachments: item.attachments,
          trace: item.role === "assistant" ? traceFromMessage(item.trace) : undefined,
          origin: item.origin,
        };
      }),
    );
    setAttachments([]);
    setScenarioId(detail.session.scenario_id || "");
    setStreamText("");
    resetTrace();
    setAwaitingReply(false);
    saveDebugState({
      agentId: detail.session.agent_id || agentId,
      scenarioId: detail.session.scenario_id || "",
      sessionId: detail.session.id,
      apiKeyId: boundScope || apiKeyId,
      runId: runIdRef.current,
      lastSeq: lastSeqRef.current,
    });
  }

  async function restoreSession(id: string) {
    runIdRef.current = "";
    lastSeqRef.current = 0;
    setRunId("");
    try {
      const detail = await api.sessions.detail(id);
      applyOrSwitch(detail);
    } catch {
      saveDebugState({ sessionId: "", runId: "", lastSeq: 0 });
      sessionIdRef.current = "";
      setSessionId("");
      setSessionInput("");
    }
  }

  async function restoreRun(runIdToRestore: string, sessionIdToRestore: string) {
    try {
      const run = await getRun(runIdToRestore);
      const targetSession = run.session_id || sessionIdToRestore;
      if (run.status !== "running") {
        if (run.status === "aborted" || run.status === "error") {
          message.warning(
            `上一次运行已${run.status === "aborted" ? "中断" : "失败"}：${run.error || "无详情"}`,
          );
        }
        await restoreSession(targetSession);
        return;
      }
      if (!targetSession) return;
      const detail = await api.sessions.detail(targetSession);
      runIdRef.current = runIdToRestore;
      lastSeqRef.current = 0;
      applyOrSwitch(detail);
      setRunId(runIdToRestore);
      setSending(true);
      setAwaitingReply(true);
      setStatus("正在恢复运行…");
      saveDebugState({
        sessionId: targetSession,
        runId: runIdToRestore,
        lastSeq: 0,
      });
      await attachRun(runIdToRestore, 0);
    } catch {
      if (sessionIdToRestore) await restoreSession(sessionIdToRestore);
    }
  }

  function applyOrSwitch(detail: ChatSessionDetail) {
    if (detail.session.agent_id && detail.session.agent_id !== agentId) {
      pendingLoadRef.current = detail;
      sessionIdRef.current = detail.session.id;
      setSessionId(detail.session.id);
      setSessionInput(detail.session.id);
      setUserId(detail.session.user_id || "");
      setAgentId(detail.session.agent_id);
      return;
    }
    applyDetail(detail);
  }

  function switchAgent(next: string) {
    abortRef.current?.abort();
    const hadSession = Boolean(sessionIdRef.current);
    sessionIdRef.current = "";
    pendingLoadRef.current = null;
    runIdRef.current = "";
    lastSeqRef.current = 0;
    setAgentId(next);
    setSessionId("");
    setSessionInput("");
    setRunId("");
    setBubbles([]);
    setStreamText("");
    setAwaitingReply(false);
    setAttachments([]);
    setSessions([]);
    setSessionsTotal(0);
    if (hadSession) setUserId("");
    setScopeLocked(false);
    saveDebugState({ agentId: next, scenarioId: "", sessionId: "", runId: "", lastSeq: 0 });
  }

  useEffect(() => {
    if (!agentId) return;
    Promise.all([
      api.scenarios.list(agentId),
      api.sessions.list({ agent_id: agentId, offset: 0, limit: 50 }),
    ])
      .then(([scenarioResult, sessionResult]) => {
        setScenarios(scenarioResult.items);
        setSessions(sessionResult.items);
        setSessionsTotal(sessionResult.total);
        const pending = pendingLoadRef.current;
        if (pending) {
          pendingLoadRef.current = null;
          applyDetail(pending);
          return;
        }
        setScenarioId((current) => {
          if (sessionIdRef.current) return current;
          if (scenarioResult.items.some((item) => item.id === current)) return current;
          return scenarioResult.items[0]?.id || "";
        });
        if (!restoreAttemptedRef.current && !pendingLoadRef.current) {
          restoreAttemptedRef.current = true;
          if (restored.runId) {
            void restoreRun(restored.runId, restored.sessionId);
          } else if (restored.sessionId) {
            void restoreSession(restored.sessionId);
          }
        }
      })
      .catch((error) => message.error(getErrorMessage(error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [bubbles, displayBubbles, streamText, status]);

  useEffect(() => {
    // 卸载只断开订阅，服务端运行继续；只有「停止」才会取消运行。
    return () => abortRef.current?.abort();
  }, []);

  const refreshSessions = async (currentAgent = agentId) => {
    if (!currentAgent) return;
    try {
      const result = await api.sessions.list({
        agent_id: currentAgent,
        offset: 0,
        limit: 50,
      });
      setSessions(result.items);
      setSessionsTotal(result.total);
    } catch {
      /* non-critical */
    }
  };

  const loadMoreSessions = async () => {
    if (!agentId || loadingMoreSessions || sessions.length >= sessionsTotal) return;
    setLoadingMoreSessions(true);
    try {
      const result = await api.sessions.list({
        agent_id: agentId,
        offset: sessions.length,
        limit: 50,
      });
      setSessions((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...result.items.filter((item) => !seen.has(item.id))];
      });
      setSessionsTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoadingMoreSessions(false);
    }
  };

  const openSession = async (id: string) => {
    abortRef.current?.abort();
    runIdRef.current = "";
    lastSeqRef.current = 0;
    setRunId("");
    try {
      const detail = await api.sessions.detail(id);
      applyOrSwitch(detail);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const saveIds = async () => {
    const sid = sessionInput.trim();
    const hadSession = Boolean(sessionIdRef.current);
    if (!sid) {
      abortRef.current?.abort();
      sessionIdRef.current = "";
      runIdRef.current = "";
      lastSeqRef.current = 0;
      setSessionId("");
      setSessionInput("");
      setRunId("");
      if (hadSession) setUserId("");
      setAttachments([]);
      setBubbles([]);
      setStreamText("");
      setAwaitingReply(false);
      saveDebugState({ sessionId: "", runId: "", lastSeq: 0 });
      message.success("新会话已就绪，发送消息时将自动创建会话");
      return;
    }
    setSavingIds(true);
    try {
      const detail = await api.sessions.detail(sid);
      let bindUserId = "";
      if (!detail.session.user_id && adminUserRef && can(P.SESSION_MANAGE)) {
        const resolved = await resolveUser({
          user_id: adminUserRef,
          api_key_id: apiKeyId || ADMIN_DEBUG_SCOPE_ID,
        });
        bindUserId = resolved.user_id;
        setUserId(resolved.user_id);
      }
      if (!detail.session.user_id && bindUserId) {
        await api.sessions.bindUser(sid, bindUserId);
        detail.session.user_id = bindUserId;
      }
      if (!detail.session.user_id) {
        message.info("该会话尚未绑定用户，发送消息后将自动绑定当前管理员");
      }
      runIdRef.current = "";
      lastSeqRef.current = 0;
      setRunId("");
      applyOrSwitch(detail);
      message.success("已加载会话");
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingIds(false);
    }
  };

  const newSession = () => {
    abortRef.current?.abort();
    const hadSession = Boolean(sessionIdRef.current);
    sessionIdRef.current = "";
    runIdRef.current = "";
    lastSeqRef.current = 0;
    setSessionId("");
    setSessionInput("");
    setRunId("");
    if (hadSession) setUserId("");
    setAttachments([]);
    setScopeLocked(false);
    setBubbles([]);
    setStreamText("");
    setAwaitingReply(false);
    saveDebugState({ sessionId: "", runId: "", lastSeq: 0 });
  };

  const removeAttachment = (key: string) => {
    setAttachments((prev) => prev.filter((item) => item.key !== key));
  };

  const handleFiles = async (files: File[]) => {
    if (!files.length) return;
    if (!userId && !adminUserRef) {
      message.error("请先登录管理员账号再上传附件");
      return;
    }
    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      message.error(`单条消息最多 ${MAX_ATTACHMENTS} 个附件`);
      return;
    }
    setUploading(true);
    try {
      let effectiveUserId = userId;
      let effectiveScope = apiKeyId;
      if (!effectiveUserId) {
        try {
          const resolved = await resolveUser({
            user_id: adminUserRef,
            api_key_id: apiKeyId || ADMIN_DEBUG_SCOPE_ID,
          });
          effectiveUserId = resolved.user_id;
          effectiveScope = resolved.api_key_id || apiKeyId;
          setUserId(resolved.user_id);
          if (resolved.api_key_id) setApiKeyId(resolved.api_key_id);
        } catch (error) {
          message.error(getErrorMessage(error));
          return;
        }
      }
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          message.error(`${file.name} 超过 10MB`);
          continue;
        }
        try {
          const uploaded = await uploadAttachment(file, {
            user_id: effectiveUserId,
            api_key_id: effectiveScope || undefined,
          });
          setAttachments((prev) => [...prev, uploaded]);
        } catch (error) {
          message.error(`${file.name}：${getErrorMessage(error)}`);
        }
      }
    } finally {
      setUploading(false);
    }
  };

  const pushTrace = (updater: (prev: ChatTraceState) => ChatTraceState) => {
    const next = updater(liveTraceRef.current);
    liveTraceRef.current = next;
    setLiveTrace(next);
  };

  function resetTrace() {
    liveTraceRef.current = emptyTrace();
    setLiveTrace(liveTraceRef.current);
    traceSeqRef.current = 0;
    traceAttachedRef.current = false;
  }

  function handleRunEvent(event: string, data: Record<string, unknown>, seq: number) {
    if (event === "step") {
      if (seq > 0) {
        if (seq <= traceSeqRef.current) return;
        traceSeqRef.current = seq;
      }
      const step = stepFromPayload(
        data,
        `step-${seq || Date.now()}-${numberOrZero(data.elapsed_ms)}`,
      );
      pushTrace((prev) => ({ ...prev, steps: [...prev.steps, step] }));
      return;
    }
    if (event === "thinking") {
      if (seq > 0) {
        if (seq <= traceSeqRef.current) return;
        traceSeqRef.current = seq;
      }
      if (data.suppressed) {
        pushTrace((prev) => ({
          ...prev,
          suppressed: true,
          suppressedReason: data.reason ? String(data.reason) : undefined,
        }));
        return;
      }
      const block = thinkingFromPayload(
        data,
        `think-${seq || Date.now()}-${numberOrZero(data.index)}`,
      );
      if (!block) return;
      pushTrace((prev) => ({ ...prev, thinking: [...prev.thinking, block] }));
      return;
    }
    if (event === "run") {
      const nextRunId = String(data.run_id || "");
      if (nextRunId) {
        runIdRef.current = nextRunId;
        setRunId(nextRunId);
      }
      return;
    }
    if (event === "status") {
      setStatus(String(data.message || ""));
      return;
    }
    if (event === "delta") {
      setAwaitingReply(false);
      setStreamText((prev) => prev + String(data.text || ""));
      return;
    }
    if (event === "message") {
      setAwaitingReply(false);
      const snapshot = liveTraceRef.current;
      const attach =
        !traceAttachedRef.current &&
        (snapshot.steps.length > 0 || snapshot.thinking.length > 0 || snapshot.suppressed);
      if (attach) traceAttachedRef.current = true;
      setBubbles((prev) => [
        ...prev,
        {
          key: `${String(data.segment_id || Date.now())}-${prev.length}`,
          role: "assistant",
          content: String(data.content || ""),
          action: data.action ? String(data.action) : undefined,
          time: dayjs().format("HH:mm"),
          trace: attach ? snapshot : undefined,
        },
      ]);
      setStreamText("");
      return;
    }
    if (event === "done") {
      const nextSessionId = String(data.session_id || sessionIdRef.current);
      const nextUserId = String(data.user_id || "");
      sessionIdRef.current = nextSessionId;
      setSessionId(nextSessionId);
      setSessionInput(nextSessionId);
      if (nextUserId) {
        setUserId(nextUserId);
      }
      if (data.user_created) {
        message.info(`已自动创建用户 ${nextUserId}`);
      }
      if (String(data.status || "") === "aborted") {
        message.info("本轮已取消");
      }
      const terminalRaw = (data.terminal ?? null) as Record<string, unknown> | null;
      const terminalAction = String(data.action || "");
      if (terminalRaw && (terminalRaw.kind || terminalAction === "refuse" || terminalAction === "handoff")) {
        setBubbles((prev) => [
          ...prev,
          {
            key: `terminal-${Date.now()}`,
            role: "assistant",
            content: "",
            action: terminalAction,
            terminal: {
              kind: String(terminalRaw.kind || terminalAction),
              code: terminalRaw.code ? String(terminalRaw.code) : undefined,
              reason: terminalRaw.reason ? String(terminalRaw.reason) : undefined,
              ticketId: terminalRaw.ticket_id ? String(terminalRaw.ticket_id) : undefined,
              status: terminalRaw.status ? String(terminalRaw.status) : undefined,
            },
            time: dayjs().format("HH:mm"),
            trace: undefined,
          },
        ]);
      }
      runIdRef.current = "";
      setRunId("");
      lastSeqRef.current = 0;
      saveDebugState({
        agentId,
        scenarioId,
        sessionId: nextSessionId || sessionId,
        runId: "",
        lastSeq: 0,
      });
      resetTrace();
      setStatus("");
      setAwaitingReply(false);
      setSending(false);
      void refreshSessions();
      return;
    }
    if (event === "error") {
      message.error(String(data.message || "对话失败"));
      setStatus("");
      setAwaitingReply(false);
      setSending(false);
      runIdRef.current = "";
      setRunId("");
      lastSeqRef.current = 0;
      saveDebugState({ runId: "", lastSeq: 0 });
      resetTrace();
    }
  }

  const attachRun = async (targetRunId: string, fromSeq: number) => {
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await subscribeRun(targetRunId, fromSeq, {
        signal: controller.signal,
        onEvent: (event, data, seq) => {
          if (seq > 0) lastSeqRef.current = seq;
          handleRunEvent(event, data, seq);
        },
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        message.error(getErrorMessage(error));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setSending(false);
        setAwaitingReply(false);
        setStatus("");
        saveDebugState({ lastSeq: lastSeqRef.current });
      }
    }
  };

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if ((!text && attachments.length === 0) || !agentId || sending || uploading) return;
    if (sessionInput.trim() !== sessionId) {
      message.warning("会话 ID 已修改，请先点击保存");
      return;
    }
    if (!userId && !adminUserRef) {
      message.error("请先登录管理员账号");
      return;
    }
    const pendingAttachments = attachments;
    const currentScenario = scenarios.find((item) => item.id === scenarioId);
    const welcome = !sessionIdRef.current
      ? (currentScenario?.welcome_message || "").trim()
      : "";
    setInput("");
    setSending(true);
    setAwaitingReply(true);
    setStreamText("");
    setStatus("创建运行…");
    setBubbles((prev) => [
      ...prev,
      ...(welcome && !prev.some((item) => item.key === "welcome-preview")
        ? [
            {
              key: "welcome-preview",
              role: "assistant" as const,
              content: welcome,
              action: "welcome",
              time: dayjs().format("HH:mm"),
            },
          ]
        : []),
      {
        key: `u-${Date.now()}`,
        role: "user",
        content: text,
        time: dayjs().format("HH:mm"),
        attachments: pendingAttachments,
      },
    ]);

    lastSeqRef.current = 0;
    resetTrace();
    try {
      const started = await startRun({
        agent_id: agentId,
        scenario_id: scenarioId,
        session_id: sessionId,
        message: text,
        user_id: userId || adminUserRef,
        external_user_id: "admin-ui",
        api_key_id: apiKeyId,
        attachments: pendingAttachments.map(({ key, name, size, content_type }) => ({
          key,
          name,
          size,
          content_type,
        })),
      });
      setAttachments([]);
      sessionIdRef.current = started.session_id;
      setSessionId(started.session_id);
      setSessionInput(started.session_id);
      if (started.user_id) {
        setUserId(started.user_id);
      }
      if (started.user_created) {
        message.info(`已自动创建调试用户 ${started.user_id}`);
      }
      runIdRef.current = started.run_id;
      setRunId(started.run_id);
      lastSeqRef.current = started.last_seq || 0;
      // 先落本地，刷新页面后仍能凭 runId 续看
      saveDebugState({
        agentId,
        scenarioId,
        sessionId: started.session_id,
        runId: started.run_id,
        lastSeq: started.last_seq || 0,
      });
      void refreshSessions();
      await attachRun(started.run_id, started.last_seq || 0);
    } catch (error) {
      message.error(getErrorMessage(error));
      setSending(false);
      setAwaitingReply(false);
      setStatus("");
    }
  };

  const stop = () => {
    const targetRunId = runIdRef.current;
    abortRef.current?.abort();
    setSending(false);
    setAwaitingReply(false);
    setStatus("已取消");
    runIdRef.current = "";
    setRunId("");
    lastSeqRef.current = 0;
    saveDebugState({ runId: "", lastSeq: 0 });
    if (targetRunId) {
      cancelRun(targetRunId)
        .then(() => message.info("本轮已取消"))
        .catch((error) => message.error(getErrorMessage(error)))
        .finally(() => void refreshSessions());
    }
  };

  const hasPipeline = Boolean(
    scenario?.pipeline_slots &&
      Object.keys(scenario.pipeline_slots).length >= REQUIRED_SLOT_COUNT,
  );

  return (
    <div>
      <PageHeader
        title="对话调试"
        subtitle="场景须装配 ① 守门员与 ⑥ 回复收口插件后才能对话（②③④⑤ 为内置阶段）；会话 ID 选填，留空时发送消息会自动创建；调试用户默认为当前管理员"
        extra={
          <Button
            type="primary"
            icon={<BranchesOutlined />}
            disabled={!sessionId}
            onClick={() => navigate(`/sessions/${sessionId}/trace?from=chat`)}
          >
            查看 Trace
          </Button>
        }
      />

      <div className="chat-shell">
        <Card
          className="chat-sidebar"
          title={
            <Space size={8}>
              <MessageOutlined />
              会话
            </Space>
          }
          extra={
            <Button type="text" size="small" icon={<ClearOutlined />} onClick={newSession}>
              新会话
            </Button>
          }
        >
          <div className="chat-selectors">
            <Select
              style={{ width: "100%" }}
              placeholder="选择 Agent"
              value={agentId || undefined}
              disabled={Boolean(sessionId)}
              onChange={switchAgent}
              options={agents.map((item) => ({ value: item.id, label: item.name }))}
            />
            <Select
              style={{ width: "100%" }}
              placeholder="选择场景"
              value={scenarioId || undefined}
              disabled={Boolean(sessionId)}
              onChange={(next) => {
                setScenarioId(next);
                saveDebugState({ scenarioId: next });
              }}
              options={scenarios.map((item) => ({
                value: item.id,
                label: `${item.name}${item.pipeline_slots && Object.keys(item.pipeline_slots).length >= REQUIRED_SLOT_COUNT ? " · 管道" : " · 缺插件"}`,
              }))}
            />
            <Select
              style={{ width: "100%" }}
              placeholder="API Key 作用域"
              value={apiKeyId || undefined}
              disabled={scopeLocked || Boolean(sessionId)}
              onChange={(next) => {
                setApiKeyId(next);
                setUserId("");
                saveDebugState({ apiKeyId: next });
              }}
              options={scopes.map((item) => ({
                value: item.id,
                label: item.name || item.id.slice(0, 8),
              }))}
            />
            {sessionId ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                会话开始后不支持切换 Agent 或场景，请先点「新会话」
              </Typography.Text>
            ) : null}
          </div>
          <div className="chat-id-fields">
            <Input
              size="small"
              allowClear
              placeholder="会话 ID（选填）"
              value={sessionInput}
              onChange={(event) => setSessionInput(event.target.value)}
            />
            <Button
              size="small"
              block
              icon={<SaveOutlined />}
              loading={savingIds}
              onClick={() => void saveIds()}
            >
              保存
            </Button>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              调试用户：当前管理员
              {adminUser
                ? ` ${adminUser.display_name || adminUser.username}（ID ${adminUser.id}）`
                : ""}
            </Typography.Text>
          </div>
          <List
            dataSource={sessions}
            locale={{ emptyText: "暂无会话" }}
            renderItem={(item) => (
              <div
                className={`chat-session ${item.id === sessionId ? "active" : ""}`}
                onClick={() => void openSession(item.id)}
              >
                <div className="chat-session-title">{item.title || item.id.slice(0, 8)}</div>
                <div className="chat-session-meta">
                  {item.message_count || 0} 条 · {item.scenario_name || "默认"}
                  {item.running_run_id ? " · 运行中" : ""}
                  {item.user_id ? (
                    <>
                      {" · 用户 "}
                      <CopyableId value={item.user_id} />
                    </>
                  ) : ""}
                  {item.last_message_at ? ` · ${formatTime(item.last_message_at, "MM-DD HH:mm")}` : ""}
                </div>
              </div>
            )}
          />
          {sessions.length < sessionsTotal ? (
            <Button
              size="small"
              block
              type="link"
              loading={loadingMoreSessions}
              onClick={() => void loadMoreSessions()}
              style={{ marginTop: 8 }}
            >
              加载更多（{sessions.length} / {sessionsTotal}）
            </Button>
          ) : null}
        </Card>

        <Card className="chat-panel">
          <div className="chat-panel-head">
            <div>
              <div className="chat-title">{scenario?.name || "未选择场景"}</div>
              <div className="chat-sub">
                {agent?.name || "未选择 Agent"} · {hasPipeline ? "六段管道" : "缺管道插件"}
                {sessionId ? (
                  <>
                    {" · 会话 "}
                    <CopyableId value={sessionId} />
                  </>
                ) : (
                  " · 新会话"
                )}
                {runId ? (
                  <>
                    {" · run "}
                    <CopyableId value={runId} />
                  </>
                ) : ""}
                {userId ? (
                  <>
                    {" · 用户 "}
                    <CopyableId value={userId} />
                  </>
                ) : ""}
              </div>
            </div>
            <Tag color={sending ? "processing" : "default"}>{sending ? status || "运行中" : "空闲"}</Tag>
          </div>

          <div className="chat-messages" ref={scrollRef}>
            {displayBubbles.length === 0 && !streamText && !sending ? (
              <div className="chat-empty">
                <div className="chat-empty-icon">
                  <RobotOutlined />
                </div>
                <div className="chat-empty-title">发一条消息开始调试</div>
                <div className="chat-empty-sub">
                  会实时展示 status / step / thinking / delta / message 事件
                </div>
                <div className="quick-prompts">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button key={prompt} className="quick-prompt" onClick={() => setInput(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {displayBubbles.map((item) => (
              <div key={item.key} className={`chat-message ${item.role}`}>
                <Avatar
                  className="chat-avatar"
                  size={30}
                  icon={item.role === "assistant" ? <RobotOutlined /> : <UserOutlined />}
                />
                <div className="chat-bubble-wrap">
                  {item.trace ? <ChatProcessPanel trace={item.trace} /> : null}
                  {item.origin === "pending" ? (
                    <Tag className="chat-origin-tag" color="orange">
                      待消费
                    </Tag>
                  ) : item.origin === "human" ? (
                    <Tag className="chat-origin-tag" color="blue">
                      人工
                    </Tag>
                  ) : null}
                  <div className="chat-bubble">
                    {item.terminal ? (
                      <div>
                        <Tag color={item.terminal.kind === "handoff" ? "orange" : "default"}>
                          {item.terminal.kind === "handoff" ? "已转人工处理" : "无法回答该问题"}
                        </Tag>
                        {item.terminal.reason ? <div>{item.terminal.reason}</div> : null}
                        {item.terminal.ticketId ? (
                          <div>处理单号：{item.terminal.ticketId}</div>
                        ) : null}
                      </div>
                    ) : (
                      <MessageContent content={item.content} markdown={item.role === "assistant"} />
                    )}
                    <AttachmentList items={item.attachments} />
                  </div>
                  <div className="chat-meta">
                    {item.role === "assistant" ? "Assistant" : "You"}
                    {item.time ? ` · ${item.time}` : ""}
                  </div>
                </div>
              </div>
            ))}

            {streamText ? (
              <div className="chat-message assistant">
                <Avatar className="chat-avatar" size={30} icon={<RobotOutlined />} />
                <div className="chat-bubble-wrap">
                  <ChatProcessPanel trace={liveTrace} live />
                  <div className="chat-bubble streaming-cursor">
                    <MessageContent content={streamText} markdown />
                  </div>
                  <div className="chat-meta">Assistant · 正在输出</div>
                </div>
              </div>
            ) : null}

            {sending && awaitingReply && !streamText ? (
              <div className="chat-message assistant">
                <Avatar className="chat-avatar" size={30} icon={<RobotOutlined />} />
                <div className="chat-bubble-wrap">
                  <ChatProcessPanel trace={liveTrace} live />
                  <div className="chat-bubble">
                    <Space size={8}>
                      <Spin size="small" />
                      <Typography.Text type="secondary">{status || "处理中…"}</Typography.Text>
                    </Space>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div
            className={`chat-composer ${dragging ? "chat-drop-active" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const files = Array.from(event.dataTransfer.files);
              if (files.length) void handleFiles(files);
            }}
          >
            {attachments.length ? (
              <div className="chat-attachments">
                {attachments.map((item) => (
                  <div key={item.key} className="attachment-card">
                    {item.kind === "image" && item.url ? (
                      <img className="attachment-thumb" src={item.url} alt={item.name} />
                    ) : (
                      <span className="attachment-name">{item.name || "附件"}</span>
                    )}
                    <button
                      type="button"
                      className="chat-attachment-remove"
                      onClick={() => removeAttachment(item.key)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            <Input.TextArea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="输入消息，Enter 发送，Shift+Enter 换行；可粘贴/拖拽附件"
              autoSize={{ minRows: 2, maxRows: 5 }}
              onPaste={(event) => {
                const files = Array.from(event.clipboardData.files);
                if (files.length) {
                  event.preventDefault();
                  void handleFiles(files);
                }
              }}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey) {
                  return;
                }
                if (
                  composingRef.current ||
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229
                ) {
                  return;
                }
                event.preventDefault();
                void send();
              }}
              disabled={sending}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                const files = Array.from(event.target.files || []);
                event.target.value = "";
                void handleFiles(files);
              }}
            />
            <div className="chat-composer-actions">
              <Button
                icon={<PaperClipOutlined />}
                loading={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                上传附件
              </Button>
              <Button
                type="primary"
                icon={<SendOutlined />}
                loading={sending}
                disabled={
                  (!input.trim() && attachments.length === 0) || !agentId || uploading
                }
                onClick={() => void send()}
              >
                发送
              </Button>
              {sending ? (
                <Button icon={<StopOutlined />} onClick={stop}>
                  停止
                </Button>
              ) : null}
              <Typography.Text className="chat-hint">Enter 发送 · Shift+Enter 换行</Typography.Text>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
