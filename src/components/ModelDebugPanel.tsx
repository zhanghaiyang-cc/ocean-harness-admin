import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Card,
  Collapse,
  Descriptions,
  Divider,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import {
  ApiOutlined,
  ClearOutlined,
  DeleteOutlined,
  LoadingOutlined,
  MessageOutlined,
  PlusOutlined,
  RobotOutlined,
  SendOutlined,
  SettingOutlined,
  StopOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { api, getErrorMessage } from "../api";
import { streamModelDebug } from "../api/modelDebug";
import type { LlmProvider, LlmProviderPayload } from "../api/types";
import { MessageContent } from "./MessageContent";

const DEBUG_STORE_KEY = "ocean-harness.model-debug.v1";
const MAX_CONTEXT_TOKENS = 10_000_000;

const REASONING_LEVEL_OPTIONS = [
  { value: "off", label: "关闭" },
  { value: "low", label: "低" },
  { value: "medium", label: "中" },
  { value: "high", label: "高" },
];

const REASONING_CONTROL_OPTIONS = [
  { value: "", label: "默认" },
  ...REASONING_LEVEL_OPTIONS,
];

const REASONING_STYLE_OPTIONS = [
  { value: "", label: "默认（自动识别 / 不发送思考参数）" },
  { value: "openai_effort", label: "OpenAI · reasoning_effort" },
  { value: "deepseek_thinking", label: "DeepSeek · thinking.type" },
  { value: "deepseek_effort", label: "百炼 DeepSeek · reasoning_effort" },
  { value: "qwen_thinking", label: "百炼 · enable_thinking + budget" },
  { value: "ark_thinking", label: "方舟 · thinking.type" },
];

const MODEL_TYPE_LABEL: Record<string, string> = {
  task: "文字",
  embedding: "向量",
  specialized: "专用",
};

const QUICK_PROMPTS = [
  "你好，请用一句话介绍你自己",
  "9.11 和 9.9 哪个大？",
  "写一个 Python 快速排序",
];

interface DraftParams {
  model_name: string;
  base_url: string;
  context_window_tokens: number | null;
  max_output_tokens: number | null;
  reasoning_supported: boolean;
  reasoning_default: string;
  reasoning_param_style: string;
  fixed_temperature: number | null;
}

const EMPTY_DRAFT: DraftParams = {
  model_name: "",
  base_url: "",
  context_window_tokens: null,
  max_output_tokens: null,
  reasoning_supported: false,
  reasoning_default: "",
  reasoning_param_style: "",
  fixed_temperature: null,
};

interface DebugMeta {
  model?: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  reasoningTokens?: number;
}

interface DebugBubble {
  id: string;
  role: "user" | "assistant";
  content: string;
  thinking?: string;
  error?: string;
  time: string;
  meta?: DebugMeta;
}

interface DebugConversation {
  id: string;
  providerKey: string;
  title: string;
  messages: DebugBubble[];
  createdAt: number;
  updatedAt: number;
}

interface DebugStore {
  selectedProviderKey: string;
  conversations: DebugConversation[];
}

interface ProviderTestResult {
  ok: boolean;
  latency_ms: number;
  model: string;
  error: string;
  dim?: number;
  text_ok?: boolean | null;
  text_dim?: number;
  image_ok?: boolean | null;
  image_dim?: number;
}

function roundTemperature(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return Math.round(value * 10000) / 10000;
}

function draftFromProvider(provider: LlmProvider): DraftParams {
  return {
    model_name: provider.model_name || "",
    base_url: provider.base_url || "",
    context_window_tokens:
      provider.context_window_tokens || provider.catalog_context_window || null,
    max_output_tokens: provider.max_output_tokens || null,
    reasoning_supported: Boolean(provider.reasoning_supported),
    reasoning_default: provider.reasoning_supported
      ? provider.reasoning_default || "medium"
      : "",
    reasoning_param_style: provider.reasoning_param_style || "",
    fixed_temperature: roundTemperature(provider.fixed_temperature),
  };
}

function normalizedTemperature(value: number | null | undefined): number | null {
  const rounded = roundTemperature(value);
  return rounded === null ? null : Math.round(rounded * 1000) / 1000;
}

function normalizeDraft(draft: DraftParams, isTask: boolean) {
  return JSON.stringify({
    model_name: draft.model_name.trim(),
    base_url: draft.base_url.trim(),
    context_window_tokens: isTask ? draft.context_window_tokens ?? 0 : 0,
    max_output_tokens: isTask ? draft.max_output_tokens ?? 0 : 0,
    reasoning_supported: isTask ? draft.reasoning_supported : false,
    reasoning_default:
      isTask && draft.reasoning_supported ? draft.reasoning_default || "medium" : "",
    reasoning_param_style: isTask ? draft.reasoning_param_style : "",
    fixed_temperature: isTask ? normalizedTemperature(draft.fixed_temperature) : null,
  });
}

function buildSavePayload(
  provider: LlmProvider,
  draft: DraftParams,
  isTask: boolean,
): Partial<LlmProviderPayload> {
  const payload: Partial<LlmProviderPayload> = {};
  if (draft.model_name.trim() !== (provider.model_name || "")) {
    payload.model_name = draft.model_name.trim();
  }
  if (draft.base_url.trim() !== (provider.base_url || "")) {
    payload.base_url = draft.base_url.trim();
  }
  if (!isTask) return payload;
  const contextWindow = draft.context_window_tokens ?? 0;
  if (contextWindow !== (provider.context_window_tokens || 0)) {
    payload.context_window_tokens = contextWindow;
  }
  const maxOutput = draft.max_output_tokens ?? 0;
  if (maxOutput !== (provider.max_output_tokens || 0)) {
    payload.max_output_tokens = maxOutput;
  }
  const baseSupported = Boolean(provider.reasoning_supported);
  const baseDefault = baseSupported ? provider.reasoning_default || "medium" : "";
  const nextDefault = draft.reasoning_supported
    ? draft.reasoning_default || "medium"
    : "";
  if (draft.reasoning_supported !== baseSupported || nextDefault !== baseDefault) {
    payload.reasoning_supported = draft.reasoning_supported;
    payload.reasoning_default = nextDefault;
  }
  if (draft.reasoning_param_style !== (provider.reasoning_param_style || "")) {
    payload.reasoning_param_style = draft.reasoning_param_style;
  }
  if (
    normalizedTemperature(draft.fixed_temperature) !==
    normalizedTemperature(provider.fixed_temperature)
  ) {
    payload.fixed_temperature = roundTemperature(draft.fixed_temperature);
  }
  return payload;
}

function loadDebugStore(): DebugStore {
  try {
    const raw = localStorage.getItem(DEBUG_STORE_KEY);
    if (!raw) return { selectedProviderKey: "", conversations: [] };
    const parsed = JSON.parse(raw) as Partial<DebugStore>;
    const conversations = Array.isArray(parsed.conversations)
      ? (parsed.conversations as DebugConversation[]).filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.providerKey === "string" &&
            typeof item.title === "string" &&
            Array.isArray(item.messages),
        )
      : [];
    return {
      selectedProviderKey:
        typeof parsed.selectedProviderKey === "string"
          ? parsed.selectedProviderKey
          : "",
      conversations,
    };
  } catch {
    return { selectedProviderKey: "", conversations: [] };
  }
}

