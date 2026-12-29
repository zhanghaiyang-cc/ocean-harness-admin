import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Popover,
  Progress,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { FileTextOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import { formatTime, formatTokens } from "../utils/format";
import { providerOptionLabel, selectableProviders } from "../utils/modelOptions";
import type {
  Agent,
  ApiDocsBundle,
  ApiKey,
  ApiKeyList,
  ApiKeyPayload,
  ApiKeyUsageStatus,
  ApiOperation,
  KnowledgeBase,
  LlmProvider,
  Scenario,
} from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { methodColor } from "../components/apiDocMeta";

const UNIT_FACTOR = { k: 1_000, M: 1_000_000 } as const;
type TokenUnit = keyof typeof UNIT_FACTOR;

function pickUnit(tokens: number): TokenUnit {
  return tokens >= UNIT_FACTOR.M && tokens % UNIT_FACTOR.M === 0 ? "M" : "k";
}

type FormValues = ApiKeyPayload & {
  agent_daily_token_unit: TokenUnit;
  relay_daily_token_unit: TokenUnit;
};

export function ApiKeysPage() {
  const [result, setResult] = useState<ApiKeyList | null>(null);
  const keys = result?.items ?? [];
  const total = result?.total ?? 0;
  const defaultKey = keys.find((key) => key.id === result?.default_key_id);
  const [ensuring, setEnsuring] = useState(false);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [docs, setDocs] = useState<ApiDocsBundle | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [relayModels, setRelayModels] = useState<LlmProvider[]>([]);
  const [mcpGroups, setMcpGroups] = useState<import("../api/types").McpGroup[]>([]);
  const [mcpTools, setMcpTools] = useState<import("../api/types").McpPublishTool[]>([]);
  const [skills, setSkills] = useState<import("../api/types").Skill[]>([]);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [a2aCandidates, setA2aCandidates] = useState<import("../api/types").A2aCandidate[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ApiKey | null>(null);
  const [secret, setSecret] = useState<{
    key: string;
    rotated: boolean;
    isDefault: boolean;
  } | null>(null);
  const [usageMap, setUsageMap] = useState<Record<string, ApiKeyUsageStatus>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [form] = Form.useForm<FormValues>();
  const navigate = useNavigate();

  const selectedOps = Form.useWatch("allowed_operations", form) || [];
  const selectedAgents = Form.useWatch("allowed_agent_ids", form) || [];
  const selectedMcpTools: string[] = Form.useWatch("allowed_mcp_tool_ids", form) || [];
  const selectedProviderKeys: string[] = Form.useWatch("allowed_provider_keys", form) || [];
  const selectableRelayModels = useMemo(
    () =>
      selectableProviders(
        relayModels,
        (provider) => provider.model_type === "task" && provider.relay_enabled,
        selectedProviderKeys,
      ),
    [relayModels, selectedProviderKeys],
  );
  const publishedGroups = useMemo(() => {
    const candidates = new Set(mcpTools.map((tool) => tool.id));
    return mcpGroups.filter((group) => group.enabled).map((group) => ({
      ...group, tool_ids: group.tool_ids.filter((id) => candidates.has(id)),
    }));
  }, [mcpGroups, mcpTools]);
  const publishedIds = new Set(publishedGroups.flatMap((group) => group.tool_ids));
  const staleMcpTools = selectedMcpTools.filter((id) => !publishedIds.has(id));

  const load = async (nextPage = page, nextSize = pageSize, search = keyword) => {
    setLoading(true);
    try {
      const [
        keysResult,
        docsResult,
        agentsResult,
        scenariosResult,
        usageResult,
        providersResult,
        mcpGroupsResult,
        skillsResult,
        knowledgeResult,
        a2aResult,
      ] = await Promise.all([
        api.apiKeys.list({
          keyword: search,
          offset: (nextPage - 1) * nextSize,
          limit: nextSize,
        }),
        api.apiDocs.get(),
        api.agents.list(),
        api.scenarios.list(),
        api.usage.apiKeyStatus(),
        api.llm.providers.list(),
        api.mcpGroups.list(),
        api.skills.list(),
        api.knowledge.bases.list(""),
        api.a2a.candidates(),
      ]);
      setResult(keysResult);
      setDocs(docsResult);
      setAgents(agentsResult.items);
      setScenarios(scenariosResult.items);
      setRelayModels(
        providersResult.items.filter(
          (provider) => provider.model_type === "task" && provider.relay_enabled,
        ),
      );
      setMcpGroups(mcpGroupsResult.items);
      setMcpTools(mcpGroupsResult.tools);
      setSkills(skillsResult.items.filter((item) => item.is_active && item.status === "ready"));
      setKnowledgeBases(
        knowledgeResult.items.filter((item) => item.is_active && item.mcp_exposed),
      );
      setA2aCandidates(a2aResult);
      setUsageMap(
        Object.fromEntries(usageResult.items.map((item) => [item.api_key_id, item])),
      );
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opById = useMemo(() => {
    const map = new Map<string, ApiOperation>();
    for (const op of docs?.operations || []) map.set(op.operationId, op);
    return map;
  }, [docs]);

  const publicOpIds = useMemo(
    () =>
      new Set(
        (docs?.operations || [])
          .filter((op) => op.authScheme === "none")
          .map((op) => op.operationId),
      ),
    [docs],
  );

  const authOpGroups = useMemo(() => {
    const map = new Map<string, ApiOperation[]>();
    for (const op of docs?.operations || []) {
      if (op.authScheme === "none") continue;
      const tag = op.tags[0] || "其他";
      map.set(tag, [...(map.get(tag) || []), op]);
    }
    return [...map.entries()];
  }, [docs]);

  const agentName = (id: string) => agents.find((agent) => agent.id === id)?.name || id;
  const scenarioName = (id: string) =>
    scenarios.find((scenario) => scenario.id === id)?.name || id;

  const scenarioOptions = useMemo(
    () =>
      scenarios
        .filter((scenario) => selectedAgents.includes(scenario.agent_id))
        .map((scenario) => ({
          label: `${scenario.agent_name || agentName(scenario.agent_id)} · ${scenario.name}`,
          value: scenario.id,
        })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scenarios, selectedAgents, agents],
  );

  const knownOps = useMemo(
    () =>
      new Set(
        (docs?.operations || [])
          .filter((op) => op.authScheme !== "none")
          .map((op) => op.operationId),
      ),
    [docs],
  );
  const staleOps = selectedOps.filter((id) => !knownOps.has(id));

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      name: "",
      allowed_operations: [],
      allowed_agent_ids: [],
      allowed_scenario_ids: [],
      allowed_provider_keys: [],
      allowed_mcp_tool_ids: [],
      allowed_skill_ids: [],
      allowed_knowledge_base_ids: [],
      allowed_a2a_scenario_ids: [],
      agent_daily_token_limit: 0,
      relay_daily_token_limit: 0,
      agent_daily_token_unit: "k",
      relay_daily_token_unit: "k",
      can_control_reasoning: false,
      workstation_enabled: false,
    });
    setFormOpen(true);
  };

  const openEdit = (key: ApiKey) => {
    const agentTokens = key.agent_daily_token_limit || 0;
    const relayTokens = key.relay_daily_token_limit || 0;
    const agentUnit = pickUnit(agentTokens);
    const relayUnit = pickUnit(relayTokens);
    setEditing(key);
    form.setFieldsValue({
      name: key.name,
      allowed_operations: (key.allowed_operations || []).filter(
        (id) => !publicOpIds.has(id),
      ),
      allowed_agent_ids: key.allowed_agent_ids || [],
      allowed_scenario_ids: key.allowed_scenario_ids || [],
      allowed_provider_keys: key.allowed_provider_keys || [],
      allowed_mcp_tool_ids: key.allowed_mcp_tool_ids || [],
      allowed_skill_ids: key.allowed_skill_ids || [],
      allowed_knowledge_base_ids: key.allowed_knowledge_base_ids || [],
      allowed_a2a_scenario_ids: key.allowed_a2a_scenario_ids || [],
      agent_daily_token_limit: agentTokens / UNIT_FACTOR[agentUnit],
      relay_daily_token_limit: relayTokens / UNIT_FACTOR[relayUnit],
      agent_daily_token_unit: agentUnit,
      relay_daily_token_unit: relayUnit,
      can_control_reasoning: key.can_control_reasoning,
      workstation_enabled: key.workstation_enabled,
    });
    setFormOpen(true);
  };

  const setMcpGroup = (groupId: string, values: string[]) => {
    const group = publishedGroups.find((item) => item.id === groupId);
    if (!group) return;
    const current = (form.getFieldValue("allowed_mcp_tool_ids") as string[]) || [];
    const rest = current.filter((id) => !group.tool_ids.includes(id));
    form.setFieldValue("allowed_mcp_tool_ids", [...rest, ...values]);
  };

  const setGroup = (tag: string, values: string[]) => {
    const group = authOpGroups.find(([name]) => name === tag)?.[1] || [];
    const groupIds = group.map((op) => op.operationId);
    const current = (form.getFieldValue("allowed_operations") as string[]) || [];
    const rest = current.filter((id) => !groupIds.includes(id));
    form.setFieldValue("allowed_operations", [...rest, ...values]);
  };

  const clearStale = () => {
    form.setFieldValue(
      "allowed_operations",
      selectedOps.filter((id) => knownOps.has(id)),
    );
  };

  const onAgentsChange = (values: string[]) => {
    const current = (form.getFieldValue("allowed_scenario_ids") as string[]) || [];
    const valid = current.filter((id) => {
      const scenario = scenarios.find((item) => item.id === id);
      return scenario && values.includes(scenario.agent_id);
    });
    form.setFieldValue("allowed_scenario_ids", valid);
  };

  const submit = async () => {
    let values: FormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const ops = (values.allowed_operations || []).filter((id) => !publicOpIds.has(id));
    const requiresAgent = ops.some((id) => opById.get(id)?.requiresAgent);
    const requiresRole = ops.some((id) => opById.get(id)?.requiresRole);
    if (requiresAgent && !values.allowed_agent_ids?.length) {
      message.warning("所选接口需要至少授权一个 Agent");
      return;
    }
    if (requiresRole && !values.allowed_scenario_ids?.length) {
      message.warning("所选接口需要至少授权一个场景（roleId）");
      return;
    }
    const { agent_daily_token_unit, relay_daily_token_unit, ...rest } = values;
    const payload: ApiKeyPayload = {
      ...rest,
      allowed_operations: ops,
      agent_daily_token_limit: Math.round(
        (values.agent_daily_token_limit || 0) * UNIT_FACTOR[agent_daily_token_unit],
      ),
      relay_daily_token_limit: Math.round(
        (values.relay_daily_token_limit || 0) * UNIT_FACTOR[relay_daily_token_unit],
      ),
    };
    try {
      if (editing) {
        await api.apiKeys.update(editing.id, payload);
        message.success("已保存授权");
        setFormOpen(false);
        void load();
      } else {
        const created = await api.apiKeys.create(payload);
        setSecret({ key: created.key, rotated: false, isDefault: false });
        message.success("已创建 API Key");
        setFormOpen(false);
        setPage(1);
        void load(1, pageSize, keyword);
      }
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const revoke = async (key: ApiKey) => {
    try {
      await api.apiKeys.revoke(key.id);
      message.success("已吊销");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const activate = async (key: ApiKey) => {
    try {
      await api.apiKeys.activate(key.id);
      message.success("已启用");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const remove = async (key: ApiKey) => {
    try {
      await api.apiKeys.remove(key.id);
      message.success("已删除");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const ensureDefault = async () => {
    setEnsuring(true);
    try {
      const { created, key } = await api.apiKeys.ensureDefault();
      if (key) setSecret({ key, rotated: false, isDefault: true });
      message.success(created ? "已创建默认 Key" : "默认 Key 已存在");
      setKeyword("");
      setPage(1);
      await load(1, pageSize, "");
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setEnsuring(false);
    }
  };

  const rotate = async (key: ApiKey) => {
    try {
      const rotated = key.is_system_default
        ? await api.apiKeys.rotateDefault()
        : await api.apiKeys.rotate(key.id);
      setSecret({ key: rotated.key, rotated: true, isDefault: key.id === defaultKey?.id });
      message.success("已重置密钥，旧密钥立即失效");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div>
      <PageHeader
        title="API Key"
        subtitle="默认 Key 控制官网、App 和工作台的访问权限。普通 Key 用于外部业务接入。"
        extra={
          <Space>
            <Button icon={<FileTextOutlined />} onClick={() => navigate("/api-docs")}>
              API 文档
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建 API Key
            </Button>
          </Space>
        }
      />

      {result?.default_key_source === "none" || result?.default_key_source === "env" ? (
        <Alert
          showIcon
          type="info"
          style={{ marginBottom: 16 }}
          message={result.default_key_source === "env"
            ? "当前默认 Key 来自环境变量，可直接编辑。切换到系统专用 Key 会沿用当前授权和限额。"
            : "尚未配置默认 Key。创建后请编辑授权，供官网、App 和工作台使用。"}
          action={
            result.default_key_source === "env" ? (
              <Popconfirm
                title="切换官网、App 和工作台的默认 Key？"
                description="系统将创建一把新 Key 并立即启用。原 Key 保留为普通 Key。"
                okText="确认切换"
                onConfirm={ensureDefault}
              >
                <Button size="small" loading={ensuring}>切换到系统专用 Key</Button>
              </Popconfirm>
            ) : (
              <Button size="small" loading={ensuring} onClick={() => void ensureDefault()}>
                创建默认 Key
              </Button>
            )
          }
        />
      ) : null}
      {defaultKey && !defaultKey.allowed_operations.length ? (
        <Alert
          showIcon
          type="warning"
          style={{ marginBottom: 16 }}
          message="默认 Key 尚未授权接口，官网、App 和工作台无法调用需要授权的开放接口。"
          action={<Button size="small" onClick={() => openEdit(defaultKey)}>编辑授权</Button>}
        />
      ) : null}

      <div className="toolbar-row">
        <Input.Search
          allowClear
          value={keyword}
          placeholder="搜索名称 / 前缀"
          style={{ width: 320 }}
          onChange={(event) => {
            const value = event.target.value;
            setKeyword(value);
            if (!value) {
              setPage(1);
              void load(1, pageSize, "");
            }
          }}
          onSearch={(value) => {
            setPage(1);
            void load(1, pageSize, value);
          }}
        />
        <Typography.Text className="toolbar-note">
          共 {total} 个 Key
        </Typography.Text>
      </div>

      <Table<ApiKey>
        rowKey="id"
        loading={loading}
        dataSource={keys}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          showTotal: (value) => `共 ${value} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
            void load(nextPage, nextSize, keyword);
          },
        }}
        scroll={{ x: 1590 }}
        locale={{ emptyText: "还没有 API Key；点击右上角新建" }}
        columns={[
          {
            title: "名称",
            dataIndex: "name",
            width: 180,
            render: (value: string, row) => (
              <Space direction="vertical" size={2}>
                <Typography.Text strong>{value}</Typography.Text>
                {row.id === defaultKey?.id && <Tag color="gold">系统默认 Key</Tag>}
                {row.workstation_enabled && row.id !== defaultKey?.id && (
                  <Tag color="green">工作站</Tag>
                )}
                {!row.workstation_enabled && row.id === defaultKey?.id && (
                  <Tag>工作台已关闭</Tag>
                )}
                {row.can_control_reasoning ? (
                  <Tag color="purple">可调思考</Tag>
                ) : null}
              </Space>
            ),
          },
          {
            title: "Key 前缀",
            dataIndex: "key_prefix",
            width: 170,
            render: (value: string) => (
              <Typography.Text code>{value}…</Typography.Text>
            ),
          },
          {
            title: "状态",
            dataIndex: "is_active",
            width: 100,
            render: (value: boolean, row) =>
              value ? (
                <Tag color="blue">生效中</Tag>
              ) : (
                <Tooltip
                  title={
                    row.revoked_at
                      ? `吊销于 ${formatTime(row.revoked_at, "YYYY-MM-DD HH:mm")}`
                      : ""
                  }
                >
                  <Tag color="red">已吊销</Tag>
                </Tooltip>
              ),
          },
          {
            title: "可调用接口",
            dataIndex: "allowed_operations",
            width: 112,
            render: (ids: string[]) => {
              const list = (ids || []).filter((id) => !publicOpIds.has(id));
              if (!list.length) return <Tag>无</Tag>;
              const grouped = new Map<string, string[]>();
              for (const id of list) {
                const tag = opById.get(id)?.tags[0] || "已下线";
                grouped.set(tag, [...(grouped.get(tag) || []), id]);
              }
              return (
                <Popover
                  placement="left"
                  title={`可调用接口（${list.length}）`}
                  content={
                    <div style={{ maxWidth: 460, maxHeight: 320, overflowY: "auto" }}>
                      {[...grouped.entries()].map(([tag, ops]) => (
                        <div key={tag} style={{ marginBottom: 8 }}>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {tag}
                          </Typography.Text>
                          <Space size={[0, 4]} wrap style={{ marginTop: 4, display: "flex" }}>
                            {ops.map((id) => {
                              const op = opById.get(id);
                              return (
                                <Tag key={id} color={op ? methodColor(op.method) : "default"}>
                                  {op ? op.summary : `${id}（已下线）`}
                                </Tag>
                              );
                            })}
                          </Space>
                        </div>
                      ))}
                    </div>
                  }
                >
                  <Tag color="blue" style={{ cursor: "pointer" }}>
                    {list.length} 个接口
                  </Tag>
                </Popover>
              );
            },
          },
          {
            title: "Agent / 场景 / 转发模型",
            width: 280,
            render: (_, row) => (
              <Space direction="vertical" size={2}>
                <span>
                  {(row.allowed_agent_ids || []).map(agentName).join("、") || "-"}
                </span>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {(row.allowed_scenario_ids || []).map(scenarioName).join("、") ||
                    "未授权场景"}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {row.allowed_provider_keys.length
                    ? `转发模型 · ${row.allowed_provider_keys.join("、")}`
                    : "未授权转发模型"}
                </Typography.Text>
              </Space>
            ),
          },
          {
            title: "今日用量 / 限额",
            width: 260,
            render: (_, row) => {
              const usage = usageMap[row.id];
              if (!usage) return "-";
              const meter = (
                label: string,
                used: number,
                limit: number,
                ratio: number,
                exceeded: boolean,
              ) => (
                <Space direction="vertical" size={0} style={{ width: "100%" }}>
                  <span style={{ fontSize: 12 }}>
                    {label} {formatTokens(used)} / {limit ? formatTokens(limit) : "不限"}
                    {exceeded ? <Tag color="red" style={{ marginLeft: 6 }}>超限</Tag> : null}
                  </span>
                  {limit ? (
                    <Progress
                      percent={Math.min(100, Math.round(ratio * 1000) / 10)}
                      size="small"
                      status={exceeded ? "exception" : "normal"}
                    />
                  ) : null}
                </Space>
              );
              return (
                <Space direction="vertical" size={4} style={{ width: 220 }}>
                  {meter(
                    "Agent",
                    usage.agent_today_tokens,
                    usage.agent_daily_token_limit,
                    usage.agent_ratio,
                    usage.agent_exceeded,
                  )}
                  {meter(
                    "转发",
                    usage.relay_today_tokens,
                    usage.relay_daily_token_limit,
                    usage.relay_ratio,
                    usage.relay_exceeded,
                  )}
                </Space>
              );
            },
          },
          {
            title: "最近使用",
            dataIndex: "last_used_at",
            width: 170,
            render: (value: string | null) =>
              value ? formatTime(value, "YYYY-MM-DD HH:mm") : "-",
          },
          {
            title: "创建时间",
            dataIndex: "created_at",
            width: 170,
            render: (value: string) => formatTime(value, "YYYY-MM-DD HH:mm"),
          },
          {
            title: "操作",
            width: 228,
            fixed: "right",
            render: (_, row) => (
              <Space split={<Divider type="vertical" />} size={0}>
                <Button type="link" size="small" onClick={() => openEdit(row)}>
                  编辑
                </Button>
                {row.is_active ? (
                  <>
                    <Popconfirm
                      title={row.id === defaultKey?.id ? "重置官网、App 和工作台的默认 Key？" : "重置密钥？"}
                      description="生成新密钥并立即让旧密钥失效；权限、限额、用量与终端用户数据均保留。"
                      okText="重置"
                      onConfirm={() => void rotate(row)}
                    >
                      <Button type="link" size="small">
                        重置密钥
                      </Button>
                    </Popconfirm>
                    {row.id !== defaultKey?.id && (
                      <Popconfirm
                        title="吊销后该 Key 立即失效，确定？"
                        onConfirm={() => void revoke(row)}
                      >
                        <Button type="link" size="small" danger>
                          吊销
                        </Button>
                      </Popconfirm>
                    )}
                  </>
                ) : (
                  <>
                    <Button type="link" size="small" onClick={() => void activate(row)}>
                      启用
                    </Button>
                    <Popconfirm
                      title="彻底删除该 Key？"
                      description="删除后不可恢复；它的调用记录与终端用户数据会保留，但不再与该 Key 关联。"
                      okText="删除"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => void remove(row)}
                    >
                      <Button type="link" size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  </>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={formOpen}
        title={editing ? `编辑 Key · ${editing.name}` : "新建 API Key"}
        width={760}
        forceRender
        okText={editing ? "保存" : "创建"}
        onCancel={() => setFormOpen(false)}
        onOk={() => void submit()}
      >
        {editing && editing.id === defaultKey?.id && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="系统默认 Key"
            description="保存后，新请求按此处的授权执行。账号单独设置的 Agent、场景或模型权限仍优先使用。"
          />
        )}
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            allowed_operations: [],
            allowed_agent_ids: [],
            allowed_scenario_ids: [],
            allowed_provider_keys: [],
            allowed_a2a_scenario_ids: [],
            agent_daily_token_limit: 0,
            relay_daily_token_limit: 0,
            agent_daily_token_unit: "k",
            relay_daily_token_unit: "k",
            can_control_reasoning: false,
            workstation_enabled: false,
          }}
        >
          <Form.Item
            name="name"
            label="名称"
            rules={[
              { required: true, message: "请输入名称" },
              { max: 80, message: "最多 80 个字符" },
            ]}
          >
            <Input placeholder="例如：订单助手-生产" />
          </Form.Item>

          <Space size={24} wrap align="start">
            <Form.Item
              label="Agent 每日 Token 限额"
              extra="仅统计 Agent 对话调用；0 表示不限制"
            >
              <Space.Compact style={{ width: 260 }}>
                <Form.Item name="agent_daily_token_limit" noStyle>
                  <InputNumber
                    min={0}
                    style={{ width: 170 }}
                    placeholder="0 表示不限制"
                  />
                </Form.Item>
                <Form.Item name="agent_daily_token_unit" noStyle>
                  <Select
                    style={{ width: 90 }}
                    options={[
                      { value: "k", label: "K" },
                      { value: "M", label: "M" },
                    ]}
                  />
                </Form.Item>
              </Space.Compact>
            </Form.Item>
            <Form.Item
              label="转发每日 Token 限额"
              extra="仅统计 /v1 模型转发；0 表示不限制，超限后新请求返回 429"
            >
              <Space.Compact style={{ width: 260 }}>
                <Form.Item name="relay_daily_token_limit" noStyle>
                  <InputNumber
                    min={0}
                    style={{ width: 170 }}
                    placeholder="0 表示不限制"
                  />
                </Form.Item>
                <Form.Item name="relay_daily_token_unit" noStyle>
                  <Select
                    style={{ width: 90 }}
                    options={[
                      { value: "k", label: "K" },
                      { value: "M", label: "M" },
                    ]}
                  />
                </Form.Item>
              </Space.Compact>
            </Form.Item>
          </Space>

          <Form.Item name="allowed_operations" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="allowed_mcp_tool_ids" hidden>
            <Select mode="multiple" />
          </Form.Item>
          <Form.Item
            label={
              <Space>
                MCP 工具授权 · 已选 {selectedMcpTools.length} 个
                <Button type="link" size="small" disabled={!selectedMcpTools.length}
                  onClick={() => form.setFieldValue("allowed_mcp_tool_ids", [])}>
                  清空全部
                </Button>
              </Space>
            }
            extra="未选择工具时无 MCP 权限。同一工具在各发布组共享授权。"
          >
            {staleMcpTools.map((id) => (
              <Tag key={id} closable onClose={() => form.setFieldValue(
                "allowed_mcp_tool_ids", selectedMcpTools.filter((value) => value !== id),
              )}>{id}（未发布或已停用）</Tag>
            ))}
            {!publishedGroups.length && <Typography.Text type="secondary">暂无启用的发布组</Typography.Text>}
            <Collapse
              size="small"
              items={publishedGroups.map((group) => {
                const current = selectedMcpTools.filter((id) => group.tool_ids.includes(id));
                const groupTools = mcpTools.filter((tool) => group.tool_ids.includes(tool.id));
                return {
                  key: group.id,
                  label: `${group.name} · 已选 ${current.length}/${groupTools.length}`,
                  extra: (
                    <Space size={0} onClick={(event) => event.stopPropagation()}>
                      <Button type="link" size="small" onClick={() => setMcpGroup(group.id, group.tool_ids)}>全选</Button>
                      <Button type="link" size="small" onClick={() => setMcpGroup(group.id, [])}>清空</Button>
                    </Space>
                  ),
                  children: (
                    <Checkbox.Group value={current} onChange={(values) => setMcpGroup(group.id, values as string[])} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {groupTools.map((tool) => <Checkbox key={tool.id} value={tool.id}>{tool.name} <Typography.Text type="secondary">{tool.description}</Typography.Text></Checkbox>)}
                    </Checkbox.Group>
                  ),
                };
              })}
            />
          </Form.Item>

          <Form.Item
            name="allowed_skill_ids"
            label="可下载技能授权"
            extra="勾选后该 Key 可在工作站技能市场下载安装；未勾选则不可见。"
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={skills.length ? "选择可下载的技能包" : "暂无可用的技能包"}
              options={skills.map((skill) => ({
                value: skill.id,
                label: `${skill.display_name || skill.slug || skill.name}${skill.version ? ` · v${skill.version}` : ""}`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="allowed_knowledge_base_ids"
            label="知识库授权"
            extra="授权后该 Key 可在工作站知识库页启用并调用检索工具；需先在知识库中开启「暴露为 MCP 工具」。"
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={knowledgeBases.length ? "选择可启用的知识库" : "暂无已暴露的知识库"}
              options={knowledgeBases.map((kb) => ({
                value: kb.id,
                label: `${kb.name}（${kb.tool_id}）`,
              }))}
            />
          </Form.Item>

          <div style={{ marginBottom: 16 }}>
            <Typography.Text strong>可调用接口</Typography.Text>
            {docs ? (
              <Collapse
                size="small"
                style={{ marginTop: 8 }}
                items={authOpGroups.map(([tag, ops]) => {
                  const groupIds = ops.map((op) => op.operationId);
                  const current = selectedOps.filter((id) => groupIds.includes(id));
                  return {
                    key: tag,
                    label: `${tag} · 已选 ${current.length}/${ops.length}`,
                    extra: (
                      <Space
                        size={0}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Button
                          type="link"
                          size="small"
                          onClick={() => setGroup(tag, groupIds)}
                        >
                          全选
                        </Button>
                        <Button
                          type="link"
                          size="small"
                          onClick={() => setGroup(tag, [])}
                        >
                          清空
                        </Button>
                      </Space>
                    ),
                    children: (
                      <Checkbox.Group
                        value={current}
                        onChange={(values) => setGroup(tag, values as string[])}
                        style={{ display: "flex", flexDirection: "column", gap: 8 }}
                      >
                        {ops.map((op) => (
                          <Checkbox key={op.operationId} value={op.operationId}>
                            <Space size={6}>
                              <Tag
                                color={methodColor(op.method)}
                                style={{ marginInlineEnd: 0 }}
                              >
                                {op.method}
                              </Tag>
                              <span>{op.summary}</span>
                            </Space>
                          </Checkbox>
                        ))}
                      </Checkbox.Group>
                    ),
                  };
                })}
              />
            ) : (
              <Typography.Text type="secondary">文档加载中…</Typography.Text>
            )}
            {staleOps.length ? (
              <Typography.Text
                type="secondary"
                style={{ display: "block", marginTop: 8 }}
              >
                已下线接口：{staleOps.join("、")}{" "}
                <Button type="link" size="small" onClick={clearStale}>
                  清除
                </Button>
              </Typography.Text>
            ) : null}
          </div>

          <Form.Item name="allowed_agent_ids" label="可对话的 Agent">
            <Select
              mode="multiple"
              allowClear
              placeholder="选择 Agent"
              options={agents.map((agent) => ({ label: agent.name, value: agent.id }))}
              onChange={onAgentsChange}
            />
          </Form.Item>

          <Form.Item
            name="allowed_scenario_ids"
            label="可对话的场景（roleId）"
            extra="场景选项会按已选 Agent 过滤"
          >
            <Select
              mode="multiple"
              allowClear
              placeholder={selectedAgents.length ? "选择场景" : "请先选择 Agent"}
              options={scenarioOptions}
              disabled={!selectedAgents.length}
            />
          </Form.Item>

          <Form.Item
            name="allowed_provider_keys"
            label="可转发的模型"
            extra="仅列出已在「模型配置」开启转发的文本模型；不选则此 Key 无权调用 /v1 转发接口（客户端模型 ID 填 Ocean标识）"
          >
            <Select
              mode="multiple"
              allowClear
              placeholder="选择允许调用的模型"
              options={selectableRelayModels.map((provider) => ({
                label: providerOptionLabel(provider),
                value: provider.provider_key,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="allowed_a2a_scenario_ids"
            label="A2A 场景白名单"
            extra="允许该 Key 通过 /v1/a2a/{slug} 调用已开启 AtoA 暴露的场景；不选则无 A2A 调用权限"
          >
            <Select
              mode="multiple"
              allowClear
              placeholder="选择允许调用的 A2A 场景"
              options={a2aCandidates.map((item) => ({
                value: item.scenario_id,
                label: `${item.title || item.scenario_name}（${item.agent_name} / ${item.scenario_name}）`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="can_control_reasoning"
            label="允许控制思考强度"
            valuePropName="checked"
            extra="开启后，调用对话接口可传 reasoningLevel（off / low / medium / high）覆盖本轮模型思考强度；关闭时传入该字段返回 403「思考模式不可变」"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="workstation_enabled"
            label="允许工作站使用"
            valuePropName="checked"
            extra="开启后，该 Key 才能用于 Ocean Harness 工作站（本地桌面客户端）登录与拉取默认模型；关闭时工作站鉴权返回 403"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={!!secret}
        title={`${secret?.isDefault ? "默认 Key" : "API Key"} 已${secret?.rotated ? "重置" : "创建"}`}
        onCancel={() => setSecret(null)}
        footer={
          <Button type="primary" onClick={() => setSecret(null)}>
            我已保存
          </Button>
        }
      >
        <Alert
          type="warning"
          showIcon
          message="明文只显示一次"
          description={
            secret?.isDefault
              ? "请妥善保存。官网、App 和工作台通过账号登录，无需向用户分发默认 Key。"
              : secret?.rotated
                ? "旧密钥已立即失效，请把新密钥发给使用方。关闭后无法再次查看。"
                : "关闭后无法再次查看，请立即复制并妥善保存。"
          }
          style={{ marginBottom: 16 }}
        />
        <Typography.Paragraph
          copyable={{ text: secret?.key || "" }}
          style={{
            wordBreak: "break-all",
            background: "#f8fafc",
            padding: 12,
            borderRadius: 8,
            marginBottom: 0,
          }}
        >
          <Typography.Text code>{secret?.key}</Typography.Text>
        </Typography.Paragraph>
      </Modal>
    </div>
  );
}