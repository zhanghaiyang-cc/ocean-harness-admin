import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
  type TabsProps,
} from "antd";
import { EditOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type {
  Binding,
  Scenario,
  ScenarioAppBinding,
  SlotInfo,
  ToolInfo,
} from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { BuiltinStageCard } from "../components/BuiltinStageCard";
import { PromptOptimizeTextArea } from "../components/PromptOptimizeTextArea";
import {
  buildCounterpartPayload,
  ORGANIZATION_SOURCE_LABELS,
  ScenarioCounterpartFields,
} from "../components/ScenarioCounterpartFields";
import { ScenarioMcpExposeFields } from "../components/ScenarioMcpExposeFields";
import { ScenarioA2aExposeFields } from "../components/ScenarioA2aExposeFields";
import { A2aAgentsTab } from "../components/A2aAgentsTab";
import { SlotIndex } from "../components/SlotIndex";
import { resultModeLabel } from "../components/toolMeta";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const DEFAULT_TAB = "overview";

function SlotCard({
  slot,
  binding,
  toolMap,
  onBind,
  readOnly = false,
}: {
  slot: SlotInfo;
  binding?: Binding;
  toolMap: Map<string, ToolInfo>;
  onBind: (slot: string, toolId: string) => Promise<void>;
  readOnly?: boolean;
}) {
  const [selected, setSelected] = useState("");

  useEffect(() => {
    setSelected(binding?.tool_id || slot.default_plugin_id || "");
  }, [binding?.tool_id, slot.default_plugin_id]);

  const options = slot.plugin_ids.map((id) => {
    const tool = toolMap.get(id);
    return { value: id, label: `${tool?.name || id}${tool?.is_pipeline_default ? "（默认）" : ""}` };
  });
  const stateClass = binding ? (binding.is_pipeline_default ? "is-default" : "is-bound") : "";
  const title = slot.title.replace(/^[①②③④⑤⑥]\s*/, "");

  return (
    <Card
      size="small"
      className={`slot-card ${stateClass}`}
      title={
        <span className="slot-title">
          <SlotIndex slot={slot} />
          {title}
        </span>
      }
      extra={
        binding ? (
          <Tag color={binding.is_pipeline_default ? "cyan" : "blue"}>
            {binding.is_pipeline_default ? "默认实现" : "自定义"}
          </Tag>
        ) : (
          <Tag>未绑定</Tag>
        )
      }
    >
      <Typography.Paragraph className="slot-desc">{slot.description}</Typography.Paragraph>
      <Select
        style={{ width: "100%", marginBottom: 10 }}
        value={selected}
        onChange={setSelected}
        options={options}
        disabled={readOnly}
      />
      {readOnly ? null : (
        <div className="slot-actions">
          <Button
            type="primary"
            size="small"
            disabled={!selected || selected === (binding?.tool_id ?? "")}
            onClick={() => void onBind(slot.key, selected)}
          >
            {binding ? "替换" : "装载"}
          </Button>
        </div>
      )}
      {binding ? <div className="slot-code"><CopyableId value={binding.tool_id} /></div> : null}
    </Card>
  );
}

export function ScenarioDetailPage() {
  const { scenarioId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useAuth();
  const canManage = can(P.AGENT_MANAGE);
  const canSeeTools = can(P.MCP_VIEW);
  const canSeeApps = can(P.APP_VIEW);
  const canDebug = can(P.CHAT_DEBUG);
  const availableTabs = [
    "overview",
    ...(canSeeTools ? ["tools", "agents", "plugins"] : []),
    ...(canSeeApps ? ["app"] : []),
  ];
  const requestedTab = searchParams.get("tab") || DEFAULT_TAB;
  const activeTab = availableTabs.includes(requestedTab) ? requestedTab : DEFAULT_TAB;
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [catalog, setCatalog] = useState<ToolInfo[]>([]);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [scenarioApps, setScenarioApps] = useState<ScenarioAppBinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [savingScenario, setSavingScenario] = useState(false);
  const [scenarioForm] = Form.useForm();
  const [installing, setInstalling] = useState(false);

  const load = useCallback(async () => {
    if (!scenarioId) return;
    setLoading(true);
    try {
      const [scenarioData, bindingData, catalogData, scenarioAppData] = await Promise.all([
        api.scenarios.get(scenarioId),
        api.tools.listBindings(scenarioId),
        api.tools.catalog(),
        api.apps.listForScenario(scenarioId),
      ]);
      setScenario(scenarioData);
      setBindings(bindingData.items);
      setCatalog(catalogData.items);
      setSlots(catalogData.slots);
      setScenarioApps(scenarioAppData.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [scenarioId]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeTab = (key: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", key);
    setSearchParams(next, { replace: true });
  };

  const toolMap = useMemo(() => new Map(catalog.map((tool) => [tool.id, tool])), [catalog]);
  const businessBindings = bindings.filter((binding) => !binding.slot);
  const pluginBindings = bindings.filter((binding) => binding.slot);

  const bind = async (slot: string, toolId: string) => {
    try {
      await api.tools.bind(scenarioId, { tool_id: toolId, slot });
      message.success("已装载");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const clear = async (binding: Binding) => {
    try {
      await api.tools.unbind(scenarioId, binding.id);
      message.success("已解绑");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const installDefaults = async () => {
    setInstalling(true);
    try {
      const result = await api.tools.installDefaults(scenarioId);
      message.success(`已补齐 ${result.created.length} 个可装配槽位默认插件`);
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setInstalling(false);
    }
  };

  const uninstallApp = async (binding: ScenarioAppBinding) => {
    try {
      await api.apps.uninstall(scenarioId, binding.app_id);
      message.success("已卸载");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const pluginsTab = (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 18 }}
        message="准入规则"
        description="① 守门员与 ⑥ 回复收口器两个可装配槽位必须全部装配才能对话；缺少任一槽位时对话直接报错并提示补齐。创建场景时会自动绑定默认插件，可逐行替换。② 计划器、③ 工具与技能选择、④ 执行器、⑤ 审查器为管道内置阶段，仅展示、无需装配。"
      />
      <div className="toolbar-row">
        {canManage ? (
          <Button icon={<ReloadOutlined />} loading={installing} onClick={() => void installDefaults()}>
            安装默认插件
          </Button>
        ) : null}
        <Typography.Text className="toolbar-note">
          每个槽位只能绑定一个实现，绑定场景插件会自动顶掉默认插件。
        </Typography.Text>
      </div>

      <Row gutter={[14, 14]}>
        {slots.map((slot) => (
          <Col key={slot.key} xs={24} lg={8}>
            {slot.built_in ? (
              <BuiltinStageCard slot={slot} />
            ) : (
              <SlotCard
                slot={slot}
                binding={bindings.find((binding) => binding.slot === slot.key)}
                toolMap={toolMap}
                onBind={bind}
                readOnly={!canManage}
              />
            )}
          </Col>
        ))}
      </Row>
    </div>
  );

  const toolsTab = (
    <div>
      <div className="subsection-title" style={{ marginTop: 0 }}>
        <div>
          <h5>已绑定工具</h5>
          <Typography.Text className="toolbar-note">
            管道 ③ 会从已绑定工具中加载候选池，供 ② 计划与 ④ 执行。
          </Typography.Text>
        </div>
        {canManage ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate(`/tools?scenario_id=${scenarioId}`)}
          >
            绑定新工具
          </Button>
        ) : null}
      </div>
      <Table<Binding>
        rowKey="id"
        size="middle"
        pagination={false}
        dataSource={businessBindings}
        locale={{ emptyText: "还没有绑定工具" }}
        scroll={{ x: 600 }}
        columns={[
          {
            title: "工具",
            dataIndex: "title",
            render: (value: string, row) => (
              <div>
                <div>
                  {value}
                  {row.stale ? (
                    <Tag color="default" style={{ marginLeft: 8 }}>
                      失效
                    </Tag>
                  ) : null}
                </div>
                <CopyableId value={row.tool_id} />
              </div>
            ),
          },
          {
            title: "结果模式",
            dataIndex: "result_mode",
            width: 120,
            render: (value: string) => (
              <Tag color={value === "passthrough" ? "green" : "blue"}>{resultModeLabel(value)}</Tag>
            ),
          },
          {
            title: "归属",
            dataIndex: "app_id",
            width: 150,
            render: (value: string) => {
              if (!value) return <Tag>手动</Tag>;
              const app = scenarioApps.find((item) => item.app_id === value);
              return <Tag color="purple">{app?.name || "应用"}</Tag>;
            },
          },
          {
            title: "操作",
            width: 100,
            render: (_, row) =>
              canManage ? (
                row.app_id ? (
                  <Typography.Text type="secondary" className="toolbar-note">
                    由应用管理
                  </Typography.Text>
                ) : (
                  <Button type="link" size="small" danger onClick={() => void clear(row)}>
                    解绑
                  </Button>
                )
              ) : null,
          },
        ]}
      />
    </div>
  );

  const agentsTab = (
    <A2aAgentsTab
      scenarioId={scenarioId}
      bindings={bindings}
      catalog={catalog}
      canManage={canManage}
      onChanged={load}
    />
  );

  const appsTab = (
    <div>
      <div className="subsection-title" style={{ marginTop: 0 }}>
        <div>
          <h5>场景应用</h5>
          <Typography.Text className="toolbar-note">
            应用规则只注入计划器，用于引导已有工具的编排，不改变候选工具范围。
          </Typography.Text>
        </div>
        {canManage ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate(`/apps?scenario_id=${scenarioId}`)}
          >
            安装应用
          </Button>
        ) : null}
      </div>
      <Table<ScenarioAppBinding>
        rowKey="id"
        size="middle"
        pagination={false}
        dataSource={scenarioApps}
        locale={{ emptyText: "还没有安装应用" }}
        scroll={{ x: 600 }}
        columns={[
          { title: "应用", dataIndex: "name" },
          { title: "描述", dataIndex: "description", ellipsis: true },
          {
            title: "工具",
            dataIndex: "tool_count",
            width: 90,
            render: (value: number) => `${value} 个`,
          },
          {
            title: "状态",
            dataIndex: "is_enabled",
            width: 90,
            render: (value: boolean) =>
              value ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>,
          },
          {
            title: "操作",
            width: 100,
            render: (_, row) =>
              canManage ? (
                <Button
                  type="link"
                  size="small"
                  danger
                  onClick={() => void uninstallApp(row)}
                >
                  卸载
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );

  const startEdit = () => {
    if (!scenario) return;
    scenarioForm.setFieldsValue(scenario);
    scenarioForm.setFieldValue("display_enabled", scenario.display?.enabled ?? false);
    scenarioForm.setFieldValue("terminal_mode", scenario.terminal?.mode ?? "off");
    scenarioForm.setFieldValue("reply_format", scenario.reply_format?.format ?? "normal");
    scenarioForm.setFieldValue("mcp_expose", {
      enabled: scenario.mcp_expose?.enabled ?? false,
      title: scenario.mcp_expose?.title ?? "",
      description: scenario.mcp_expose?.description ?? "",
    });
    scenarioForm.setFieldValue("a2a_expose", {
      enabled: scenario.a2a_expose?.enabled ?? false,
      title: scenario.a2a_expose?.title ?? "",
      description: scenario.a2a_expose?.description ?? "",
    });
    scenarioForm.setFieldValue("counterpart", {
      type: scenario.counterpart?.type ?? "person",
      organization_source: scenario.counterpart?.organization_source ?? "init_api",
      default_enterprise_id: scenario.counterpart?.default_enterprise_id ?? "",
    });
    setEditOpen(true);
  };

  const cancelEdit = () => {
    scenarioForm.resetFields();
    setEditOpen(false);
  };

  const saveScenario = async () => {
    const values = await scenarioForm.validateFields();
    const {
      display_enabled,
      terminal_mode,
      reply_format,
      mcp_expose,
      a2a_expose,
      counterpart,
      ...rest
    } = values;
    setSavingScenario(true);
    try {
      await api.scenarios.update(scenarioId, {
        ...rest,
        display: { enabled: !!display_enabled },
        terminal: { mode: terminal_mode ?? "off" },
        reply_format: { format: reply_format ?? "normal" },
        mcp_expose: {
          enabled: !!mcp_expose?.enabled,
          title: String(mcp_expose?.title ?? "").trim(),
          description: String(mcp_expose?.description ?? "").trim(),
        },
        a2a_expose: {
          enabled: !!a2a_expose?.enabled,
          title: String(a2a_expose?.title ?? "").trim(),
          description: String(a2a_expose?.description ?? "").trim(),
        },
        counterpart: buildCounterpartPayload(counterpart),
      });
      message.success("已保存");
      setEditOpen(false);
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingScenario(false);
    }
  };

  const optimizePrompt = async () => {
    const name = String(scenarioForm.getFieldValue("name") || "").trim();
    const description = String(scenarioForm.getFieldValue("description") || "").trim();
    const systemPrompt = String(scenarioForm.getFieldValue("system_prompt") || "").trim();
    if (!name && !description && !systemPrompt) {
      message.warning("请先填写场景名称、描述或提示词");
      return null;
    }
    const result = await api.scenarios.optimizePrompt({
      agent_id: scenario?.agent_id || "",
      name,
      description,
      system_prompt: systemPrompt,
    });
    return result.system_prompt;
  };

  const overviewTab = scenario ? (
    <div>
      {editOpen ? (
        <Form form={scenarioForm} layout="vertical">
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item
                name="name"
                label="场景名称"
                rules={[{ required: true, message: "请输入场景名称" }]}
              >
                <Input placeholder="例如：默认接待 / 售前咨询" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="is_active" label="启用" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="display_enabled"
                label="展示执行过程"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="terminal_mode" label="终止判断器">
                <Select
                  options={[
                    { value: "off", label: "关闭" },
                    { value: "refuse", label: "可拒绝" },
                    { value: "handoff", label: "可转人工" },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="reply_format" label="回复格式">
                <Select
                  options={[
                    { value: "normal", label: "正常" },
                    { value: "md", label: "md" },
                    { value: "json", label: "json" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="system_prompt" label="场景提示词">
            <PromptOptimizeTextArea
              rows={8}
              placeholder="该场景的职责、边界、话术风格；技能内容会追加在其后"
              onOptimize={optimizePrompt}
            />
          </Form.Item>
          <Form.Item name="welcome_message" label="欢迎语">
            <Input.TextArea rows={2} />
          </Form.Item>
          <ScenarioCounterpartFields form={scenarioForm} open={editOpen} />
          <ScenarioMcpExposeFields
            form={scenarioForm}
            scenarioId={scenarioId}
            defaultTitle={scenario?.name}
          />
          <ScenarioA2aExposeFields
            form={scenarioForm}
            scenarioId={scenarioId}
            defaultTitle={scenario?.name}
          />
        </Form>
      ) : (
        <>
          <Descriptions bordered size="middle" column={2}>
            <Descriptions.Item label="Agent">{scenario.agent_name || scenario.agent_id}</Descriptions.Item>
            <Descriptions.Item label="状态">
              {scenario.is_active ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>}
            </Descriptions.Item>
            <Descriptions.Item label="执行过程">
              {scenario.display?.enabled ? (
                <Tag color="processing">展示</Tag>
              ) : (
                <Tag color="default">隐藏</Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="回复格式">
              <Tag color="default">{scenario.reply_format?.format ?? "normal"}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="会话对面主体">
              {scenario.counterpart?.type === "organization" ||
              scenario.counterpart?.type === "any" ? (
                <Space size={4} wrap>
                  <Tag color="blue">
                    {scenario.counterpart.type === "organization" ? "企业客户" : "两者皆可"}
                  </Tag>
                  <Tag color="default">
                    {ORGANIZATION_SOURCE_LABELS[
                      scenario.counterpart.organization_source
                    ] ?? scenario.counterpart.organization_source}
                  </Tag>
                </Space>
              ) : (
                <Tag color="default">个人用户</Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="默认企业">
              {scenario.counterpart?.default_enterprise_id || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="描述" span={2}>
              {scenario.description || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="MCP 工具" span={2}>
              {scenario.mcp_expose?.enabled ? (
                <div>
                  {scenario.mcp_expose.title ? (
                    <div>{scenario.mcp_expose.title}</div>
                  ) : null}
                  {(scenario.mcp_expose.tool_ids ?? []).map((id) => (
                    <CopyableId key={id} value={id} />
                  ))}
                </div>
              ) : (
                <Tag color="default">未暴露</Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="A2A Agent" span={2}>
              {scenario.a2a_expose?.enabled && scenario.a2a_expose.agent_slug ? (
                <div>
                  {scenario.a2a_expose.title ? (
                    <div>{scenario.a2a_expose.title}</div>
                  ) : null}
                  <CopyableId
                    value={`/v1/a2a/${scenario.a2a_expose.agent_slug}`}
                  />
                </div>
              ) : (
                <Tag color="default">未暴露</Tag>
              )}
            </Descriptions.Item>
          </Descriptions>
          <div className="subsection-title">
            <h5>场景提示词</h5>
          </div>
          <div className="code-block">{scenario.system_prompt || "（空）"}</div>
          <div className="subsection-title">
            <h5>欢迎语</h5>
          </div>
          <div className="code-block">{scenario.welcome_message || "（空）"}</div>
        </>
      )}
      <div className="overview-actions">
        {canManage ? (
          editOpen ? (
            <Space>
              <Button type="primary" loading={savingScenario} onClick={() => void saveScenario()}>
                保存
              </Button>
              <Button onClick={cancelEdit}>取消</Button>
            </Space>
          ) : (
            <Button type="primary" icon={<EditOutlined />} onClick={startEdit}>
              编辑
            </Button>
          )
        ) : null}
      </div>
    </div>
  ) : null;

  return (
    <div>
      <PageHeader
        title={scenario ? scenario.name : "场景装配"}
        subtitle={
          scenario ? (
            <span className="entity-tags">
              <Tag color="blue">{scenario.agent_name || scenario.agent_id}</Tag>
              <Tag color={scenario.is_active ? "success" : "default"}>
                {scenario.is_active ? "启用" : "停用"}
              </Tag>
            </span>
          ) : (
            "概览 / 工具 / 插件 / 技能"
          )
        }
        extra={
          <>
            <Button onClick={() => navigate(scenario ? `/agents/${scenario.agent_id}/scenarios` : "/agents")}>
              返回场景列表
            </Button>
            {scenario && canDebug ? (
              <Button
                onClick={() =>
                  navigate(`/chat?agent_id=${scenario.agent_id}&scenario_id=${scenario.id}`)
                }
              >
                去调试
              </Button>
            ) : null}
          </>
        }
      />
      <Card className="section-card" loading={loading && !scenario}>
        <Tabs
          activeKey={activeTab}
          onChange={changeTab}
          items={[
            { key: "overview", label: "概览", children: overviewTab },
            ...(canSeeTools
              ? [
                  {
                    key: "tools",
                    label: `工具（${businessBindings.length}）`,
                    children: toolsTab,
                  },
                  {
                    key: "agents",
                    label: `Agents（${
                      bindings.filter(
                        (item) => item.tool_id.startsWith("a2a_") && !item.slot,
                      ).length
                    }）`,
                    children: agentsTab,
                  },
                  {
                    key: "plugins",
                    label: `插件（${pluginBindings.length}）`,
                    children: pluginsTab,
                  },
                ]
              : []),
            ...(canSeeApps
              ? [
                  {
                    key: "app",
                    label: `应用（${scenarioApps.length}）`,
                    children: appsTab,
                  },
                ]
              : []),
          ] satisfies TabsProps["items"]}
        />
      </Card>
    </div>
  );
}
