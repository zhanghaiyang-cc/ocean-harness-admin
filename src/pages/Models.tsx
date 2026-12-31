import { useEffect, useMemo, useRef, useState } from "react";
import { isAxiosError } from "axios";
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { CloudServerOutlined, ExperimentOutlined, PlusOutlined, SyncOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type {
  LlmBinding,
  LlmBindingPayload,
  LlmEffective,
  LlmModelPrice,
  LlmProvider,
  LlmProviderPayload,
  LlmRouting,
  ModelTask,
  ModelType,
  Scenario,
} from "../api/types";
import { ModelDebugPanel } from "../components/ModelDebugPanel";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { formatTime } from "../utils/format";
import { providerOptionLabel, relayEnabled, selectableProviders, supportsRelay } from "../utils/modelOptions";

type Scope = "global" | "scenario";

const INHERIT_MODEL_VALUE = "__inherit__";

const STAGE_OPTIONS = [
  { value: "default", label: "系统默认（未命中其他路由）" },
  { value: "plain_agent", label: "系统Agent(非业务)" },
  { value: "gatekeeper", label: "① 守门员" },
  { value: "planner", label: "③ 计划器" },
  { value: "planner_replan", label: "③ 计划器 · 重规划" },
  { value: "planner_checkpoint", label: "③ 计划器 · 阶段总结" },
  { value: "argument_builder", label: "④ 执行器 · 工具抽参" },
  { value: "react_task", label: "④ 执行器 · 任务步骤" },
  { value: "reviewer", label: "⑤ 审查器" },
  { value: "reply_finalizer", label: "⑥ 回复收口" },
  { value: "terminal_judge", label: "终止判断器" },
  { value: "profile_extractor", label: "记忆抽取 / 合并" },
  { value: "state_extractor", label: "任务状态抽取" },
];

const STAGE_MARK_RE = /^([①②③④⑤⑥])\s*/;

function stageLabelWithMark(label: string) {
  const match = STAGE_MARK_RE.exec(label);
  if (!match) return label;
  return (
    <>
      <span className="stage-mark">{match[1]}</span>
      {label.slice(match[1].length)}
    </>
  );
}

const MODEL_TYPE_OPTIONS: { value: ModelType; label: string }[] = [
  { value: "task", label: "文本模型" },
  { value: "embedding", label: "向量模型" },
  { value: "specialized", label: "专用模型" },
];

const MODEL_TYPE_LABEL: Record<string, string> = {
  task: "文字",
  embedding: "向量",
  specialized: "专用",
};

const EMBEDDING_MODALITY_OPTIONS = [
  { value: "text", label: "文字向量" },
  { value: "image", label: "图片向量（需带文本编码，CLIP 类）" },
  { value: "multimodal", label: "多模态向量（图文同一空间）" },
];

const EMBEDDING_MODALITY_LABEL: Record<string, string> = {
  text: "文字",
  image: "图片",
  multimodal: "多模态",
};

const EMBEDDING_PROTOCOL_OPTIONS = [
  { value: "openai", label: "OpenAI 风格 /embeddings" },
  { value: "dashscope", label: "百炼原生多模态" },
];

const DASHSCOPE_EMBEDDING_BASE = "https://dashscope.aliyuncs.com/api/v1";

const MODEL_TASK_OPTIONS: { value: ModelTask; label: string; disabled: boolean }[] = [
  { value: "rerank", label: "重排序", disabled: false },
  { value: "tool_select", label: "选择工具", disabled: true },
  { value: "decision", label: "决策链路", disabled: true },
  { value: "tts", label: "文字转语音", disabled: true },
  { value: "stt", label: "语音转文字", disabled: true },
  { value: "text_to_image", label: "文字生图片", disabled: false },
  { value: "text_to_video", label: "文字生视频", disabled: true },
];

const MODEL_TASK_LABEL: Record<string, string> = {
  rerank: "重排序",
  tool_select: "选择工具",
  decision: "决策链路",
  tts: "文字转语音",
  stt: "语音转文字",
  text_to_image: "文字生图片",
  text_to_video: "文字生视频",
};

type RerankProtocol = "generic" | "dashscope";
type ImageGenProtocol = "openai" | "dashscope";

const RERANK_PROTOCOL_OPTIONS: { value: RerankProtocol; label: string }[] = [
  { value: "generic", label: "通用 /rerank" },
  { value: "dashscope", label: "DashScope rerank" },
];

const IMAGE_GEN_PROTOCOL_OPTIONS: { value: ImageGenProtocol; label: string }[] = [
  { value: "openai", label: "OpenAI 风格 /images/generations" },
  { value: "dashscope", label: "DashScope 多模态生图" },
];

const REASONING_LEVEL_OPTIONS = [
  { value: "off", label: "关闭" },
  { value: "low", label: "低" },
  { value: "medium", label: "中" },
  { value: "high", label: "高" },
];

const REASONING_LEVEL_LABEL: Record<string, string> = {
  off: "关闭",
  low: "低",
  medium: "中",
  high: "高",
};

type ReasoningControl = "none" | "levels";

const REASONING_STYLE_OPTIONS = [
  { value: "", label: "默认（不发送思考参数）" },
  { value: "openai_effort", label: "OpenAI · reasoning_effort" },
  { value: "deepseek_thinking", label: "DeepSeek · thinking.type" },
  { value: "deepseek_effort", label: "百炼 DeepSeek · reasoning_effort" },
  { value: "qwen_thinking", label: "百炼 · enable_thinking + budget" },
  { value: "ark_thinking", label: "方舟 · thinking.type" },
];

function styleForVendor(vendor?: string): string {
  switch (vendor) {
    case "openai":
      return "openai_effort";
    case "deepseek":
      return "deepseek_thinking";
    case "dashscope":
      return "qwen_thinking";
    case "ark":
      return "ark_thinking";
    default:
      return "none";
  }
}

function reasoningControlForStyle(style?: string): ReasoningControl {
  if (!style || style === "none") return "none";
  return "levels";
}

function reasoningOptionsForStyle(
  style?: string,
): { value: string; label: string }[] {
  const control = reasoningControlForStyle(style);
  if (control === "levels") return REASONING_LEVEL_OPTIONS;
  return [];
}

function reasoningLabel(_control: ReasoningControl, level?: string): string {
  if (!level) return "默认";
  return REASONING_LEVEL_LABEL[level] || level;
}

function contextLabel(tokens?: number): string {
  if (!tokens) return "窗口未知";
  return tokens >= 1000 ? `${Math.round(tokens / 1000)}K` : `${tokens}`;
}

type VendorPlan = { value: string; label: string; base_url: string };

type VendorOption = { value: string; label: string; model_hint: string; plans: VendorPlan[] };

const VENDORS: VendorOption[] = [
  {
    value: "openai",
    label: "OpenAI",
    model_hint: "gpt-4o-mini / gpt-4.1",
    plans: [{ value: "payg", label: "按量付费", base_url: "https://api.openai.com/v1" }],
  },
  {
    value: "dashscope",
    label: "阿里云百炼 / DashScope",
    model_hint: "qwen-plus / qwen-max",
    plans: [
      {
        value: "payg",
        label: "按量付费",
        base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      },
      {
        value: "token_plan",
        label: "Token Plan",
        base_url: "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1",
      },
      {
        value: "coding_plan",
        label: "Coding Plan",
        base_url: "https://coding.dashscope.aliyuncs.com/v1",
      },
    ],
  },
  {
    value: "deepseek",
    label: "DeepSeek",
    model_hint: "deepseek-chat / deepseek-reasoner",
    plans: [{ value: "payg", label: "按量付费", base_url: "https://api.deepseek.com/v1" }],
  },
  {
    value: "ark",
    label: "火山方舟",
    model_hint: "doubao-seed-1-6-250615",
    plans: [{ value: "payg", label: "按量付费", base_url: "https://ark.cn-beijing.volces.com/api/v3" }],
  },
  { value: "custom", label: "自定义", model_hint: "厂商侧模型 ID", plans: [] },
];

const CONTEXT_WINDOW_OPTIONS = [
  { value: 200000, label: "200K" },
  { value: 400000, label: "400K" },
  { value: 1000000, label: "1M" },
];

function snapContextWindow(tokens?: number): number | undefined {
  if (!tokens || tokens <= 0) return undefined;
  return CONTEXT_WINDOW_OPTIONS.reduce((best, option) =>
    Math.abs(option.value - tokens) < Math.abs(best.value - tokens) ? option : best,
  ).value;
}

function matchVendor(baseUrl: string): { vendor: string; plan: string } {
  for (const vendor of VENDORS) {
    const plan = vendor.plans.find((item) => item.base_url && baseUrl.startsWith(item.base_url));
    if (plan) {
      return { vendor: vendor.value, plan: plan.value };
    }
  }
  return { vendor: "custom", plan: "" };
}

const STAGE_ORDER = [
  "gatekeeper",
  "planner",
  "planner_replan",
  "planner_checkpoint",
  "argument_builder",
  "react_task",
  "reviewer",
  "reply_finalizer",
  "terminal_judge",
  "profile_extractor",
  "state_extractor",
  "plain_agent",
];

const SOURCE_LABEL: Record<string, string> = {
  plugin_scenario: "插件·场景",
  plugin: "插件",
  stage_scenario: "场景专属阶段",
  stage: "全局阶段",
  default_scenario: "整个场景",
  default: "系统默认",
};

function sourceColor(source: string): string {
  if (source.startsWith("plugin")) return "purple";
  if (source.startsWith("stage")) return "blue";
  return "gold";
}

export function ModelsPage() {
  const navigate = useNavigate();
  const { can, isSuperuser } = useAuth();
  const canManage = can(P.MODEL_MANAGE);
  const canAssign = can(P.MODEL_ASSIGN);
  const canSeeScenario = can(P.MODEL_VIEW) || can(P.AGENT_VIEW);
  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const [routing, setRouting] = useState<LlmRouting | null>(null);
  const stageScenarioId = routing?.scenario_id || "";
  const loadVersion = useRef(0);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading] = useState(true);

  const [providerKeyword, setProviderKeyword] = useState("");
  const [providerTypeFilter, setProviderTypeFilter] = useState<ModelType | undefined>();
  const [providerStatusFilter, setProviderStatusFilter] = useState<boolean | undefined>();
  const [providerRelayFilter, setProviderRelayFilter] = useState<boolean | undefined>();

  const [providerOpen, setProviderOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<LlmProvider | null>(null);
  const [providerSaving, setProviderSaving] = useState(false);
  const [providerForm] = Form.useForm();
  const [priceLookup, setPriceLookup] = useState<LlmModelPrice | null>(null);
  const [priceLooking, setPriceLooking] = useState(false);
  const lastPriceKey = useRef("");
  const lastPricedModel = useRef("");
  const vendorValue = Form.useWatch("vendor", providerForm);
  const providerModelType = Form.useWatch("model_type", providerForm);
  const providerModelTask = Form.useWatch("model_task", providerForm);
  const providerRerankProtocol = Form.useWatch("specialized_protocol", providerForm);
  const providerEmbeddingProtocol = Form.useWatch("embedding_protocol", providerForm);
  const providerProtocol = Form.useWatch("provider_type", providerForm);
  const providerStyleOverride = Form.useWatch("reasoning_param_style", providerForm) as
    | string
    | undefined;
  const activeVendor = VENDORS.find((item) => item.value === vendorValue);
  const vendorPlans = activeVendor?.plans ?? [];
  const isCustomVendor = vendorValue === "custom";
  const providerEffectiveStyle = isCustomVendor
    ? providerStyleOverride || "none"
    : styleForVendor(vendorValue);
  const providerReasoningControl = reasoningControlForStyle(providerEffectiveStyle);
  const providerReasoningOptions = reasoningOptionsForStyle(providerEffectiveStyle);

  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [bindingOpen, setBindingOpen] = useState(false);
  const [editingBinding, setEditingBinding] = useState<LlmBinding | null>(null);
  const [bindingScope, setBindingScope] = useState<Scope>("global");
  const [bindingCallPointLocked, setBindingCallPointLocked] = useState(false);
  const [bindingSaving, setBindingSaving] = useState(false);
  const [bindingForm] = Form.useForm();
  const bindingProviderKey = Form.useWatch("provider_key", bindingForm);
  const bindingCallPoint = Form.useWatch("call_point", bindingForm);

  const [embeddingOpen, setEmbeddingOpen] = useState(false);
  const [embeddingSaving, setEmbeddingSaving] = useState(false);
  const [embeddingForm] = Form.useForm();
  const embeddingProviderKey = Form.useWatch("provider_key", embeddingForm);

  const load = async (scenarioId = stageScenarioId, routingOnly = false) => {
    const version = ++loadVersion.current;
    setLoading(true);
    try {
      const [providerResult, routingResult] = await Promise.all([
        routingOnly ? null : api.llm.providers.list(),
        api.llm.routing(scenarioId),
      ]);
      if (version !== loadVersion.current) return;
      if (providerResult) setProviders(providerResult.items);
      setRouting(routingResult);
    } catch (error) {
      if (version === loadVersion.current) message.error(getErrorMessage(error));
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    if (canSeeScenario) {
      void api.scenarios.list("")
        .then(({ items }) => setScenarios(items))
        .catch((error) => message.error(getErrorMessage(error)));
    }
  }, [canSeeScenario]);

  const scenarioOptions = useMemo(
    () => scenarios.map((s) => ({
      value: s.id,
      label: s.agent_name ? `${s.agent_name} / ${s.name}` : s.name,
    })),
    [scenarios],
  );
  const scenarioMap = new Map(scenarioOptions.map(({ value, label }) => [value, label]));

  const callPointLabel = (callPoint: string): string => {
    if (callPoint.startsWith("plugin:")) {
      return `插件 · ${callPoint.slice("plugin:".length)}`;
    }
    if (callPoint === "default") {
      return "整个场景";
    }
    return STAGE_OPTIONS.find((item) => item.value === callPoint)?.label || callPoint;
  };

  const filteredProviders = useMemo(() => {
    const keyword = providerKeyword.trim().toLowerCase();
    return providers.filter((provider) => {
      if (providerTypeFilter && provider.model_type !== providerTypeFilter) return false;
      if (providerStatusFilter !== undefined && provider.is_active !== providerStatusFilter) {
        return false;
      }
      if (providerRelayFilter !== undefined) {
        const relayable = relayEnabled(provider);
        if (relayable !== providerRelayFilter) return false;
      }
      if (keyword) {
        const haystack = [provider.provider_key, provider.display_name, provider.model_name]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }, [providers, providerKeyword, providerTypeFilter, providerStatusFilter, providerRelayFilter]);

  const taskProviders = providers.filter(
    (provider) => provider.model_type === "task" && provider.is_active,
  );
  const embeddingProviders = providers.filter(
    (provider) =>
      provider.model_type === "embedding" &&
      provider.embedding_modality !== "image" &&
      provider.is_active,
  );
  const selectableTaskProviders = selectableProviders(
    providers,
    (provider) => provider.model_type === "task",
    bindingProviderKey,
  );
  const selectableEmbeddingProviders = selectableProviders(
    providers,
    (provider) =>
      provider.model_type === "embedding" && provider.embedding_modality !== "image",
    embeddingProviderKey,
  );

  const bindingProvider = providers.find((provider) => provider.provider_key === bindingProviderKey);
  const bindingReasoningControl: ReasoningControl = bindingProvider?.reasoning_supported
    ? "levels"
    : "none";
  const bindingReasoningOptions = REASONING_LEVEL_OPTIONS;
  const bindingReasoningInherited = reasoningLabel(
    bindingReasoningControl,
    bindingProvider?.reasoning_default,
  );
  const stageOverrideMode =
    bindingScope === "global" && Boolean(bindingCallPoint) && bindingCallPoint !== "default";
  const bindingCallPointOptions =
    bindingScope === "scenario"
      ? [
          { value: "default", label: "整个场景" },
          ...STAGE_OPTIONS.filter((item) => !["default", "plain_agent"].includes(item.value)),
        ]
      : STAGE_OPTIONS;
  const bindingModalTitle =
    bindingScope === "scenario"
      ? editingBinding
        ? "编辑场景覆盖"
        : "新增场景覆盖"
      : bindingCallPoint === "default"
        ? "系统默认模型"
        : `阶段覆盖 · ${
            STAGE_OPTIONS.find((item) => item.value === bindingCallPoint)?.label ||
            bindingCallPoint ||
            ""
          }`;

  const reasoningTagLabel = (effective?: LlmEffective | null): string => {
    if (!effective?.reasoning_level) return "";
    const provider = providers.find(
      (item) => item.provider_key === effective.provider_key,
    );
    const control: ReasoningControl = provider?.reasoning_supported ? "levels" : "none";
    return reasoningLabel(control, effective.reasoning_level);
  };

  // ------------------------------------------------------------------ provider

  const lookupModelPrice = async (rawName?: string) => {
    const name = String(rawName ?? providerForm.getFieldValue("model_name") ?? "").trim();
    if (!name) {
      setPriceLookup(null);
      lastPriceKey.current = "";
      return;
    }
    const isEmbedding = providerForm.getFieldValue("model_type") === "embedding";
    const embeddingProtocol = providerForm.getFieldValue("embedding_protocol");
    const vendor = isEmbedding
      ? VENDORS.find((item) =>
          item.value === (embeddingProtocol === "dashscope" ? "dashscope" : "custom"),
        )
      : VENDORS.find((item) => item.value === providerForm.getFieldValue("vendor"));
    const planValue = providerForm.getFieldValue("plan");
    const plan = vendor?.plans.find((item) => item.value === planValue) || vendor?.plans[0];
    const baseUrl = isEmbedding
      ? embeddingProtocol === "dashscope"
        ? DASHSCOPE_EMBEDDING_BASE
        : String(providerForm.getFieldValue("base_url") || "").trim()
      : vendor?.value === "custom"
        ? String(providerForm.getFieldValue("base_url") || "").trim()
        : plan?.base_url || "";
    const key = `${vendor?.value || ""}|${baseUrl}|${name}`;
    if (key === lastPriceKey.current) return;
    lastPriceKey.current = key;
    const modelChanged = name !== lastPricedModel.current;
    lastPricedModel.current = name;
    setPriceLooking(true);
    try {
      const result = await api.llm.modelPrice({
        model_name: name,
        vendor: vendor?.value,
        base_url: baseUrl,
      });
      setPriceLookup(result);
      if (modelChanged) {
        providerForm.setFieldsValue({
          context_window_tokens: snapContextWindow(result.context_window),
        });
      }
      if (result.subscription) {
        providerForm.setFieldsValue({ input_price: 0, output_price: 0 });
      } else if (result.found) {
        providerForm.setFieldsValue({
          input_price: result.input_price,
          output_price: result.output_price,
        });
      } else if (modelChanged) {
        providerForm.setFieldsValue({ input_price: undefined, output_price: undefined });
      }
    } catch (error) {
      setPriceLookup(null);
      message.error(getErrorMessage(error));
    } finally {
      setPriceLooking(false);
    }
  };

  const openProvider = (provider: LlmProvider | null) => {
    setEditingProvider(provider);
    setProviderOpen(true);
    setPriceLookup(null);
    lastPriceKey.current = "";
    lastPricedModel.current = "";
    if (provider) {
      const matched = matchVendor(provider.base_url);
      providerForm.setFieldsValue({
        ...provider,
        base_url:
          provider.model_type === "embedding" &&
          provider.embedding_protocol === "dashscope"
            ? DASHSCOPE_EMBEDDING_BASE
            : provider.base_url,
        specialized_protocol:
          provider.model_type === "specialized" && !provider.specialized_protocol
            ? provider.model_task === "text_to_image"
              ? "openai"
              : "generic"
            : provider.specialized_protocol,
        api_key: "",
        context_window_tokens: snapContextWindow(
          provider.context_window_tokens || provider.catalog_context_window,
        ),
        vendor: matched.vendor,
        plan: matched.plan || undefined,
        reasoning_param_style:
          matched.vendor === "custom" && provider.reasoning_param_style !== "none"
            ? provider.reasoning_param_style
            : "",
        reasoning_default: provider.reasoning_supported
          ? provider.reasoning_default
          : "",
        relay_enabled: provider.relay_enabled,
      });
    } else {
      providerForm.resetFields();
      providerForm.setFieldsValue({
        provider_type: "openai_compatible",
        model_type: "task",
        model_task: undefined,
        specialized_protocol: undefined,
        embedding_modality: "text",
        embedding_protocol: "openai",
        base_url: undefined,
        vendor: undefined,
        plan: undefined,
        context_window_tokens: undefined,
        reasoning_default: "",
        reasoning_param_style: "",
        vision_supported: false,
        is_active: true,
        relay_enabled: false,
      });
    }
  };

  const submitProvider = async () => {
    const values = (await providerForm.validateFields()) as LlmProviderPayload & {
      vendor?: string;
      plan?: string;
    };
    const isEmbedding = values.model_type === "embedding";
    let baseUrl = "";
    if (isEmbedding) {
      baseUrl =
        values.embedding_protocol === "dashscope"
          ? DASHSCOPE_EMBEDDING_BASE
          : String(values.base_url || "").trim();
      if (!baseUrl) {
        message.error("请填写 Base URL");
        return;
      }
    } else {
      const vendor = VENDORS.find((item) => item.value === values.vendor);
      if (!vendor) {
        message.error("请选择厂商");
        return;
      }
      const plan =
        vendor.plans.find((item) => item.value === values.plan) || vendor.plans[0];
      baseUrl =
        vendor.value === "custom" ? String(values.base_url || "").trim() : plan?.base_url || "";
    }
    const isSpecialized = values.model_type === "specialized";
    const isRerank = isSpecialized && values.model_task === "rerank";
    const isTextToImage = isSpecialized && values.model_task === "text_to_image";
    const specializedProtocol = isRerank
      ? values.specialized_protocol === "dashscope"
        ? "dashscope"
        : "generic"
      : isTextToImage
        ? values.specialized_protocol === "dashscope"
          ? "dashscope"
          : "openai"
        : "";
    const payload: LlmProviderPayload = {
      provider_key: values.provider_key,
      model_name: values.model_name,
      provider_type: values.provider_type || "openai_compatible",
      base_url: baseUrl,
      is_active: Boolean(values.is_active),
      relay_enabled: supportsRelay(values.model_type) && Boolean(values.relay_enabled),
      model_type: values.model_type || "task",
      model_task: isSpecialized ? values.model_task : "",
      specialized_protocol: specializedProtocol,
    };
    if (values.model_type === "embedding") {
      payload.embedding_modality = values.embedding_modality || "text";
      payload.embedding_protocol = values.embedding_protocol || "openai";
    }
    if (values.input_price !== undefined && values.input_price !== null) {
      payload.input_price = Number(values.input_price);
    } else if (editingProvider) {
      payload.input_price = 0;
    }
    if (values.output_price !== undefined && values.output_price !== null) {
      payload.output_price = Number(values.output_price);
    } else if (editingProvider) {
      payload.output_price = 0;
    }
    if (values.api_key) payload.api_key = values.api_key;
    if (values.model_type === "task") {
      const strength = String(values.reasoning_default || "").trim();
      const style =
        values.vendor === "custom"
          ? String(values.reasoning_param_style || "").trim()
          : "";
      payload.context_window_tokens = Number(values.context_window_tokens || 0);
      payload.max_output_tokens = 0;
      payload.reasoning_supported = Boolean(strength);
      payload.reasoning_default = strength;
      payload.reasoning_param_style = style;
      payload.vision_supported = Boolean(values.vision_supported);
      payload.fixed_temperature =
        values.fixed_temperature === undefined || values.fixed_temperature === null
          ? null
          : Number(values.fixed_temperature);
    } else {
      payload.vision_supported = false;
      payload.fixed_temperature = null;
    }
    setProviderSaving(true);
    try {
      if (editingProvider) {
        await api.llm.providers.update(editingProvider.id, payload);
      } else {
        await api.llm.providers.create(payload);
      }
      message.success("模型已保存");
      setProviderOpen(false);
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setProviderSaving(false);
    }
  };

  const removeProvider = async (provider: LlmProvider) => {
    try {
      await api.llm.providers.remove(provider.id);
      message.success("已删除");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const toggleProviderState = async (
    provider: LlmProvider,
    payload: { is_active?: boolean; relay_enabled?: boolean },
  ) => {
    if (togglingId !== null) return;
    setTogglingId(provider.id);
    try {
      const updated = await api.llm.providers.toggle(provider.id, payload);
      setProviders((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      void api.llm
        .routing(stageScenarioId)
        .then((result) => setRouting((prev) =>
          prev?.scenario_id === result.scenario_id ? result : prev
        ))
        .catch(() => {
          /* non-critical */
        });
      if (payload.is_active === false) {
        message.success("模型已关闭，转发已同步关闭");
      } else if (payload.is_active === true) {
        message.success("模型已启动");
      } else if (payload.relay_enabled === true) {
        message.success("转发已启动，模型状态已同步为启动");
      } else if (payload.relay_enabled === false) {
        message.success("转发已关闭");
      }
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setTogglingId(null);
    }
  };

  const importEnv = async () => {
    try {
      await api.llm.providers.importEnv();
      message.success("已从环境变量导入默认路由");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  // ------------------------------------------------------------------ binding

  const findBinding = (callPoint: string, scenarioId: string) =>
    routing?.bindings.find(
      (item) => item.call_point === callPoint && item.scenario_id === scenarioId,
    ) ?? null;

  const fillBinding = (scope: Scope, callPoint: string, scenarioId: string) => {
    // A blank scenario in the add dialog must never select a global binding.
    const binding = scope === "scenario" && !scenarioId
      ? null
      : findBinding(callPoint, scenarioId);
    setEditingBinding(binding);
    const inherit = scope === "global" && callPoint !== "default" && !binding?.is_active;
    bindingForm.setFieldsValue({
      call_point: callPoint,
      scenario_id: scenarioId || undefined,
      provider_key: inherit ? INHERIT_MODEL_VALUE : binding?.provider_key,
      model_name: inherit ? "" : binding?.model_name,
      reasoning_level: inherit ? undefined : binding?.reasoning_level || undefined,
      is_active: binding?.is_active ?? true,
    });
  };

  // With no call point the user can choose any scenario and stage in the dialog.
  const openBinding = (callPoint?: string, scenarioId = "") => {
    const scope = scenarioId || !callPoint ? "scenario" : "global";
    setBindingScope(scope);
    setBindingCallPointLocked(Boolean(callPoint));
    bindingForm.resetFields();
    fillBinding(scope, callPoint || "default", scenarioId);
    setBindingOpen(true);
  };

  const submitBinding = async () => {
    const values = await bindingForm.validateFields();
    if (bindingScope === "scenario" && !values.scenario_id) {
      message.error("请选择场景");
      return;
    }
    if (stageOverrideMode && values.provider_key === INHERIT_MODEL_VALUE) {
      setBindingSaving(true);
      try {
        if (editingBinding) {
          await api.llm.bindings.remove(editingBinding.id);
        }
        message.success("已继承系统默认");
        setBindingOpen(false);
        await load();
      } catch (error) {
        message.error(getErrorMessage(error));
      } finally {
        setBindingSaving(false);
      }
      return;
    }
    const targetProvider = providers.find(
      (provider) => provider.provider_key === values.provider_key,
    );
    const targetControl: ReasoningControl = targetProvider?.reasoning_supported
      ? "levels"
      : "none";
    const payload: LlmBindingPayload = {
      call_point: values.call_point,
      scenario_id: bindingScope === "scenario" ? values.scenario_id : "",
      provider_key: values.provider_key,
      model_name: values.model_name,
      reasoning_level:
        targetControl === "none" ? "" : values.reasoning_level || "",
      is_active: bindingScope === "scenario" ? Boolean(values.is_active) : true,
    };
    setBindingSaving(true);
    try {
      if (editingBinding) {
        await api.llm.bindings.update(editingBinding.id, payload);
      } else {
        await api.llm.bindings.create(payload);
      }
      message.success("路由已保存");
      setBindingOpen(false);
      await load(payload.scenario_id || stageScenarioId);
    } catch (error) {
      if (
        isAxiosError(error) && error.response?.status === 409 &&
        String(error.response.data?.detail).includes("binding already exists")
      ) {
        setBindingOpen(false);
        await load(payload.scenario_id || stageScenarioId);
        message.warning("该配置已存在，已重新加载列表，请编辑已有配置。");
      } else {
        message.error(getErrorMessage(error));
      }
    } finally {
      setBindingSaving(false);
    }
  };

  const removeBinding = async (binding: LlmBinding) => {
    try {
      await api.llm.bindings.remove(binding.id);
      message.success("已删除");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const refresh = async () => {
    try {
      const result = await api.llm.refresh();
      const { tests } = result;
      if (tests.failed) {
        const failures = tests.results
          .filter((item) => !item.ok)
          .map((item) => `${item.display_name}: ${item.error || "连通失败"}`)
          .join("；");
        message.error(`路由快照已刷新，${tests.passed}/${tests.total} 个模型连通正常。失败模型：${failures}`);
      } else {
        message.success(`路由快照已刷新，${tests.total} 个模型全部连通正常`);
      }
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openEmbedding = () => {
    setEmbeddingOpen(true);
    embeddingForm.setFieldsValue({
      provider_key: embeddingBinding?.provider_key || embeddingProviders[0]?.provider_key,
    });
  };

  const submitEmbedding = async () => {
    const values = await embeddingForm.validateFields();
    const selected = providers.find((item) => item.provider_key === values.provider_key);
    if (!selected) {
      message.error("请选择向量模型");
      return;
    }
    const payload: LlmBindingPayload = {
      call_point: "embedding_default",
      scenario_id: "",
      provider_key: selected.provider_key,
      model_name: selected.model_name,
      is_active: true,
    };
    setEmbeddingSaving(true);
    try {
      if (embeddingBinding) {
        await api.llm.bindings.update(embeddingBinding.id, payload);
      } else {
        await api.llm.bindings.create(payload);
      }
      message.success("默认向量模型已保存");
      setEmbeddingOpen(false);
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setEmbeddingSaving(false);
    }
  };

  const defaultBinding = findBinding("default", "");
  const embeddingBinding = findBinding("embedding_default", "");
  const scenarioDefault = stageScenarioId ? findBinding("default", stageScenarioId) : null;
  const stages = (routing?.stages || [])
    .filter((stage) => !stageScenarioId || stage.call_point !== "plain_agent")
    .sort((a, b) => STAGE_ORDER.indexOf(a.call_point) - STAGE_ORDER.indexOf(b.call_point));
  const scenarioBindings =
    routing?.bindings.filter(
      (binding) => binding.scenario_id && !binding.call_point.startsWith("plugin:"),
    ) || [];
  const pluginConfigured = (routing?.bindings || []).filter(
    (binding) =>
      binding.call_point.startsWith("plugin:") && !binding.scenario_id && binding.is_active,
  ).length;

  const providerTab = (
    <div>
      <div className="toolbar-row">
        {canManage ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openProvider(null)}>
            新增模型
          </Button>
        ) : null}
        <Typography.Text className="toolbar-note">
          先绑定可用模型：厂商端点 + 模型 ID + API Key；保存前可验证连通性。
        </Typography.Text>
      </div>
      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索模型名 / 标识 / 模型 ID"
          style={{ width: 280 }}
          value={providerKeyword}
          onChange={(event) => setProviderKeyword(event.target.value)}
        />
        <Select
          allowClear
          placeholder="模型类型"
          style={{ width: 140 }}
          value={providerTypeFilter}
          onChange={setProviderTypeFilter}
          options={MODEL_TYPE_OPTIONS}
        />
        <Select
          allowClear
          placeholder="状态"
          style={{ width: 120 }}
          value={providerStatusFilter}
          onChange={setProviderStatusFilter}
          options={[
            { value: true, label: "启用" },
            { value: false, label: "停用" },
          ]}
        />
        <Select
          allowClear
          placeholder="是否支持转发"
          style={{ width: 150 }}
          value={providerRelayFilter}
          onChange={setProviderRelayFilter}
          options={[
            { value: true, label: "支持转发" },
            { value: false, label: "不支持转发" },
          ]}
        />
        <Typography.Text className="toolbar-note">
          当前 {filteredProviders.length} / {providers.length} 个模型
        </Typography.Text>
      </div>
      <Table<LlmProvider>
        rowKey="id"
        loading={loading}
        dataSource={filteredProviders}
        pagination={false}
        scroll={{ x: 1180 }}
        locale={{
              emptyText:
                providers.length === 0
                  ? "还没有模型，先新增一个或从环境变量导入"
                  : "没有符合条件的模型",
            }}
        columns={[
          {
            title: "模型",
            dataIndex: "provider_key",
            width: 210,
            render: (value: string) => (
              <Space size={10}>
                <span
                  className="stat-icon"
                  style={{ width: 32, height: 32, fontSize: 14, color: "#1d4ed8", background: "#e8f2ff" }}
                >
                  <CloudServerOutlined />
                </span>
                <div>{value}</div>
              </Space>
            ),
          },
          {
            title: "模型 ID",
            dataIndex: "model_name",
            width: 170,
            render: (value: string) => <span className="mono">{value || "-"}</span>,
          },
          {
            title: "类型",
            dataIndex: "model_type",
            width: 130,
            render: (value: string, row) => (
              <Tag
                color={
                  value === "embedding"
                    ? "geekblue"
                    : value === "specialized"
                      ? "gold"
                      : "blue"
                }
              >
                {MODEL_TYPE_LABEL[value] || value}
                {value === "embedding"
                  ? ` · ${EMBEDDING_MODALITY_LABEL[row.embedding_modality] || "文字"} · ${
                      row.embedding_dim ? `${row.embedding_dim} 维` : "—"
                    }`
                  : value === "specialized" && row.model_task
                    ? ` · ${MODEL_TASK_LABEL[row.model_task] || row.model_task}`
                    : ""}
              </Tag>
            ),
          },
          {
            title: "能力",
            width: 150,
            render: (_, row) =>
              row.model_type === "task" ? (
                <Space size={4} wrap>
                  <Tag>{contextLabel(row.context_window_tokens || row.catalog_context_window)}</Tag>
                  <Tag color={row.reasoning_supported ? "purple" : undefined}>
                    思考·{reasoningLabel(row.reasoning_control, row.reasoning_default)}
                  </Tag>
                  {row.fixed_temperature !== null && row.fixed_temperature !== undefined ? (
                    <Tag color="geekblue">温度 {row.fixed_temperature}</Tag>
                  ) : null}
                  {row.vision_supported ? <Tag color="cyan">图片</Tag> : null}
                  {row.provider_type === "anthropic_compatible" ? (
                    <Tag color="magenta">Anthropic</Tag>
                  ) : null}
                </Space>
              ) : (
                <span className="cell-sub">—</span>
              ),
          },
          {
            title: "Key",
            dataIndex: "api_key_hint",
            width: 110,
            render: (value: string) => <Tag>{value || "未配置"}</Tag>,
          },
          {
            title: "连通",
            dataIndex: "verified",
            width: 110,
            render: (value: boolean, row) => (
              <Tag
                color={value ? "success" : "default"}
                title={row.last_error || undefined}
              >
                {value ? `${row.last_latency_ms}ms` : "未验证"}
              </Tag>
            ),
          },
          {
            title: "状态 / 转发",
            width: 140,
            render: (_, row) => {
              const canRelay = supportsRelay(row.model_type);
              const interactive = canManage && togglingId === null;
              const toggleStatus = () =>
                void toggleProviderState(
                  row,
                  row.is_active ? { is_active: false } : { is_active: true },
                );
              const toggleRelay = () =>
                void toggleProviderState(
                  row,
                  row.relay_enabled ? { relay_enabled: false } : { relay_enabled: true },
                );
              const statusWord = row.is_active ? "启动" : "关闭";
              const relayWord = row.relay_enabled ? "启动" : "关闭";
              return (
                <div className="model-status-cell">
                  <div className="model-status-line">
                    <span className="cell-sub">状态:</span>
                    {interactive ? (
                      <span
                        className={`status-toggle ${row.is_active ? "on" : "off"}`}
                        role="button"
                        tabIndex={0}
                        onClick={toggleStatus}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            toggleStatus();
                          }
                        }}
                      >
                        {statusWord}
                      </span>
                    ) : (
                      <span className={`status-text ${row.is_active ? "on" : "off"}`}>
                        {statusWord}
                      </span>
                    )}
                  </div>
                  <div className="model-status-line">
                    <span className="cell-sub">转发:</span>
                    {!canRelay ? (
                      <Tooltip title="仅文本模型和向量模型支持转发">
                        <span className="status-text off">{relayWord}</span>
                      </Tooltip>
                    ) : interactive ? (
                      <span
                        className={`status-toggle ${row.relay_enabled ? "on" : "off"}`}
                        role="button"
                        tabIndex={0}
                        onClick={toggleRelay}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            toggleRelay();
                          }
                        }}
                      >
                        {relayWord}
                      </span>
                    ) : (
                      <span className={`status-text ${row.relay_enabled ? "on" : "off"}`}>
                        {relayWord}
                      </span>
                    )}
                  </div>
                </div>
              );
            },
          },
          {
            title: "操作",
            width: 150,
            render: (_, row) =>
              canManage ? (
                <Space split={<Divider type="vertical" />} size={0}>
                  <Button type="link" size="small" onClick={() => openProvider(row)}>
                    编辑
                  </Button>
                  {row.is_active ? (
                    <Tooltip title="当前模型使用中,如需删除先修改状态">
                      <span className="model-delete-disabled">
                        <Button
                          type="link"
                          size="small"
                          disabled
                          className="model-delete-btn"
                        >
                          删除
                        </Button>
                      </span>
                    </Tooltip>
                  ) : (
                    <Popconfirm title="删除该模型？" onConfirm={() => void removeProvider(row)}>
                      <Button type="link" size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              ) : null,
          },
        ]}
      />
    </div>
  );

  const routingTab = (
    <div className="model-hierarchy">
      {taskProviders.length === 0 ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="没有可用的文本模型，请先在『模型管理』新增文本模型"
        />
      ) : null}
      <Card className="section-card level-card system-level" loading={loading && !routing}>
        <div className="level-head">
          <span className="level-badge">1</span>
          <div>
            <h5>系统默认</h5>
            <p>所有未单独配置的模型最终都会落到这里，必须配置。</p>
          </div>
          <Tag color={routing?.default_effective ? "success" : "error"}>
            {routing?.default_effective ? "已配置" : "必须配置"}
          </Tag>
        </div>
        <div className="system-model-main">
          {routing?.default_effective ? (
            <Space wrap>
              <span className="system-model-name">{routing.default_effective.provider_key}</span>
              <Tag color={sourceColor(routing.default_effective.source)}>
                {SOURCE_LABEL[routing.default_effective.source] || routing.default_effective.source}
              </Tag>
              {routing.default_effective.reasoning_level ? (
                <Tag color="purple">
                  思考 · {reasoningTagLabel(routing.default_effective)}
                </Tag>
              ) : null}
            </Space>
          ) : (
            <span className="model-empty">未配置默认模型</span>
          )}
        </div>
        <Space wrap>
          {canAssign ? (
            <Button
              type="primary"
              disabled={taskProviders.length === 0}
              onClick={() => openBinding("default")}
            >
              {defaultBinding ? "修改默认模型" : "配置默认模型"}
            </Button>
          ) : null}
          {isSuperuser ? (
            <Button
              icon={<ExperimentOutlined />}
              disabled={!routing?.env.configured}
              onClick={() => void importEnv()}
            >
              从 .env 导入
            </Button>
          ) : null}
        </Space>
        <Divider style={{ margin: "16px 0" }} />
        <Space direction="vertical" size={4}>
          <Typography.Text type="secondary">
            环境变量兜底：
            {routing?.env.configured
              ? `${routing.env.model}（${routing.env.api_key_hint}）`
              : "未配置"}
          </Typography.Text>
          <Typography.Text type="secondary">
            快照：{routing?.snapshot.loaded ? `已加载，${routing.snapshot.age_seconds}s 前` : "未加载"}
          </Typography.Text>
          {routing?.secret_key_source === "derived-from-jwt" ? (
            <Typography.Text type="warning">
              密钥加密使用 JWT_SECRET 派生，生产建议设置独立 OH_SECRET_KEY
            </Typography.Text>
          ) : null}
        </Space>
      </Card>

      <Card className="section-card level-card" loading={loading && !routing} style={{ marginTop: 16 }}>
        <div className="level-head">
          <span className="level-badge">V</span>
          <div>
            <h5>默认向量模型</h5>
            <p>知识库上传时用它做向量化；换模型后需对已有知识库执行「重建索引」。</p>
          </div>
          <Tag color={routing?.embedding_default.effective ? "success" : "warning"}>
            {routing?.embedding_default.effective ? "已配置" : "未配置"}
          </Tag>
        </div>
        <div className="system-model-main">
          {routing?.embedding_default.effective ? (
            <Space wrap>
              <span className="system-model-name">
                {routing.embedding_default.effective.provider_key}
              </span>
              {routing.embedding_default.effective.embedding_dim ? (
                <Tag color="geekblue">
                  {routing.embedding_default.effective.embedding_dim} 维
                </Tag>
              ) : null}
            </Space>
          ) : (
            <span className="model-empty">未配置（上传知识库文件会被拒绝）</span>
          )}
        </div>
        {canAssign ? (
          <Button type="primary" onClick={openEmbedding}>
            {routing?.embedding_default.effective ? "修改默认向量模型" : "配置默认向量模型"}
          </Button>
        ) : null}
      </Card>

      <div className="level-connector">
        <span>↓ 阶段路由</span>
      </div>

      <Card className="section-card level-card stage-level" loading={loading && !routing}>
        <div className="level-head">
          <span className="level-badge">2</span>
          <div>
            <h5>阶段配置</h5>
            <p>
              依次使用场景专属阶段、整个场景、全局阶段、系统默认。独立绑定的插件优先使用插件模型。② 工具与技能选择不调用模型。
            </p>
          </div>
        </div>
        {canSeeScenario ? (
          <Space wrap style={{ marginTop: 16 }}>
            <Typography.Text strong>设置范围</Typography.Text>
            <Select
              aria-label="设置范围"
              showSearch
              optionFilterProp="label"
              style={{ width: 320, maxWidth: "70vw" }}
              value={stageScenarioId}
              loading={loading}
              disabled={loading}
              onChange={(id) => void load(id, true)}
              options={[{ value: "", label: "全局阶段" }, ...scenarioOptions]}
            />
            {stageScenarioId ? (
              <>
                <Tag color={scenarioDefault?.is_active ? "blue" : "default"}>
                  整个场景 · {scenarioDefault?.is_active
                    ? scenarioDefault.provider_key
                    : "继承全局配置"}
                </Tag>
                {canAssign ? (
                  <Button
                    size="small"
                    disabled={loading || !taskProviders.length}
                    onClick={() => openBinding("default", stageScenarioId)}
                  >
                    {scenarioDefault ? "编辑整个场景" : "设置整个场景"}
                  </Button>
                ) : null}
              </>
            ) : null}
          </Space>
        ) : null}
        <Row gutter={[12, 12]} style={{ marginTop: 16 }}>
          {stages.map((stage) => {
            const existing = findBinding(stage.call_point, stageScenarioId);
            const effective = stage.effective;
            const direct = effective?.source === (stageScenarioId ? "stage_scenario" : "stage");
            return (
              <Col key={stage.call_point} xs={24} md={12} xl={8}>
                <div className={`stage-card ${direct ? "overridden" : ""}`}>
                  <div className="stage-top">
                    <strong>{stageLabelWithMark(stage.label)}</strong>
                    <Tag color={direct ? "blue" : effective ? "gold" : "error"}>
                      {effective ? SOURCE_LABEL[effective.source] || effective.source : "未配置"}
                    </Tag>
                  </div>
                  <div className="stage-model">{effective?.provider_key || "未配置"}</div>
                  <div className="stage-source">
                    {existing && !existing.is_active ? "本级配置已停用 · " : null}
                    {direct ? "本级指定" : effective ? "继承上级配置" : "没有可用的模型"}
                    {effective?.reasoning_level ? ` · 思考强度 ${reasoningTagLabel(effective)}` : null}
                  </div>
                  {canAssign ? (
                    <Button
                      size="small"
                      type="link"
                      disabled={loading || !taskProviders.length}
                      onClick={() => openBinding(stage.call_point, stageScenarioId)}
                    >
                      {existing ? "编辑" : "设置"}{stageScenarioId ? "场景专属阶段" : "全局阶段"}
                    </Button>
                  ) : null}
                </div>
              </Col>
            );
          })}
        </Row>
      </Card>

      <div className="level-connector">
        <span>↓ 插件未配置时继承阶段</span>
      </div>

      <Card className="section-card level-card plugin-level">
        <div className="level-head">
          <span className="level-badge">3</span>
          <div>
            <h5>插件配置</h5>
            <p>
              仅 ① 守门员与 ⑥ 回复收口插件支持插件级模型，在「管道插件」中单独维护：插件行右侧「模型设置」。未配置时继承对应场景的阶段路由；②③④⑤ 由阶段配置驱动。
            </p>
          </div>
        </div>
        <Space wrap style={{ marginTop: 14 }}>
          <Tag color="purple">{pluginConfigured} 个插件已单独配置</Tag>
          {can(P.PLUGIN_VIEW) ? (
            <Button onClick={() => navigate("/tools/plugins")}>去管道插件配置</Button>
          ) : null}
        </Space>
      </Card>

      {canSeeScenario ? (
      <Card
        className="section-card"
        title={`场景覆盖（${scenarioBindings.length}）`}
        extra={
          canAssign ? (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              disabled={loading || taskProviders.length === 0 || !scenarios.length}
              onClick={() => openBinding()}
            >
              新增场景覆盖
            </Button>
          ) : null
        }
        style={{ marginTop: 20 }}
      >
        <Table<LlmBinding>
          rowKey="id"
          loading={loading}
          dataSource={scenarioBindings}
          pagination={false}
          scroll={{ x: 900 }}
          locale={{ emptyText: "还没有场景级覆盖，所有场景都会使用阶段/系统默认模型" }}
          columns={[
            {
              title: "场景",
              dataIndex: "scenario_id",
              width: 220,
              render: (value: string) => <Tag>{scenarioMap.get(value) || value}</Tag>,
            },
            {
              title: "调用点",
              dataIndex: "call_point",
              render: (value: string) => callPointLabel(value),
            },
            {
              title: "模型",
              dataIndex: "provider_key",
              width: 280,
              render: (value: string, row) => (
                <div>
                  <div>{value}</div>
                  <div className="mono">{row.model_name}</div>
                </div>
              ),
            },
            {
              title: "状态",
              dataIndex: "is_active",
              width: 90,
              render: (value: boolean) =>
                value ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>,
            },
            {
              title: "操作",
              width: 150,
              render: (_, row) =>
                canAssign ? (
                  <Space split={<Divider type="vertical" />} size={0}>
                    <Button type="link" size="small" onClick={() => openBinding(row.call_point, row.scenario_id)}>
                      编辑
                    </Button>
                    <Popconfirm title="删除该场景覆盖？" onConfirm={() => void removeBinding(row)}>
                      <Button type="link" size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  </Space>
                ) : null,
            },
          ]}
        />
      </Card>
    ) : null}
    </div>
  );

  return (
    <div>
      <PageHeader
        title="模型配置"
        subtitle="选择全局或具体场景，查看并设置各阶段使用的模型"
        extra={
          <>
            {canAssign ? (
              <Button icon={<SyncOutlined />} onClick={() => void refresh()}>
                刷新快照
              </Button>
            ) : null}
            {canManage ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openProvider(null)}>
                新增模型
              </Button>
            ) : null}
          </>
        }
      />

      <Card className="section-card">
        <Tabs
          items={[
            { key: "routing", label: "路由与默认模型", children: routingTab },
            { key: "providers", label: `模型管理（${providers.length}）`, children: providerTab },
            {
              key: "debug",
              label: "模型调试",
              children: (
                <ModelDebugPanel
                  providers={providers}
                  loading={loading}
                  canManage={canManage}
                  onRefresh={load}
                />
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={providerOpen}
        title={editingProvider ? "编辑模型" : "新增模型"}
        onCancel={() => setProviderOpen(false)}
        onOk={submitProvider}
        confirmLoading={providerSaving}
        width={700}
        destroyOnHidden
      >
        <Form form={providerForm} layout="vertical">
          <Form.Item
            name="model_type"
            label="模型类型"
            rules={[{ required: true, message: "请选择模型类型" }]}
          >
            <Select
              options={MODEL_TYPE_OPTIONS}
              onChange={(value) => {
                setPriceLookup(null);
                lastPriceKey.current = "";
                providerForm.setFieldsValue({
                  relay_enabled: false,
                  model_task: value === "specialized" ? "rerank" : undefined,
                  specialized_protocol:
                    value === "specialized" ? "generic" : undefined,
                  embedding_modality: value === "embedding" ? "text" : undefined,
                  embedding_protocol: value === "embedding" ? "openai" : undefined,
                  ...(value === "embedding"
                    ? { vendor: undefined, plan: undefined, base_url: undefined }
                    : {}),
                  ...(value === "task"
                    ? {}
                    : {
                        context_window_tokens: undefined,
                        reasoning_default: "",
                        reasoning_param_style: "",
                      }),
                });
              }}
            />
          </Form.Item>
          {providerModelType === "specialized" ? (
            <Form.Item
              name="model_task"
              label="专用任务"
              rules={[{ required: true, message: "请选择专用任务" }]}
            >
              <Select
                placeholder="请选择专用任务"
                onChange={(value) => {
                  providerForm.setFieldsValue({
                    specialized_protocol:
                      value === "text_to_image" ? "openai" : value === "rerank" ? "generic" : undefined,
                  });
                }}
                options={MODEL_TASK_OPTIONS.map((item) => ({
                  value: item.value,
                  disabled: item.disabled,
                  label: item.disabled ? (
                    <Tooltip title="敬请期待">
                      <span title="敬请期待">{item.label}</span>
                    </Tooltip>
                  ) : (
                    item.label
                  ),
                }))}
              />
            </Form.Item>
          ) : null}
          {providerModelType === "embedding" ? (
            <>
              <Form.Item
                name="embedding_modality"
                label="向量模态"
                rules={[{ required: true, message: "请选择向量模态" }]}
                extra="图片/多模态模型会同时做文本与图片探针，两种向量维度必须一致。"
              >
                <Select options={EMBEDDING_MODALITY_OPTIONS} />
              </Form.Item>
              <Form.Item
                name="embedding_protocol"
                label="请求协议"
                rules={[{ required: true, message: "请选择请求协议" }]}
                extra={
                  providerEmbeddingProtocol === "dashscope"
                    ? "百炼多模态向量使用原生接口，Base URL 固定为 api/v1。"
                    : "调用 POST {base_url}/embeddings；图片以 data URL 或 image_url 对象提交。"
                }
              >
                <Select
                  options={EMBEDDING_PROTOCOL_OPTIONS}
                  onChange={(value) => {
                    if (value === "dashscope") {
                      providerForm.setFieldsValue({ base_url: DASHSCOPE_EMBEDDING_BASE });
                    } else if (
                      providerForm.getFieldValue("base_url") === DASHSCOPE_EMBEDDING_BASE
                    ) {
                      providerForm.setFieldsValue({ base_url: undefined });
                    }
                  }}
                />
              </Form.Item>
              <Form.Item
                name="base_url"
                label="Base URL"
                rules={[{ required: true, message: "请输入 Base URL" }]}
                extra={
                  providerEmbeddingProtocol === "dashscope"
                    ? "百炼原生多模态接口固定使用该地址，无需填写 /services/... 路径。"
                    : "填到 /v1 或 /compatible-mode/v1，系统会自动追加 /embeddings。"
                }
              >
                <Input
                  disabled={providerEmbeddingProtocol === "dashscope"}
                  placeholder="https://your-gateway.example.com/v1"
                />
              </Form.Item>
            </>
          ) : null}
          {providerModelType === "specialized" && providerModelTask === "rerank" ? (
            <Form.Item
              name="specialized_protocol"
              label="重排序协议"
              rules={[{ required: true, message: "请选择重排序协议" }]}
              extra={
                providerRerankProtocol === "dashscope"
                  ? "填 .../compatible-api/v1 会自动补 /reranks；也可填完整原生接口 .../api/v1/services/rerank/text-rerank/text-rerank。"
                  : "调用 POST {base_url}/rerank，适用于 Jina / Cohere / SiliconFlow / TEI。"
              }
            >
              <Select options={RERANK_PROTOCOL_OPTIONS} />
            </Form.Item>
          ) : null}
          {providerModelType === "specialized" && providerModelTask === "text_to_image" ? (
            <Form.Item
              name="specialized_protocol"
              label="生图协议"
              rules={[{ required: true, message: "请选择生图协议" }]}
              extra={
                providerRerankProtocol === "dashscope"
                  ? "填 .../api/v1 会自动补 /services/aigc/multimodal-generation/generation；也可填完整原生接口。"
                  : "调用 POST {base_url}/images/generations，适用于 OpenAI 兼容生图网关。"
              }
            >
              <Select options={IMAGE_GEN_PROTOCOL_OPTIONS} />
            </Form.Item>
          ) : null}
          {providerModelType !== "embedding" ? (
            <>
              <Form.Item
                name="vendor"
                label="厂商"
                rules={[{ required: true, message: "请选择厂商" }]}
                extra={
                  providerModelType === "task"
                    ? "思考参数格式按接入厂商自动识别，无需手动选择开关或档位"
                    : undefined
                }
              >
                <Select
                  placeholder="选择厂商"
                  options={VENDORS.map((vendor) => ({
                    value: vendor.value,
                    label: vendor.label,
                  }))}
                  onChange={(value) => {
                    const vendor = VENDORS.find((item) => item.value === value);
                    const options = reasoningOptionsForStyle(
                      value === "custom" ? "" : styleForVendor(value),
                    );
                    const current = providerForm.getFieldValue("reasoning_default");
                    providerForm.setFieldsValue({
                      plan: vendor?.plans[0]?.value,
                      base_url: value === "custom" ? "" : undefined,
                      reasoning_param_style: "",
                      reasoning_default: options.some((item) => item.value === current)
                        ? current
                        : "",
                    });
                    void lookupModelPrice();
                  }}
                />
              </Form.Item>
              {vendorPlans.length > 1 ? (
                <Form.Item
                  name="plan"
                  label="类型"
                  rules={[{ required: true, message: "请选择类型" }]}
                >
                  <Select
                    options={vendorPlans.map((plan) => ({
                      value: plan.value,
                      label: plan.label,
                    }))}
                    onChange={() => void lookupModelPrice()}
                  />
                </Form.Item>
              ) : null}
            </>
          ) : null}
          <Form.Item
            name="provider_key"
            label="Ocean标识"
            rules={[{ required: true, message: "请输入唯一标识" }]}
            extra="本地唯一标识；改名会同步更新路由绑定、知识库、Agent 模型覆盖与 API Key 白名单"
          >
            <Input placeholder="例如：qwen-plus / deepseek-chat" />
          </Form.Item>
          <Form.Item
            name="model_name"
            label="模型 ID"
            rules={[{ required: true, message: "请输入厂商侧模型 ID" }]}
          >
            <Input
              placeholder={activeVendor?.model_hint || "厂商侧模型 ID"}
              onBlur={(event) => void lookupModelPrice(event.target.value)}
            />
          </Form.Item>
          <Form.Item
            name="api_key"
            label="API Key"
            rules={editingProvider ? [] : [{ required: true, message: "请输入 API Key" }]}
            extra={editingProvider ? "留空则不修改已保存的密钥" : "保存后只回显尾号"}
          >
            <Input.Password placeholder={editingProvider ? "留空不修改" : "sk-..."} />
          </Form.Item>
          {providerModelType !== "embedding" && isCustomVendor ? (
            <>
              <Form.Item name="provider_type" label="协议">
                <Select
                  options={[
                    { value: "openai_compatible", label: "OpenAI 兼容" },
                    ...(providerModelType === "task"
                      ? [{ value: "anthropic_compatible", label: "Anthropic 兼容" }]
                      : []),
                  ]}
                  onChange={(value?: string) => {
                    if (value === "anthropic_compatible") {
                      providerForm.setFieldsValue({ vision_supported: false });
                    }
                  }}
                />
              </Form.Item>
              <Form.Item
                name="base_url"
                label="Base URL"
                rules={[{ required: true, message: "请输入 Base URL" }]}
              >
                <Input
                  placeholder={
                    providerProtocol === "anthropic_compatible"
                      ? "https://api.anthropic.com"
                      : "https://your-gateway.example.com/v1"
                  }
                />
              </Form.Item>
            </>
          ) : null}
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="input_price" label="输入单价（元/百万 token）">
                <InputNumber
                  min={0}
                  max={100000}
                  step={0.01}
                  style={{ width: "100%" }}
                  placeholder="不填默认 0"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="output_price" label="输出单价（元/百万 token）">
                <InputNumber
                  min={0}
                  max={100000}
                  step={0.01}
                  style={{ width: "100%" }}
                  placeholder="不填默认 0"
                />
              </Form.Item>
            </Col>
          </Row>
          {priceLooking ? (
            <Typography.Text type="secondary" style={{ display: "block", marginTop: -12, marginBottom: 12 }}>
              正在查询官方价目…
            </Typography.Text>
          ) : priceLookup ? (
            <Typography.Text
              type={priceLookup.found || priceLookup.subscription ? "secondary" : "warning"}
              style={{ display: "block", marginTop: -12, marginBottom: 12 }}
            >
              {priceLookup.found
                ? `已按官方价自动填入（来源 ${priceLookup.source || "价目表"}${
                    priceLookup.updated_at ? `，更新于 ${formatTime(priceLookup.updated_at, "YYYY-MM-DD")}` : ""
                  }）${priceLookup.stale ? "，数据可能已过期" : ""}`
                : priceLookup.subscription
                  ? "订阅套餐按 0 计，不填按量单价"
                  : "该模型不在自动价目表中，可不填（默认按 0 计）"}
            </Typography.Text>
          ) : null}
          {supportsRelay(providerModelType) ? (
            <Form.Item
              name="relay_enabled"
              label="允许模型转发"
              valuePropName="checked"
              extra={
                providerModelType === "embedding"
                  ? "开启后请在 API Key 管理中授权。客户端用 Ocean 标识调用 POST /v1/embeddings。"
                  : "开启后可通过 /v1 接口（OpenAI / Anthropic 兼容）使用此模型，客户端模型 ID 填本模型的 Ocean 标识"
              }
            >
              <Switch />
            </Form.Item>
          ) : null}
          {providerModelType === "task" ? (
            <>
              <Form.Item
                name="context_window_tokens"
                label="上下文窗口"
                extra="选取档位；选择模型后自动匹配最近的档位"
              >
                <Select allowClear placeholder="选择上下文窗口档位" options={CONTEXT_WINDOW_OPTIONS} />
              </Form.Item>
              <Form.Item name="fixed_temperature" label="固定温度">
                <InputNumber
                  min={0}
                  max={providerProtocol === "anthropic_compatible" ? 1 : 2}
                  step={0.1}
                  style={{ width: "100%" }}
                  placeholder="留空 = 跟随调用方设置"
                />
              </Form.Item>
              {providerProtocol === "anthropic_compatible" ? null : (
                <Form.Item
                  name="vision_supported"
                  label="支持图片输入（OpenAI image_url）"
                  valuePropName="checked"
                  extra="仅当该模型用于 ⑥ 回复收口且开启此项时，附件才会以图片 parts 发送；否则只发 URL 文本"
                >
                  <Switch />
                </Form.Item>
              )}
              {providerModelType === "task" &&
              providerProtocol !== "anthropic_compatible" ? (
                <>
                  {isCustomVendor ? (
                    <Form.Item
                      name="reasoning_param_style"
                      label="思考参数格式"
                      extra="自定义端点无法自动识别，需指定参数形态；选「默认」表示不下发思考参数"
                    >
                      <Select
                        options={REASONING_STYLE_OPTIONS}
                        onChange={(value?: string) => {
                          const options = reasoningOptionsForStyle(value || "none");
                          const current = providerForm.getFieldValue("reasoning_default");
                          if (!options.some((item) => item.value === current)) {
                            providerForm.setFieldsValue({ reasoning_default: "" });
                          }
                        }}
                      />
                    </Form.Item>
                  ) : null}
                  <Form.Item
                    name="reasoning_default"
                    label="思考控制"
                    extra={
                      providerReasoningControl === "none"
                        ? "当前不会下发思考参数，模型按厂商默认运行。"
                        : "「默认」= 不发送参数，跟随厂商默认；转发时由终端按 Key 权限决定，Agent 未单独覆盖的路由继承此强度。选了关闭/低/中/高则 Agent 与转发都用该档位（厂商档位少的自动折叠映射）。"
                    }
                  >
                    <Select
                      disabled={providerReasoningControl === "none"}
                      options={[
                        { value: "", label: "默认" },
                        ...providerReasoningOptions,
                      ]}
                    />
                  </Form.Item>
                </>
              ) : null}
            </>
          ) : null}
          <Form.Item name="is_active" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={embeddingOpen}
        title="默认向量模型"
        onCancel={() => setEmbeddingOpen(false)}
        onOk={submitEmbedding}
        confirmLoading={embeddingSaving}
        width={560}
        destroyOnHidden
      >
        <Form form={embeddingForm} layout="vertical">
          <Form.Item
            name="provider_key"
            label="向量模型"
            rules={[{ required: true, message: "请选择向量模型" }]}
            extra="上传知识库文件时用它生成向量；只有「向量」类型的模型会出现在这里"
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder={
                embeddingProviders.length
                  ? "选择向量模型"
                  : "还没有向量模型，请先在模型管理新增并选择类型「向量模型」"
              }
              options={selectableEmbeddingProviders.map((provider) => ({
                value: provider.provider_key,
                label: providerOptionLabel(
                  provider,
                  `${provider.provider_key}${
                    provider.embedding_dim ? ` · ${provider.embedding_dim} 维` : ""
                  }`,
                ),
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={bindingOpen}
        title={bindingModalTitle}
        onCancel={() => setBindingOpen(false)}
        onOk={submitBinding}
        confirmLoading={bindingSaving}
        okButtonProps={{ disabled: taskProviders.length === 0 }}
        width={680}
        destroyOnHidden
      >
        <Form
          form={bindingForm}
          layout="vertical"
          onValuesChange={(changed, values) => {
            if (bindingScope === "scenario" && ("scenario_id" in changed || "call_point" in changed)) {
              fillBinding("scenario", values.call_point, values.scenario_id || "");
            }
          }}
        >
          {bindingScope === "scenario" && editingBinding && !bindingCallPointLocked ? (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="已加载该场景和调用点的现有配置，保存将更新这条记录。"
            />
          ) : null}
          <Form.Item name="call_point" label="调用点" rules={[{ required: true }]}>
            <Select
              options={bindingCallPointOptions}
              disabled={bindingCallPointLocked}
            />
          </Form.Item>

          {bindingScope === "scenario" ? (
            <Form.Item
              name="scenario_id"
              label="场景"
              rules={[{ required: true, message: "请选择场景" }]}
            >
              <Select
                placeholder="选择场景"
                showSearch
                disabled={bindingCallPointLocked}
                optionFilterProp="label"
                options={scenarioOptions}
              />
            </Form.Item>
          ) : null}

          <Form.Item
            name="provider_key"
            label="模型"
            rules={[{ required: true, message: "请选择模型或系统默认" }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder={taskProviders.length ? "选择模型" : "还没有可用的文本模型，请先到模型管理新增"}
              options={[
                ...(stageOverrideMode
                  ? [{ value: INHERIT_MODEL_VALUE, label: "系统默认（不单独覆盖）" }]
                  : []),
                ...selectableTaskProviders.map((provider) => ({
                  value: provider.provider_key,
                  label: providerOptionLabel(provider),
                })),
              ]}
              onChange={(value) => {
                if (value === INHERIT_MODEL_VALUE) {
                  bindingForm.setFieldsValue({
                    model_name: "",
                    reasoning_level: undefined,
                  });
                  return;
                }
                const provider = selectableTaskProviders.find(
                  (item) => item.provider_key === value,
                );
                bindingForm.setFieldsValue({
                  model_name: provider?.model_name || "",
                  reasoning_level: undefined,
                });
              }}
            />
          </Form.Item>
          {bindingReasoningControl !== "none" ? (
            <Form.Item
              name="reasoning_level"
              label="思考强度"
              extra={
                bindingProvider
                  ? `按调用点覆盖；留空继承模型默认（${bindingReasoningInherited}）`
                  : "跟随所选模型的默认强度"
              }
            >
              <Select
                allowClear
                placeholder={
                  bindingProvider
                    ? `默认（继承模型：${bindingReasoningInherited}）`
                    : "跟随模型"
                }
                options={bindingReasoningOptions}
              />
            </Form.Item>
          ) : null}
          <Form.Item name="model_name" hidden>
            <Input />
          </Form.Item>
          {bindingScope === "scenario" ? (
            <Form.Item
              name="is_active"
              label="启用"
              valuePropName="checked"
              extra={bindingCallPoint === "default"
                ? "停用后依次继承全局阶段、系统默认。"
                : "停用后依次继承整个场景、全局阶段、系统默认。"}
            >
              <Switch />
            </Form.Item>
          ) : null}
        </Form>
      </Modal>
    </div>
  );
}
