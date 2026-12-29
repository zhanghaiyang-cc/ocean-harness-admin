import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { formatTime } from "../utils/format";
import { CopyableId } from "./CopyableId";
import { api, getErrorMessage } from "../api";
import type { Binding, McpServer, McpServerPayload, McpServerTool } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { parseMcpConfig, toMcpConfigJson } from "../utils/mcpConfig";
import type { ParsedMcpServer } from "../utils/mcpConfig";

const CONFIG_PLACEHOLDER = `{
  "mcpServers": {
    "fetch": {
      "type": "streamable_http",
      "url": "https://example.com/mcp",
      "headers": { "Authorization": "Bearer xxx" }
    }
  }
}`;

const MONO_STYLE = { fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 };

const syncTime = (value?: string | null) => (value ? formatTime(value, "MM-DD HH:mm:ss") : "—");

const AUTH_TAG: Record<string, { color: string; label: string }> = {
  pending: { color: "orange", label: "待授权" },
  authorized: { color: "green", label: "已授权" },
  expired: { color: "red", label: "已失效" },
  none: { color: "default", label: "未授权" },
};

function authCell(row: McpServer) {
  if (row.auth_type === "oauth") {
    const meta = AUTH_TAG[row.auth_status] ?? AUTH_TAG.none;
    const tip = [
      row.oauth_scope ? `scope: ${row.oauth_scope}` : "",
      row.oauth_expires_at ? `到期：${formatTime(row.oauth_expires_at, "MM-DD HH:mm:ss")}` : "",
    ]
      .filter(Boolean)
      .join("；");
    return (
      <Tooltip title={tip || "尚未完成 OAuth 授权"}>
        <Tag color={meta.color}>{meta.label}</Tag>
      </Tooltip>
    );
  }
  return row.headers_hint ? (
    <Tooltip title={row.headers_hint}>
      <Typography.Text ellipsis style={{ maxWidth: 130 }}>
        已配置
      </Typography.Text>
    </Tooltip>
  ) : (
    <Typography.Text type="secondary">无</Typography.Text>
  );
}

