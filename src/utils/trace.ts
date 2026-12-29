import type { TraceObservation } from "../api/types";

export function formatDuration(ms?: number | null): string {
  if (!ms || ms < 0) return "0ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "reply":
    case "completed":
      return "回复完成";
    case "manual_required":
      return "转人工";
    case "refuse":
      return "拒答";
    case "handoff":
      return "转人工";
    case "error":
      return "失败";
    case "running":
      return "运行中";
    case "aborted":
      return "已取消";
    case "done":
      return "完成";
    case "plain":
      return "普通回复";
    case "welcome":
      return "欢迎语";
    default:
      return status || "-";
  }
}

export function statusColor(status: string): string {
  switch (status) {
    case "reply":
    case "completed":
      return "green";
    case "manual_required":
      return "orange";
    case "refuse":
      return "default";
    case "handoff":
      return "orange";
    case "error":
      return "red";
    case "running":
      return "processing";
    case "aborted":
      return "default";
    case "done":
      return "green";
    default:
      return "blue";
  }
}

const SPAN_LABELS: Record<string, string> = {
  chat_request: "本次问答",
  pipeline_start: "管道开始",
  pipeline_entry: "管道入口",
  pipeline_short_circuit: "管道短路",
  pipeline_failed: "管道失败",
  gatekeeper: "守门规则",
  gatekeeper_plugin: "守门员插件",
  planner: "计划器",
  planner_replan: "重规划计划",
  planner_phase: "下一阶段计划",
  planner_checkpoint: "阶段检查点",
  candidate_selector: "工具与技能筛选",
  candidate_selector_answer: "能力需求确认",
  candidate_requests_ignored: "全量候选下忽略能力请求",
  candidate_requests_exhausted: "能力确认轮次用尽",
  tool_selector: "工具与技能选择",
  react_executor: "步骤执行",
  react_executor_wave: "并行步骤波次",
  react_task: "任务执行",
  reviewer: "审查器",
  react_replan: "重规划",
  react_timeout: "循环超时",
  intent_router: "意图路由",
  intent_router_plugin: "意图判定插件",
  intent_router_default: "意图路由（默认）",
  tool_catalog: "工具目录",
  tool_runner: "工具执行",
  tool_runner_batch_short_circuit: "工具短路",
  tool_runner_retry: "工具重试",
  tool_runner_retry_exhausted: "工具重试耗尽",
  tool_runner_fallback: "工具回退",
  tool_runner_argument_failed: "工具抽参失败",
  tool_runner_placeholder_blocked: "参数占位符拦截",
  reply_finalizer_plugin: "回复收口",
  reply_finalizer_llm_failed: "回复生成失败",
  memory_extraction: "画像抽取",
  segment_writer_missing: "分段写入缺失",
  plain_agent: "普通回复",
  gate_manual_mark: "人工标记",
  pending_state_persisted: "待补全状态落库",
  pending_state_persist_failed: "待补全状态落库失败",
  keyword_gatekeeper: "关键词守门",
};

const CALL_POINT_LABELS: Record<string, string> = {
  gatekeeper: "守门员 LLM",
  planner: "计划器 LLM",
  planner_replan: "计划器 · 重规划 LLM",
  planner_checkpoint: "计划器 · 阶段总结 LLM",
  reviewer: "审查器 LLM",
  react_task: "任务执行 LLM",
  intent_router: "意图判定 LLM",
  argument_builder: "工具抽参 LLM",
  reply_finalizer: "回复生成 LLM",
  plain_agent: "普通对话 LLM",
  default: "默认 LLM",
};

export function observationLabel(name: string, type: string): string {
  if (name.startsWith("tool:")) return `工具 · ${name.slice(5)}`;
  if (type === "generation") {
    if (name.startsWith("plugin:")) return `插件 LLM · ${name.slice(7)}`;
    return CALL_POINT_LABELS[name] || `LLM · ${name}`;
  }
  return SPAN_LABELS[name] || name;
}

export function pretty(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function outputPreview(item: TraceObservation): string {
  const out = item.output;
  if (out === null || out === undefined) return "";
  const obj = (typeof out === "object" ? out : null) as Record<string, unknown> | null;
  const name = item.name;
  if (name === "candidate_selector" && obj) {
    const tools = Array.isArray(obj.tool_ids) ? obj.tool_ids.length : 0;
    return `${tools} 工具`;
  }
  if ((name === "planner" || name === "planner_replan" || name === "planner_phase") && obj) {
    const steps = Array.isArray(obj.steps) ? obj.steps.length : 0;
    return `${steps} 步计划`;
  }
  if (name === "reviewer" && obj) {
    const passed = obj.passed ? "通过" : "未通过";
    const suff = typeof obj.sufficiency === "string" ? obj.sufficiency : "";
    return suff ? `${passed} · ${suff}` : passed;
  }
  if (name === "react_executor" || name === "react_task") {
    const summary = messageSummary(out);
    if (summary) return summary;
  }
  if (
    name.startsWith("tool:") ||
    name === "react_executor" ||
    name === "tool_runner" ||
    name === "react_task"
  ) {
    const text = typeof out === "string" ? out : JSON.stringify(out);
    return text.length > 48 ? `${text.slice(0, 48)}…` : text;
  }
  return "";
}

function messageSummary(output: unknown): string {
  const obj =
    output && typeof output === "object" ? (output as Record<string, unknown>) : null;
  const messages = obj && Array.isArray(obj.messages) ? obj.messages : null;
  if (!messages) return "";
  const first: unknown = messages[0];
  const content =
    first && typeof first === "object"
      ? String((first as Record<string, unknown>).content || "")
      : typeof first === "string"
        ? first
        : "";
  const snippet = content.replace(/\s+/g, " ").trim();
  const head = snippet.slice(0, 36);
  return `${messages.length} 条结果${head ? ` · ${head}${snippet.length > 36 ? "…" : ""}` : ""}`;
}