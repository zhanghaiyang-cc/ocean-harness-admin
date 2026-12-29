export type McpTransport = "streamable_http" | "sse";

export interface ParsedMcpServer {
  name: string;
  base_url: string;
  transport: McpTransport;
  description?: string;
  headers?: Record<string, string>;
}

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;

const clean = (value: string) => value.replace(ZERO_WIDTH, "").trim();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const SUPPORTED_TYPES = new Set(["streamablehttp", "http", "sse"]);

function readServer(name: string, raw: unknown): ParsedMcpServer {
  if (!isRecord(raw)) {
    throw new Error(`「${name || "配置"}」需要是 JSON 对象`);
  }
  const type = clean(String(raw.type ?? raw.transport ?? ""))
    .toLowerCase()
    .replace(/[-_]/g, "");
  if (type && !SUPPORTED_TYPES.has(type)) {
    throw new Error(`「${name || "服务"}」的传输类型 ${type} 暂不支持，目前只支持 Streamable HTTP / SSE`);
  }
  const transport: McpTransport = type === "sse" ? "sse" : "streamable_http";
  const urlRaw = raw.url ?? raw.base_url ?? raw.endpoint;
  if (typeof urlRaw !== "string" || !clean(urlRaw)) {
    if (typeof raw.command === "string") {
      throw new Error(`「${name || "服务"}」是 stdio 类型（command），当前只支持 Streamable HTTP`);
    }
    throw new Error(`「${name || "服务"}」缺少 url`);
  }
  if (!/^https?:\/\/\S+$/i.test(clean(urlRaw))) {
    throw new Error(`「${name || "服务"}」的 url 需要是完整的 http/https 地址`);
  }
  if (raw.headers !== undefined && !isRecord(raw.headers)) {
    throw new Error(`「${name || "服务"}」的 headers 需要是 JSON 对象`);
  }
  const headers = Object.fromEntries(
    Object.entries((raw.headers as Record<string, unknown> | undefined) ?? {})
      .map(([key, value]) => [clean(key), clean(String(value))] as const)
      .filter(([key]) => key),
  );
  return {
    name: clean(name),
    base_url: clean(urlRaw),
    transport,
    description: typeof raw.description === "string" ? clean(raw.description) : undefined,
    headers: Object.keys(headers).length ? headers : undefined,
  };
}

/**
 * 解析粘贴的 MCP 配置，兼容三种写法：
 * - {"mcpServers": {"fetch": {...}}}
 * - {"fetch": {...}}（直接的服务名映射）
 * - {"type": "streamable_http", "url": "..."}（单个服务对象）
 * 也接受缺少外层花括号的片段："fetch": {...}
 */
export function parseMcpConfig(text: string): ParsedMcpServer[] {
  const trimmed = clean(text);
  if (!trimmed) return [];

  let data: unknown;
  let parsed = false;
  for (const candidate of [trimmed, `{${trimmed}}`]) {
    try {
      data = JSON.parse(candidate);
      parsed = true;
      break;
    } catch {
      // 继续尝试下一种写法
    }
  }
  if (!parsed) throw new Error("JSON 解析失败，请检查括号、引号和逗号");
  if (!isRecord(data)) throw new Error("JSON 顶层需要是对象");

  let entries: Array<[string, unknown]>;
  if (isRecord(data.mcpServers)) {
    entries = Object.entries(data.mcpServers);
  } else if ("url" in data || "base_url" in data || "endpoint" in data || "command" in data) {
    entries = [["", data]];
  } else {
    entries = Object.entries(data);
  }
  if (!entries.length) throw new Error("没有找到 MCP 服务配置");
  const servers = entries.map(([name, raw]) => readServer(clean(name), raw));
  if (servers.length === 1 && !servers[0].name) {
    // 单个服务对象没写名字时按域名兜底，免得多一个必填项。
    servers[0].name = nameFromUrl(servers[0].base_url) || "";
  }
  if (servers.some((item) => !item.name)) {
    throw new Error(
      "配置里有服务缺少名称，请使用 {\"名称\": {...}} 或 {\"mcpServers\": {\"名称\": {...}}} 格式",
    );
  }
  return servers;
}

function nameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.slice(0, 80);
  } catch {
    return "";
  }
}

/** 把解析结果还原成 mcpServers JSON，用于失败后只重试未接入的服务。 */
export function toMcpConfigJson(servers: ParsedMcpServer[]): string {
  return JSON.stringify(
    {
      mcpServers: Object.fromEntries(
        servers.map((item) => [
          item.name,
          {
            type: item.transport,
            url: item.base_url,
            ...(item.headers ? { headers: item.headers } : {}),
            ...(item.description ? { description: item.description } : {}),
          },
        ]),
      ),
    },
    null,
    2,
  );
}