export function McpServersDrawer({
  open,
  scope = "external",
  scenarioId,
  canBind = false,
  onClose,
  onChanged,
}: {
  open: boolean;
  scope?: "external" | "builtin";
  scenarioId?: string;
  canBind?: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const isBuiltin = scope === "builtin";
  const bindMode = Boolean(scenarioId);
  const [servers, setServers] = useState<McpServer[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<McpServer | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [bindingBusy, setBindingBusy] = useState("");
  const [form] = Form.useForm();
  const { can } = useAuth();
  const canManage = can(P.MCP_MANAGE);

  const bindingByToolId = useMemo(
    () => new Map(bindings.filter((row) => !row.slot).map((row) => [row.tool_id, row])),
    [bindings],
  );

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const result = await api.mcpServers.list(scope);
      setServers(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const loadBindings = useCallback(async () => {
    if (!scenarioId) return;
    try {
      const result = await api.tools.listBindings(scenarioId);
      setBindings(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  }, [scenarioId]);

  useEffect(() => {
    if (open && scenarioId) void loadBindings();
  }, [open, scenarioId, loadBindings]);

  // 授权在外部页面完成，回到列表时以轮询感知状态变化。
  useEffect(() => {
    if (!open || isBuiltin) return;
    if (!servers.some((item) => item.auth_status === "pending")) return;
    const timer = window.setInterval(() => void load(true), 3000);
    return () => window.clearInterval(timer);
  }, [open, isBuiltin, servers, load]);

  const openForm = (server: McpServer | null) => {
    setEditing(server);
    form.setFieldsValue({
      // 认证头只存密文与掩码，无法回显，编辑时省略即保留现有认证。
      config: server
        ? toMcpConfigJson([
            { name: server.name, base_url: server.base_url, transport: server.transport },
          ])
        : "",
      display_name: server?.display_name ?? "",
      description: server?.description ?? "",
    });
    setFormOpen(true);
  };

  const submit = async () => {
    let values: { config?: string; display_name?: string; description?: string };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }

    let servers: ParsedMcpServer[];
    try {
      servers = parseMcpConfig(String(values.config ?? ""));
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
      return;
    }
    const displayName = String(values.display_name ?? "").trim();
    const description = String(values.description ?? "").trim();

    if (editing) {
      const item = servers[0];
      const payload: McpServerPayload = {
        name: item.name,
        display_name: displayName,
        base_url: item.base_url,
        transport: item.transport,
        description,
      };
      if (item.headers) payload.headers = item.headers;
      setSaving(true);
      try {
        const updated = await api.mcpServers.update(editing.id, payload);
        if (updated.auth_status === "pending") {
          promptAuthorization(updated);
        } else if (updated.tool_count === 0) {
          message.warning("已连接但未探测到工具，请检查 access_token 或远端工具配置", 8);
        } else {
          message.success("已更新，工具列表已重新探测");
        }
        setFormOpen(false);
        await load();
        onChanged();
      } catch (error) {
        message.error(getErrorMessage(error));
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    const failed: ParsedMcpServer[] = [];
    const reasons: string[] = [];
    const emptyServers: string[] = [];
    const pendingAuth: { name: string; url: string }[] = [];
    let created = 0;
    try {
      for (const item of servers) {
        try {
          // create 内部先做 tools/list 探活；OAuth 服务会落库为待授权。
          const server = await api.mcpServers.create({
            name: item.name,
            display_name: displayName,
            base_url: item.base_url,
            transport: item.transport,
            description: description || item.description || "",
            ...(item.headers ? { headers: item.headers } : {}),
          });
          if (server.auth_status === "pending") {
            pendingAuth.push({ name: item.name, url: server.authorize_url ?? "" });
          } else if (server.tool_count === 0) {
            emptyServers.push(item.name);
          }
          created += 1;
        } catch (error) {
          failed.push(item);
          reasons.push(`${item.name}：${getErrorMessage(error)}`);
        }
      }
    } finally {
      setSaving(false);
    }
    if (created) {
      message.success(`已接入 ${created} 个服务，请在下方勾选要放开的工具`);
      if (emptyServers.length) {
        message.warning(
          `${emptyServers.join("、")} 已连接但未探测到工具，请检查 access_token 或远端工具配置`,
          8,
        );
      }
      await load();
      onChanged();
      if (pendingAuth.length) {
        const urls = pendingAuth.map((item) => item.url).filter(Boolean);
        if (urls.length) {
          Modal.confirm({
            title: `${pendingAuth.map((item) => item.name).join("、")} 待完成授权`,
            content: "将打开外部授权页完成授权；完成后本列表会自动刷新。",
            okText: "去授权",
            cancelText: "稍后",
            onOk: () => urls.forEach((url) => window.open(url, "_blank", "noopener")),
          });
        } else {
          message.warning(
            "已保存为待授权，但未生成授权链接；请检查服务端 OH_MCP_OAUTH_CALLBACK_BASE_URL 配置",
            8,
          );
        }
      }
    }
    if (failed.length) {
      // 只保留失败项，修好后可直接重试，不会重复接入已成功的服务。
      form.setFieldsValue({ config: toMcpConfigJson(failed) });
      message.error(`${failed.length} 个服务接入失败：${reasons.join("；")}`, 8);
      return;
    }
    setFormOpen(false);
  };

  const promptAuthorization = (server: McpServer) => {
    if (!server.authorize_url) {
      message.warning(
        "服务已保存为待授权，但未生成授权链接；请检查服务端 OH_MCP_OAUTH_CALLBACK_BASE_URL 配置",
        8,
      );
      return;
    }
    const url = server.authorize_url;
    Modal.confirm({
      title: "保存成功，需要完成授权",
      content: "将打开外部授权页；授权完成后本列表会自动刷新。",
      okText: "去授权",
      cancelText: "稍后",
      onOk: () => window.open(url, "_blank", "noopener"),
    });
  };

  const runAuthorize = async (server: McpServer) => {
    setBusyId(server.id);
    try {
      const { authorize_url } = await api.mcpServers.authorize(server.id);
      if (!authorize_url) {
        message.error("未生成授权链接，请检查服务端 OH_MCP_OAUTH_CALLBACK_BASE_URL 配置");
        return;
      }
      window.open(authorize_url, "_blank", "noopener");
      message.info("已打开授权页，完成授权后本列表会自动刷新");
      await load(true);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusyId("");
    }
  };

  const runSync = async (server: McpServer) => {
    setBusyId(server.id);
    try {
      const updated = await api.mcpServers.sync(server.id);
      setServers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (updated.tool_count === 0) {
        message.warning("同步完成但远端返回 0 个工具，请检查 access_token 或远端工具配置", 8);
      } else {
        message.success(`同步完成，远端 ${updated.tool_count} 个工具`);
      }
      onChanged();
    } catch (error) {
      message.error(getErrorMessage(error));
      void load();
    } finally {
      setBusyId("");
    }
  };

  const toggleServer = async (server: McpServer, is_active: boolean) => {
    try {
      const updated = await api.mcpServers.update(server.id, { is_active });
      setServers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      onChanged();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const removeServer = async (server: McpServer) => {
    try {
      await api.mcpServers.remove(server.id);
      message.success("已删除");
      await load();
      onChanged();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const updateToolFlags = async (
    server: McpServer,
    tool: McpServerTool,
    flags: { enabled?: boolean; parallel_safe?: boolean },
  ) => {
    try {
      const updated = await api.mcpServers.setToolFlags(server.id, tool.id, flags);
      setServers((prev) =>
        prev.map((item) =>
          item.id === server.id
            ? {
                ...item,
                tools: item.tools.map((row) => (row.id === updated.id ? updated : row)),
                enabled_count: item.tools.filter(
                  (row) => (row.id === updated.id ? updated : row).enabled,
                ).length,
              }
            : item,
        ),
      );
      onChanged();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const toggleTool = (server: McpServer, tool: McpServerTool, enabled: boolean) =>
    updateToolFlags(server, tool, { enabled });

  const toggleParallel = (server: McpServer, tool: McpServerTool, parallel_safe: boolean) =>
    updateToolFlags(server, tool, { parallel_safe });

  const bindTool = async (toolId: string) => {
    if (!scenarioId) return;
    setBindingBusy(toolId);
    try {
      const row = await api.tools.bind(scenarioId, { tool_id: toolId });
      setBindings((prev) => [...prev, row]);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBindingBusy("");
    }
  };

  const unbindTool = async (toolId: string, bindingId: number) => {
    if (!scenarioId) return;
    setBindingBusy(toolId);
    try {
      await api.tools.unbind(scenarioId, bindingId);
      setBindings((prev) => prev.filter((row) => row.id !== bindingId));
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBindingBusy("");
    }
  };

  // 可绑定工具 = 未下线且已启用（禁用工具不在动态注册表，绑定会 404）；解绑不看启用状态。
  const bindableTools = (server: McpServer) =>
    server.tools.filter((row) => !row.stale && row.enabled);

  // 一类服务的统一绑定/解绑：把该服务下所有可绑定工具一次性挂到/摘出场景。
  const bindServer = async (server: McpServer, bind: boolean) => {
    if (!scenarioId) return;
    const pool = bindableTools(server);
    const targets = bind
      ? pool.filter((row) => !bindingByToolId.has(row.tool_id))
      : server.tools.filter((row) => bindingByToolId.has(row.tool_id));
    if (!targets.length) return;
    setBindingBusy(server.id);
    try {
      for (const row of targets) {
        if (bind) {
          const created = await api.tools.bind(scenarioId, { tool_id: row.tool_id });
          setBindings((prev) => [...prev, created]);
        } else {
          const binding = bindingByToolId.get(row.tool_id);
          if (!binding) continue;
          await api.tools.unbind(scenarioId, binding.id);
          setBindings((prev) => prev.filter((item) => item.id !== binding.id));
        }
      }
    } catch (error) {
      message.error(getErrorMessage(error));
      await loadBindings();
    } finally {
      setBindingBusy("");
    }
  };

  const serverBindState = (server: McpServer): "all" | "none" | "mixed" => {
    const pool = bindableTools(server);
    const boundInPool = pool.filter((row) => bindingByToolId.has(row.tool_id)).length;
    const boundAny = server.tools.some((row) => bindingByToolId.has(row.tool_id));
    if (!boundAny) return "none";
    if (pool.length && boundInPool === pool.length) return "all";
    return "mixed";
  };

  return (
    <Drawer
      open={open}
      width={1000}
      title={isBuiltin ? "MCP Hub" : "外部 MCP 工具"}
      onClose={onClose}
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
          {canManage && !isBuiltin ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm(null)}>
              添加服务
            </Button>
          ) : null}
        </Space>
      }
    >
      <Table<McpServer>
        rowKey="id"
        size="middle"
        loading={loading}
        dataSource={servers}
        tableLayout="fixed"
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{
          emptyText: isBuiltin
            ? "未找到 MCP Hub 服务：请确认 OH Hub 已登记，且端点与 OH_HUB_MCP_URL 一致"
            : "还没有接入外部 MCP 工具",
        }}
        expandable={{
          expandedRowRender: (server) => (
            <Table<McpServerTool>
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={server.tools}
              locale={{
                emptyText:
                  server.auth_status === "pending"
                    ? "待授权：完成授权后自动探测工具"
                    : "尚未探测到工具，点「同步」重试",
              }}
              columns={
                bindMode
                  ? [
                      {
                        title: "工具",
                        width: 260,
                        render: (_, row) => (
                          <div>
                            <div>{row.title || row.remote_name}</div>
                            <div className="cell-sub">
                              <CopyableId value={row.tool_id} head={12} tail={8} />
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: "说明",
                        dataIndex: "description",
                        ellipsis: true,
                        render: (value: string) => (
                          <Typography.Text type="secondary">{value || "—"}</Typography.Text>
                        ),
                      },
                      {
                        title: "操作",
                        width: 100,
                        render: (_, row) => {
                          if (row.stale || !row.enabled) {
                            return (
                              <Tooltip title={row.stale ? "远端已下线" : "工具未启用，启用后可绑定"}>
                                <Typography.Text type="secondary">不可绑定</Typography.Text>
                              </Tooltip>
                            );
                          }
                          const binding = bindingByToolId.get(row.tool_id);
                          return (
                            <Button
                              type="link"
                              size="small"
                              danger={Boolean(binding)}
                              loading={bindingBusy === row.tool_id}
                              disabled={!canBind}
                              onClick={() =>
                                binding
                                  ? void unbindTool(row.tool_id, binding.id)
                                  : void bindTool(row.tool_id)
                              }
                            >
                              {binding ? "解绑" : "绑定"}
                            </Button>
                          );
                        },
                      },
                    ]
                  : [
                      {
                        title: "工具",
                        width: 260,
                        render: (_, row) => (
                          <div>
                            <div>{row.title || row.remote_name}</div>
                            <div className="cell-sub">
                              <CopyableId value={row.tool_id} head={12} tail={8} />
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: "说明",
                        dataIndex: "description",
                        ellipsis: true,
                        render: (value: string) => (
                          <Typography.Text type="secondary">{value || "—"}</Typography.Text>
                        ),
                      },
                      {
                        title: "并行",
                        width: 90,
                        render: (_, row) =>
                          row.stale ? (
                            <Typography.Text type="secondary">—</Typography.Text>
                          ) : canManage ? (
                            <Switch
                              size="small"
                              checked={row.parallel_safe}
                              disabled={!row.enabled}
                              onChange={(checked) => void toggleParallel(server, row, checked)}
                            />
                          ) : (
                            <Tag color={row.parallel_safe ? "blue" : "default"}>
                              {row.parallel_safe ? "可并行" : "串行"}
                            </Tag>
                          ),
                      },
                      {
                        title: "状态",
                        width: 110,
                        render: (_, row) =>
                          row.stale ? (
                            <Tag>远端已下线</Tag>
                          ) : canManage ? (
                            <Switch
                              size="small"
                              checked={row.enabled}
                              onChange={(checked) => void toggleTool(server, row, checked)}
                            />
                          ) : (
                            <Tag color={row.enabled ? "green" : "default"}>
                              {row.enabled ? "已启用" : "已停用"}
                            </Tag>
                          ),
                      },
                    ]
              }
            />
          ),
        }}
        columns={[
          {
            title: "服务",
            width: 250,
            render: (_, row) => {
              const url = row.base_url_masked || row.base_url;
              return (
                <div>
                  <Space size={6}>
                    <Typography.Text strong>{row.display_name || row.name}</Typography.Text>
                    <Tag color={row.transport === "sse" ? "purple" : "blue"}>
                      {row.transport === "sse" ? "SSE" : "HTTP"}
                    </Tag>
                  </Space>
                  <div
                    className="cell-sub mono"
                    title={row.display_name ? `${row.name} · ${url}` : url}
                    style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                  >
                    {row.display_name ? `${row.name} · ${url}` : url}
                  </div>
                </div>
              );
            },
          },
          {
            title: "工具",
            width: 80,
            render: (_, row) =>
              bindMode
                ? `${bindableTools(row).filter((tool) => bindingByToolId.has(tool.tool_id)).length} / ${bindableTools(row).length}`
                : `${row.enabled_count} / ${row.tool_count}`,
          },
          {
            title: "认证",
            width: 100,
            render: (_, row) => authCell(row),
          },
          {
            title: "最近同步",
            width: 120,
            render: (_, row) => syncTime(row.last_sync_at),
          },
          {
            title: "状态",
            width: 130,
            render: (_, row) => (
              <Space size={6} wrap={false}>
                {canManage ? (
                  <Switch
                    size="small"
                    checked={row.is_active}
                    onChange={(checked) => void toggleServer(row, checked)}
                  />
                ) : (
                  <Tag color={row.is_active ? "green" : "default"}>
                    {row.is_active ? "已启用" : "已停用"}
                  </Tag>
                )}
                {row.last_error ? (
                  <Tooltip title={row.last_error}>
                    <Tag color="red">异常</Tag>
                  </Tooltip>
                ) : null}
              </Space>
            ),
          },
          {
            title: "操作",
            width: bindMode ? 110 : 260,
            render: (_, row) => {
              if (bindMode) {
                const state = serverBindState(row);
                if (state === "none") {
                  return (
                    <Button
                      type="link"
                      size="small"
                      loading={bindingBusy === row.id}
                      disabled={!canBind}
                      onClick={() => void bindServer(row, true)}
                    >
                      绑定
                    </Button>
                  );
                }
                return (
                  <Button
                    type="link"
                    size="small"
                    danger
                    loading={bindingBusy === row.id}
                    disabled={!canBind}
                    onClick={() => void bindServer(row, false)}
                  >
                    解绑
                  </Button>
                );
              }
              return canManage ? (
                <Space split={<Divider type="vertical" />} size={0}>
                  {row.auth_type === "oauth" && row.auth_status !== "authorized" ? (
                    <Button
                      type="link"
                      size="small"
                      loading={busyId === row.id}
                      onClick={() => void runAuthorize(row)}
                    >
                      {row.auth_status === "pending" ? "继续授权" : "发起授权"}
                    </Button>
                  ) : null}
                  <Button
                    type="link"
                    size="small"
                    loading={busyId === row.id}
                    disabled={row.auth_type === "oauth" && row.auth_status !== "authorized"}
                    onClick={() => void runSync(row)}
                  >
                    同步
                  </Button>
                  <Button type="link" size="small" onClick={() => openForm(row)}>
                    编辑
                  </Button>
                  {isBuiltin ? null : (
                    <Popconfirm
                      title="删除后该服务的工具将从候选池移除"
                      onConfirm={() => void removeServer(row)}
                    >
                      <Button type="link" size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              ) : null;
            },
          },
        ]}
      />

      <Modal
        open={formOpen}
        title={
          editing
            ? `编辑${isBuiltin ? " MCP Hub" : "外部 MCP"} 服务`
            : "添加外部 MCP 服务"
        }
        confirmLoading={saving}
        onCancel={() => setFormOpen(false)}
        onOk={() => void submit()}
        width={640}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" scrollToFirstError>
          <Form.Item
            name="config"
            label="MCP 配置（JSON）"
            extra={
              editing
                ? `点确定后解析；名称、端点或传输方式变化会重新探活。认证请求头不会回显，配置里不写 headers 则保留现有认证${
                    isBuiltin ? "。端点需与 OH_HUB_MCP_URL 一致，否则会移回外部列表" : ""
                  }`
                : "点确定后解析并探活：支持 Streamable HTTP（streamable_http / http）与老式 SSE（sse），可粘贴整份 mcpServers、服务名到配置的映射，或单个服务对象；远端若使用 OAuth（如企查查），无需填写 headers，保存后点「发起授权」"
            }
            rules={[
              { required: true, message: "粘贴 MCP 配置 JSON" },
              {
                validator: async (_, value: string) => {
                  const servers = parseMcpConfig(String(value ?? ""));
                  if (editing && servers.length !== 1) {
                    throw new Error("编辑时只能包含一个服务配置");
                  }
                },
              },
            ]}
          >
            <Input.TextArea rows={12} placeholder={CONFIG_PLACEHOLDER} style={MONO_STYLE} />
          </Form.Item>
          {editing?.headers_hint ? (
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12, display: "block", marginTop: -8, marginBottom: 16 }}
            >
              当前认证：{editing.headers_hint}（不回显，留空则保持不变）
            </Typography.Text>
          ) : null}
          <Form.Item name="display_name" label="备注名">
            <Input placeholder="后台展示用，留空则显示服务名称（可选）" maxLength={80} />
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input placeholder="这个服务用来做什么（可选）" />
          </Form.Item>
        </Form>
      </Modal>
    </Drawer>
  );
}
