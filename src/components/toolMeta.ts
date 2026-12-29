import type { ToolInfo } from "../api/types";

export const CAPABILITY_LABEL: Record<string, string> = {
  mcp_tool: "MCP 工具",
  handler: "管道插件",
};

export const SLOT_LABEL: Record<string, string> = {
  gatekeeper: "① 守门员",
  reply_finalizer: "⑥ 回复收口",
};

export const OUTPUT_CHANNEL_LABEL: Record<string, string> = {
  async_task: "异步任务通道",
  sse: "SSE 通道",
  universal: "通用通道",
};

export const RESULT_MODE_LABEL: Record<string, string> = {
  reference: "需大模型整理",
  passthrough: "可直接返回",
};

export const TOOL_ORIGIN_LABEL: Record<string, string> = {
  code: "内置 MCP 工具",
  knowledge_base: "知识库",
  builtin_mcp: "MCP Hub",
  external_mcp: "外部 MCP 工具",
  agent_scenario: "智能体场景",
};

export function originLabel(value: string): string {
  return TOOL_ORIGIN_LABEL[value] || value || "-";
}

export function capabilityLabel(value: string): string {
  return CAPABILITY_LABEL[value] || value || "-";
}

export function slotLabel(value: string): string {
  return SLOT_LABEL[value] || value || "-";
}

export function outputChannelLabel(value: string): string {
  return OUTPUT_CHANNEL_LABEL[value] || value || "-";
}

export function resultModeLabel(value: string): string {
  return RESULT_MODE_LABEL[value] || value || "-";
}

const TAG_COLLATOR = new Intl.Collator("zh-Hans-CN", { sensitivity: "base", numeric: true });

export function sortTags(tags: string[]): string[] {
  return [...tags].sort(TAG_COLLATOR.compare);
}

export function matchTool(tool: ToolInfo, keyword: string): boolean {
  const lower = keyword.trim().toLowerCase();
  if (!lower) return true;
  return (
    tool.id.toLowerCase().includes(lower) ||
    tool.name.toLowerCase().includes(lower) ||
    tool.description.toLowerCase().includes(lower) ||
    (tool.remark || "").toLowerCase().includes(lower) ||
    (tool.tags || []).some((tag) => tag.toLowerCase().includes(lower))
  );
}

export interface SchemaParam {
  name: string;
  type: string;
  required: string;
  description: string;
  defaultValue: string;
}

export function schemaParams(schema: Record<string, unknown> | undefined): SchemaParam[] {
  const properties = (schema?.properties || {}) as Record<string, Record<string, unknown>>;
  const required = Array.isArray(schema?.required) ? (schema?.required as string[]) : [];
  return Object.entries(properties).map(([name, spec]) => {
    const type = Array.isArray(spec?.type) ? (spec?.type as string[]).join(" / ") : String(spec?.type || "-");
    const rawDefault = spec?.default;
    return {
      name,
      type,
      required: required.includes(name) ? "必填" : "选填",
      description: String(spec?.description || "-"),
      defaultValue: rawDefault === undefined ? "-" : JSON.stringify(rawDefault),
    };
  });
}