function newBubbleId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ThinkingBlock({ text, live = false }: { text: string; live?: boolean }) {
  return (
    <Collapse
      ghost
      size="small"
      className="chat-process model-debug-thinking"
      defaultActiveKey={["think"]}
      items={[
        {
          key: "think",
          label: (
            <Space size={6}>
              {live ? <LoadingOutlined /> : null}
              <span className="chat-process-title">思考过程</span>
            </Space>
          ),
          children: <div className="model-debug-thinking-text">{text}</div>,
        },
      ]}
    />
  );
}

export function ModelDebugPanel({
  providers,
  loading,
  canManage,
  onRefresh,
}: {
  providers: LlmProvider[];
  loading: boolean;
  canManage: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [initialStore] = useState<DebugStore>(() => loadDebugStore());
  const [selectedKey, setSelectedKey] = useState(initialStore.selectedProviderKey);
  const [conversations, setConversations] = useState<DebugConversation[]>(
    initialStore.conversations,
  );
  const [activeId, setActiveId] = useState("");
  const [draft, setDraft] = useState<DraftParams>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingThinking, setStreamingThinking] = useState("");
  const [testOpen, setTestOpen] = useState(false);
  const [testTarget, setTestTarget] = useState<LlmProvider | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [testError, setTestError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const composingRef = useRef(false);
  const syncedProviderIdRef = useRef<number | null>(null);
  const providerSnapshotRef = useRef("");

  const selectedProvider = useMemo(
    () => providers.find((item) => item.provider_key === selectedKey) || null,
    [providers, selectedKey],
  );
  const isTask = selectedProvider?.model_type === "task";

  useEffect(() => {
    try {
      localStorage.setItem(
        DEBUG_STORE_KEY,
        JSON.stringify({ selectedProviderKey: selectedKey, conversations }),
      );
    } catch {
      /* storage unavailable or quota exceeded */
    }
  }, [selectedKey, conversations]);

  useEffect(() => {
    if (!providers.length) return;
    if (selectedKey && providers.some((item) => item.provider_key === selectedKey)) {
      return;
    }
    setSelectedKey(providers[0]?.provider_key || "");
  }, [providers, selectedKey]);

  useEffect(() => {
    if (!selectedProvider) {
      syncedProviderIdRef.current = null;
      providerSnapshotRef.current = "";
      setDraft(EMPTY_DRAFT);
      return;
    }
    const nextDraft = draftFromProvider(selectedProvider);
    const isTaskNow = selectedProvider.model_type === "task";
    const nextKey = normalizeDraft(nextDraft, isTaskNow);
    const prevKey = providerSnapshotRef.current;
    const sameProvider = syncedProviderIdRef.current === selectedProvider.id;
    syncedProviderIdRef.current = selectedProvider.id;
    providerSnapshotRef.current = nextKey;
    setDraft((current) => {
      if (!sameProvider) return nextDraft;
      const currentKey = normalizeDraft(current, isTaskNow);
      return currentKey === prevKey ? nextDraft : current;
    });
  }, [selectedProvider]);

  useEffect(() => {
    const latest = [...conversations]
      .filter((item) => item.providerKey === selectedKey)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    setActiveId(latest?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [conversations, activeId, streamingContent, streamingThinking, streaming]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const conversationsForModel = useMemo(
    () =>
      conversations
        .filter((item) => item.providerKey === selectedKey)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations, selectedKey],
  );
  const activeConversation =
    conversationsForModel.find((item) => item.id === activeId) || null;
  const displayBubbles = activeConversation?.messages || [];

  const effectiveStyle =
    draft.reasoning_param_style || selectedProvider?.reasoning_style || "none";
  const styleAdjustable = effectiveStyle !== "none";
  const showStyleSelect =
    selectedProvider?.reasoning_style === "none" || draft.reasoning_param_style !== "";

  const dirty = Boolean(
    selectedProvider &&
      normalizeDraft(draft, Boolean(isTask)) !==
        normalizeDraft(draftFromProvider(selectedProvider), Boolean(isTask)),
  );

  const selectProvider = (key: string) => {
    if (streaming) return;
    setSelectedKey(key);
    setInput("");
    setStreamingContent("");
    setStreamingThinking("");
  };

  const updateStyle = (value: string) => {
    setDraft((prev) => {
      const nextEffective = value || selectedProvider?.reasoning_style || "none";
      const adjustable = nextEffective !== "none";
      return {
        ...prev,
        reasoning_param_style: value,
        reasoning_supported: adjustable ? prev.reasoning_supported : false,
        reasoning_default: adjustable ? prev.reasoning_default : "",
      };
    });
  };

  const updateReasoningControl = (value: string) => {
    setDraft((prev) => ({
      ...prev,
      reasoning_supported: Boolean(value),
      reasoning_default: value,
    }));
  };

  const cancelDraft = () => {
    if (selectedProvider) setDraft(draftFromProvider(selectedProvider));
  };

  const saveDraft = async () => {
    if (!selectedProvider) return;
    if (!draft.model_name.trim()) {
      message.error("模型 ID 不能为空");
      return;
    }
    if (!draft.base_url.trim()) {
      message.error("请求地址不能为空");
      return;
    }
    const payload = buildSavePayload(selectedProvider, draft, Boolean(isTask));
    if (Object.keys(payload).length === 0) {
      setDraft(draftFromProvider(selectedProvider));
      return;
    }
    setSaving(true);
    try {
      const updated = await api.llm.providers.update(selectedProvider.id, payload);
      message.success("模型参数已保存");
      await onRefresh();
      setDraft(draftFromProvider(updated));
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const newConversation = () => {
    if (streaming) return;
    setActiveId("");
    setInput("");
  };

  const deleteConversation = (id: string) => {
    if (streaming) return;
    setConversations((prev) => prev.filter((item) => item.id !== id));
    if (activeId === id) setActiveId("");
  };

  const clearConversations = () => {
    if (streaming) return;
    setConversations((prev) => prev.filter((item) => item.providerKey !== selectedKey));
    setActiveId("");
  };

  const runTest = async (target: LlmProvider) => {
    setTesting(true);
    setTestResult(null);
    setTestError("");
    try {
      const result = await api.llm.providers.test(target.id);
      setTestResult(result);
      await onRefresh();
    } catch (error) {
      setTestError(getErrorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  const openTest = () => {
    if (!selectedProvider) return;
    setTestTarget(selectedProvider);
    setTestOpen(true);
    void runTest(selectedProvider);
  };

  const appendAssistantBubble = (convId: string, bubble: DebugBubble) => {
    setConversations((prev) =>
      prev.map((item) =>
        item.id === convId
          ? {
              ...item,
              messages: [...item.messages, bubble],
              updatedAt: Date.now(),
            }
          : item,
      ),
    );
  };

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || !selectedProvider || !isTask || streaming || !canManage) return;
    const provider = selectedProvider;
    const currentConv = activeConversation;
    const historyMessages = (currentConv?.messages || [])
      .filter((item) => (item.role === "user" || item.role === "assistant") && item.content.trim())
      .map((item) => ({ role: item.role, content: item.content }));
    const now = Date.now();
    const convId = currentConv?.id || newBubbleId("c");
    const userBubble: DebugBubble = {
      id: newBubbleId("u"),
      role: "user",
      content: text,
      time: dayjs().format("HH:mm"),
    };
    if (currentConv) {
      setConversations((prev) =>
        prev.map((item) =>
          item.id === convId
            ? {
                ...item,
                messages: [...item.messages, userBubble],
                updatedAt: now,
              }
            : item,
        ),
      );
    } else {
      const created: DebugConversation = {
        id: convId,
        providerKey: provider.provider_key,
        title: text.replace(/\s+/g, " ").slice(0, 40),
        messages: [userBubble],
        createdAt: now,
        updatedAt: now,
      };
      setConversations((prev) => [...prev, created]);
      setActiveId(convId);
    }
    setInput("");
    setStreaming(true);
    setStreamingContent("");
    setStreamingThinking("");

    let contentAcc = "";
    let thinkingAcc = "";
    let settled = false;
    const controller = new AbortController();
    abortRef.current = controller;

    const finalize = (bubble: DebugBubble) => {
      if (settled) return;
      settled = true;
      appendAssistantBubble(convId, bubble);
      setStreaming(false);
      setStreamingContent("");
      setStreamingThinking("");
      abortRef.current = null;
    };

    const payloadMessages = [
      ...historyMessages,
      { role: "user" as const, content: text },
    ];

    try {
      await streamModelDebug(
        provider.id,
        {
          messages: payloadMessages,
          model_name: draft.model_name.trim(),
          base_url: draft.base_url.trim(),
          temperature: draft.fixed_temperature,
          max_tokens: draft.max_output_tokens,
          reasoning_level: draft.reasoning_supported
            ? draft.reasoning_default || "medium"
            : "",
          reasoning_param_style: draft.reasoning_param_style,
        },
        {
          signal: controller.signal,
          onEvent: (event, data) => {
            if (event === "thinking") {
              const piece = String(data.text || "");
              if (piece) {
                thinkingAcc += piece;
                setStreamingThinking(thinkingAcc);
              }
              return;
            }
            if (event === "delta") {
              const piece = String(data.text || "");
              if (piece) {
                contentAcc += piece;
                setStreamingContent(contentAcc);
              }
              return;
            }
            if (event === "done") {
              const finalContent = String(data.content ?? contentAcc);
              const finalThinking = String(data.thinking ?? thinkingAcc);
              contentAcc = finalContent;
              thinkingAcc = finalThinking;
              finalize({
                id: newBubbleId("a"),
                role: "assistant",
                content: finalContent,
                thinking: finalThinking || undefined,
                time: dayjs().format("HH:mm"),
                meta: {
                  model: data.model ? String(data.model) : provider.model_name,
                  latencyMs: Number(data.latency_ms) || undefined,
                  inputTokens: Number(data.input_tokens) || 0,
                  outputTokens: Number(data.output_tokens) || 0,
                  totalTokens: Number(data.total_tokens) || 0,
                  reasoningTokens: Number(data.reasoning_tokens) || 0,
                },
              });
              return;
            }
            if (event === "error") {
              finalize({
                id: newBubbleId("a"),
                role: "assistant",
                content: contentAcc,
                thinking: thinkingAcc || undefined,
                error: String(data.message || "调试失败"),
                time: dayjs().format("HH:mm"),
              });
            }
          },
        },
      );
      if (!settled) {
        if (contentAcc || thinkingAcc) {
          finalize({
            id: newBubbleId("a"),
            role: "assistant",
            content: contentAcc,
            thinking: thinkingAcc || undefined,
            time: dayjs().format("HH:mm"),
          });
        } else {
          finalize({
            id: newBubbleId("a"),
            role: "assistant",
            content: "",
            error: "连接已结束，未收到模型响应",
            time: dayjs().format("HH:mm"),
          });
        }
      }
    } catch (error) {
      const aborted = (error as Error)?.name === "AbortError";
      finalize({
        id: newBubbleId("a"),
        role: "assistant",
        content: contentAcc,
        thinking: thinkingAcc || undefined,
        error: aborted
          ? contentAcc || thinkingAcc
            ? "已停止生成"
            : "已手动停止"
          : getErrorMessage(error),
        time: dayjs().format("HH:mm"),
      });
    }
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  const composerPlaceholder = !selectedProvider
    ? "请先在左侧选择模型"
    : !canManage
      ? "当前账号无模型管理权限，仅可查看参数"
      : !isTask
        ? "仅文本模型支持对话调试"
        : "输入消息，Enter 发送，Shift+Enter 换行；左侧参数会随下一次请求生效";

  return (
    <div className="chat-shell model-debug-shell">
      <Card
        className="chat-sidebar model-debug-sidebar"
        title={
          <Space size={8}>
            <SettingOutlined />
            模型参数
          </Space>
        }
      >
        <div className="chat-selectors">
          <Select
            showSearch
            optionFilterProp="label"
            style={{ width: "100%" }}
            placeholder={providers.length ? "选择模型（ohId）" : "暂无可用模型"}
            loading={loading}
            value={selectedProvider?.provider_key}
            disabled={streaming}
            onChange={selectProvider}
            options={providers.map((item) => ({
              value: item.provider_key,
              label: `${item.provider_key} · ${MODEL_TYPE_LABEL[item.model_type] || item.model_type}`,
            }))}
          />
          {selectedProvider ? (
            <Space size={6} wrap>
              <Tag color={selectedProvider.is_active ? "success" : "default"}>
                状态：{selectedProvider.is_active ? "启动" : "关闭"}
              </Tag>
              {selectedProvider.model_type === "task" ? (
                <Tag color={selectedProvider.relay_enabled ? "blue" : "default"}>
                  转发：{selectedProvider.relay_enabled ? "启动" : "关闭"}
                </Tag>
              ) : null}
              <Tag>{MODEL_TYPE_LABEL[selectedProvider.model_type] || selectedProvider.model_type}</Tag>
              {selectedProvider.api_key_hint ? (
                <Tag>Key {selectedProvider.api_key_hint}</Tag>
              ) : null}
            </Space>
          ) : null}
        </div>

        {selectedProvider ? (
          <>
            {!canManage ? (
              <Typography.Text type="secondary" className="model-debug-perm-note">
                当前账号无模型管理权限，参数仅可查看
              </Typography.Text>
            ) : null}
            <Form layout="vertical" size="small" className="model-debug-form" component="div">
              <Form.Item label="模型 ID" style={{ marginBottom: 10 }}>
                <Input
                  value={draft.model_name}
                  disabled={!canManage}
                  placeholder="厂商侧模型 ID"
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, model_name: event.target.value }))
                  }
                />
              </Form.Item>
              <Form.Item label="请求地址" style={{ marginBottom: 10 }}>
                <Input
                  value={draft.base_url}
                  disabled={!canManage}
                  placeholder="https://your-gateway.example.com/v1"
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, base_url: event.target.value }))
                  }
                />
              </Form.Item>
              {isTask ? (
                <>
                  <Form.Item
                    label="上下文窗口（tokens）"
                    style={{ marginBottom: 10 }}
                    extra="0 表示未知"
                  >
                    <InputNumber
                      style={{ width: "100%" }}
                      min={0}
                      max={MAX_CONTEXT_TOKENS}
                      step={1024}
                      disabled={!canManage}
                      value={draft.context_window_tokens}
                      placeholder="例如 200000"
                      onChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          context_window_tokens:
                            value === null || value === undefined ? null : Number(value),
                        }))
                      }
                    />
                  </Form.Item>
                  <Form.Item
                    label="最大输出（tokens）"
                    style={{ marginBottom: 10 }}
                    extra="0 表示跟随厂商默认"
                  >
                    <InputNumber
                      style={{ width: "100%" }}
                      min={0}
                      max={MAX_CONTEXT_TOKENS}
                      step={1024}
                      disabled={!canManage}
                      value={draft.max_output_tokens}
                      placeholder="例如 8192"
                      onChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          max_output_tokens:
                            value === null || value === undefined ? null : Number(value),
                        }))
                      }
                    />
                  </Form.Item>
                  {showStyleSelect ? (
                    <Form.Item
                      label="思考参数格式"
                      style={{ marginBottom: 10 }}
                      extra="自定义端点无法自动识别时需指定；选择默认则按厂商地址自动推断"
                    >
                      <Select
                        disabled={!canManage}
                        options={REASONING_STYLE_OPTIONS}
                        value={draft.reasoning_param_style}
                        onChange={updateStyle}
                      />
                    </Form.Item>
                  ) : null}
                  <Form.Item
                    label="思考控制"
                    style={{ marginBottom: 10 }}
                    extra={
                      styleAdjustable
                        ? "「默认」= 不发送思考参数，跟随厂商默认；选择档位后本次调试按该档位下发，保存后 Agent 与转发也使用该档位"
                        : "当前端点未识别思考参数格式，请先选择「思考参数格式」"
                    }
                  >
                    <Select
                      disabled={!canManage || !styleAdjustable}
                      options={REASONING_CONTROL_OPTIONS}
                      value={
                        draft.reasoning_supported ? draft.reasoning_default || "medium" : ""
                      }
                      onChange={updateReasoningControl}
                    />
                  </Form.Item>
                  <Form.Item
                    label="固定温度"
                    style={{ marginBottom: 10 }}
                    extra="留空 = 跟随调用方默认温度"
                  >
                    <InputNumber
                      style={{ width: "100%" }}
                      min={0}
                      max={
                        selectedProvider.provider_type === "anthropic_compatible" ? 1 : 2
                      }
                      step={0.1}
                      disabled={!canManage}
                      value={draft.fixed_temperature}
                      placeholder="留空 = 跟随默认"
                      onChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          fixed_temperature:
                            value === null || value === undefined
                              ? null
                              : Math.round(Number(value) * 10000) / 10000,
                        }))
                      }
                    />
                  </Form.Item>
                </>
              ) : (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 10 }}
                  message="当前为非文本模型"
                  description="仅文本模型支持对话调试与参数调节；可使用「测试联通」验证接口。"
                />
              )}
              {dirty ? (
                <Space className="model-debug-draft-actions">
                  <Button onClick={cancelDraft} disabled={saving}>
                    取消
                  </Button>
                  <Button
                    type="primary"
                    loading={saving}
                    disabled={!canManage}
                    onClick={() => void saveDraft()}
                  >
                    保存
                  </Button>
                </Space>
              ) : null}
            </Form>
          </>
        ) : (
          <Typography.Text type="secondary">
            {loading ? "正在加载模型…" : "还没有可用模型，请先到「模型管理」新增。"}
          </Typography.Text>
        )}

        <Divider style={{ margin: "4px 0" }} />
        <div className="model-debug-convo-head">
          <Space size={6}>
            <MessageOutlined />
            调试会话
          </Space>
          <Space size={4}>
            {conversationsForModel.length ? (
              <Popconfirm
                title="清空当前模型的全部调试会话？"
                onConfirm={clearConversations}
              >
                <Button
                  type="text"
                  size="small"
                  icon={<ClearOutlined />}
                  disabled={streaming}
                >
                  清空
                </Button>
              </Popconfirm>
            ) : null}
            <Button
              type="text"
              size="small"
              icon={<PlusOutlined />}
              disabled={streaming}
              onClick={newConversation}
            >
              新会话
            </Button>
          </Space>
        </div>
        <List
          className="model-debug-convo-list"
          dataSource={conversationsForModel}
          locale={{ emptyText: "暂无调试会话" }}
          renderItem={(item) => (
            <div
              className={`chat-session model-debug-convo ${
                item.id === activeId ? "active" : ""
              }`}
              onClick={() => {
                if (!streaming) setActiveId(item.id);
              }}
            >
              <div className="chat-session-title">{item.title || "未命名会话"}</div>
              <div className="chat-session-meta">
                {item.messages.length} 条 · {dayjs(item.updatedAt).format("MM-DD HH:mm")}
              </div>
              <Button
                type="text"
                size="small"
                className="model-debug-convo-del"
                icon={<DeleteOutlined />}
                disabled={streaming}
                title="删除该会话"
                onClick={(event) => {
                  event.stopPropagation();
                  deleteConversation(item.id);
                }}
              />
            </div>
          )}
        />
      </Card>

      <Card className="chat-panel">
        <div className="chat-panel-head">
          <div>
            <div className="chat-title">
              {selectedProvider ? selectedProvider.provider_key : "未选择模型"}
              {selectedProvider ? (
                <Tag style={{ marginLeft: 8 }}>
                  {MODEL_TYPE_LABEL[selectedProvider.model_type] || selectedProvider.model_type}
                </Tag>
              ) : null}
            </div>
            <div className="chat-sub">
              {selectedProvider
                ? `${draft.model_name || selectedProvider.model_name || "-"} · ${
                    draft.base_url || selectedProvider.base_url || "-"
                  }${activeConversation ? ` · ${activeConversation.title}` : ""}`
                : "请在左侧选择一个模型（ohId）"}
            </div>
          </div>
          <Space size={8}>
            {selectedProvider ? (
              canManage ? (
                <Button icon={<ApiOutlined />} onClick={openTest}>
                  测试联通
                </Button>
              ) : (
                <Tooltip title="需要模型管理权限">
                  <span>
                    <Button icon={<ApiOutlined />} disabled>
                      测试联通
                    </Button>
                  </span>
                </Tooltip>
              )
            ) : null}
            <Tag color={streaming ? "processing" : "default"}>
              {streaming ? "生成中" : "空闲"}
            </Tag>
          </Space>
        </div>

        <div className="chat-messages" ref={scrollRef}>
          {displayBubbles.length === 0 && !streaming ? (
            <div className="chat-empty">
              <div className="chat-empty-icon">
                <RobotOutlined />
              </div>
              <div className="chat-empty-title">
                {!selectedProvider
                  ? "请选择模型"
                  : !canManage
                    ? "当前账号仅可查看模型参数"
                    : isTask
                      ? "发送消息开始调试"
                      : "仅文本模型支持对话调试"}
              </div>
              <div className="chat-empty-sub">
                {selectedProvider && isTask && canManage
                  ? "左侧调整的参数会随下一次调试请求生效；会话仅缓存在当前浏览器"
                  : selectedProvider
                    ? "可使用「测试联通」验证当前模型接口是否可用"
                    : "选择模型后可查看并调整基础参数"}
              </div>
              {selectedProvider && isTask && canManage ? (
                <div className="quick-prompts">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      className="quick-prompt"
                      onClick={() => setInput(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {displayBubbles.map((item) => (
            <div key={item.id} className={`chat-message ${item.role}`}>
              <Avatar
                className="chat-avatar"
                size={30}
                icon={item.role === "assistant" ? <RobotOutlined /> : <UserOutlined />}
              />
              <div className="chat-bubble-wrap">
                {item.role === "assistant" && item.thinking ? (
                  <ThinkingBlock text={item.thinking} />
                ) : null}
                {item.content || item.error ? (
                  <div className="chat-bubble model-debug-bubble">
                    {item.content ? (
                      <MessageContent
                        content={item.content}
                        markdown={item.role === "assistant"}
                      />
                    ) : null}
                    {item.error ? (
                      <div
                        className={`model-debug-error${
                          item.content ? " model-debug-error-gap" : ""
                        }`}
                      >
                        {item.error}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="chat-meta">
                  {item.role === "assistant" ? "Assistant" : "You"}
                  {item.role === "assistant" && item.meta?.model
                    ? ` · ${item.meta.model}`
                    : ""}
                  {item.role === "assistant" && item.meta?.latencyMs !== undefined
                    ? ` · ${item.meta.latencyMs}ms`
                    : ""}
                  {item.role === "assistant" && item.meta?.totalTokens
                    ? ` · ${item.meta.inputTokens || 0}/${item.meta.outputTokens || 0} tokens`
                    : ""}
                  {item.time ? ` · ${item.time}` : ""}
                </div>
              </div>
            </div>
          ))}

          {streaming ? (
            <div className="chat-message assistant">
              <Avatar className="chat-avatar" size={30} icon={<RobotOutlined />} />
              <div className="chat-bubble-wrap">
                {streamingThinking ? <ThinkingBlock text={streamingThinking} live /> : null}
                {streamingContent ? (
                  <div className="chat-bubble streaming-cursor model-debug-bubble">
                    <MessageContent content={streamingContent} markdown />
                  </div>
                ) : !streamingThinking ? (
                  <div className="chat-bubble model-debug-bubble">
                    <Space size={8}>
                      <Spin size="small" />
                      <Typography.Text type="secondary">等待模型响应…</Typography.Text>
                    </Space>
                  </div>
                ) : null}
                <div className="chat-meta">Assistant · 正在输出</div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="chat-composer">
          <Input.TextArea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={composerPlaceholder}
            autoSize={{ minRows: 2, maxRows: 5 }}
            disabled={streaming || !selectedProvider || !isTask || !canManage}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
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
          />
          <div className="chat-composer-actions">
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={streaming}
              disabled={!input.trim() || !selectedProvider || !isTask || !canManage}
              onClick={() => void send()}
            >
              发送
            </Button>
            {streaming ? (
              <Button icon={<StopOutlined />} onClick={stop}>
                停止
              </Button>
            ) : null}
            <Typography.Text className="chat-hint">
              Enter 发送 · Shift+Enter 换行 · 会话仅缓存在当前浏览器
            </Typography.Text>
          </div>
        </div>
      </Card>

      <Modal
        open={testOpen}
        title={testTarget ? `测试联通：${testTarget.provider_key}` : "测试联通"}
        onCancel={() => setTestOpen(false)}
        footer={
          <Space>
            <Button onClick={() => setTestOpen(false)}>关闭</Button>
            <Button
              type="primary"
              loading={testing}
              onClick={() => {
                if (testTarget) void runTest(testTarget);
              }}
            >
              重新测试
            </Button>
          </Space>
        }
        width={560}
      >
        {testTarget ? (
          <Descriptions column={1} size="small" style={{ marginBottom: 16 }}>
            <Descriptions.Item label="模型 ID">
              <span className="mono">{testTarget.model_name || "-"}</span>
            </Descriptions.Item>
            <Descriptions.Item label="请求地址">
              <span className="mono">{testTarget.base_url || "-"}</span>
            </Descriptions.Item>
          </Descriptions>
        ) : null}
        {testing ? (
          <Space size={10}>
            <Spin size="small" />
            <Typography.Text type="secondary">正在测试联通性…</Typography.Text>
          </Space>
        ) : testResult ? (
          <Alert
            type={testResult.ok ? "success" : "error"}
            showIcon
            message={
              testResult.ok ? `连通正常（${testResult.latency_ms}ms）` : "连通失败"
            }
            description={
              testResult.error ||
              [
                `模型：${testResult.model}`,
                testResult.text_ok !== undefined && testResult.text_ok !== null
                  ? `文字探针：${testResult.text_ok ? `通过（${testResult.text_dim || 0} 维）` : "失败"}`
                  : "",
                testResult.image_ok !== undefined && testResult.image_ok !== null
                  ? `图片探针：${testResult.image_ok ? `通过（${testResult.image_dim || 0} 维）` : "失败"}`
                  : "",
              ]
                .filter(Boolean)
                .join("；")
            }
          />
        ) : testError ? (
          <Alert type="error" showIcon message="测试失败" description={testError} />
        ) : null}
      </Modal>
    </div>
  );
}
