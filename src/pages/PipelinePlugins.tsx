import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  Upload,
  message,
} from "antd";
import {
  DeleteOutlined,
  DownloadOutlined,
  FileTextOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type {
  Agent,
  LlmBinding,
  LlmProvider,
  LlmRouting,
  SlotInfo,
  TenantPluginInfo,
  TenantPluginLog,
  ToolInfo,
} from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { ToolDetailDrawer } from "../components/ToolDetailDrawer";
import { matchTool, outputChannelLabel, slotLabel } from "../components/toolMeta";
import { providerOptionLabel, selectableProviders } from "../utils/modelOptions";

const STAGE_LABEL: Record<string, string> = {
  gatekeeper: "① 守门员",
  reply_finalizer: "⑥ 回复收口",
  default: "系统默认",
};

const INHERIT_MODEL_VALUE = "__inherit__";

const SOURCE_LABEL: Record<string, string> = {
  插件: "插件单独配置",
  阶段: "继承阶段配置",
  默认: "继承系统默认",
};

function sourceColor(source: string): string {
  if (source === "插件") return "purple";
  if (source === "阶段") return "blue";
  return "gold";
}

const TENANT_VERDICT_COLOR: Record<string, string> = {
  pass: "green",
  warn: "orange",
  reject: "red",
  fault_open: "volcano",
  fault_close: "volcano",
  breaker_open: "magenta",
};

export function PipelinePluginsPage() {
  const [items, setItems] = useState<ToolInfo[]>([]);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const taskProviders = providers.filter(
    (provider) => provider.model_type === "task" && provider.is_active,
  );
  const [routing, setRouting] = useState<LlmRouting | null>(null);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [slotFilter, setSlotFilter] = useState("");
  const [selected, setSelected] = useState<ToolInfo | null>(null);

  const { can } = useAuth();
  const canManage = can(P.PLUGIN_MANAGE);
  const [modelPlugin, setModelPlugin] = useState<ToolInfo | null>(null);
  const [modelBinding, setModelBinding] = useState<LlmBinding | null>(null);
  const [pluginSaving, setPluginSaving] = useState(false);
  const [pluginForm] = Form.useForm();
  const pluginProviderKey = Form.useWatch("provider_key", pluginForm);
  const selectableTaskProviders = selectableProviders(
    providers,
    (provider) => provider.model_type === "task",
    pluginProviderKey === INHERIT_MODEL_VALUE ? "" : pluginProviderKey,
  );

  const load = async () => {
    setLoading(true);
    try {
      const [catalogResult, providerResult, routingResult] = await Promise.all([
        api.tools.catalog(),
        api.llm.providers.list(),
        api.llm.routing(),
      ]);
      setItems(catalogResult.items.filter((tool) => tool.capability_type === "handler"));
      setSlots(catalogResult.slots);
      setProviders(providerResult.items);
      setRouting(routingResult);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const canManageTenant = can(P.MCP_MANAGE);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [tpAgentId, setTpAgentId] = useState("");
  const [tpItems, setTpItems] = useState<TenantPluginInfo[]>([]);
  const [tpLoading, setTpLoading] = useState(false);
  const [tpUploading, setTpUploading] = useState(false);
  const [tpLogsPlugin, setTpLogsPlugin] = useState<TenantPluginInfo | null>(null);
  const [tpLogs, setTpLogs] = useState<TenantPluginLog[]>([]);
  const [tpLogsLoading, setTpLogsLoading] = useState(false);

  useEffect(() => {
    api.agents
      .list()
      .then((result) => setAgents(result.items))
      .catch(() => {});
  }, []);

  const loadTenantPlugins = async (agentId: string) => {
    if (!agentId) {
      setTpItems([]);
      return;
    }
    setTpLoading(true);
    try {
      const result = await api.tenantPlugins.list(agentId);
      setTpItems(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setTpLoading(false);
    }
  };

  const refreshTenant = async () => {
    await Promise.all([load(), loadTenantPlugins(tpAgentId)]);
  };

  const handleTpUpload = async (file: File) => {
    if (!tpAgentId) {
      message.warning("请先选择 Agent");
      return;
    }
    setTpUploading(true);
    try {
      const result = await api.tenantPlugins.upload(tpAgentId, file);
      message.success(`已安装 ${result.plugin_id}@${result.version}`);
      if (result.warnings.length) message.warning(result.warnings.join("；"));
      await refreshTenant();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setTpUploading(false);
    }
  };

  const handleTpToggle = async (row: TenantPluginInfo, enabled: boolean) => {
    try {
      await api.tenantPlugins.toggle(tpAgentId, row.plugin_id, enabled);
      await refreshTenant();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const handleTpActivate = async (row: TenantPluginInfo, version: string) => {
    try {
      await api.tenantPlugins.activate(tpAgentId, row.plugin_id, version);
      message.success(`已切换到 ${version}`);
      await refreshTenant();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const handleTpRemove = (row: TenantPluginInfo) => {
    Modal.confirm({
      title: `卸载插件包 ${row.name}？`,
      content: "卸载后包目录将被删除；存在场景绑定时需先改绑。",
      okText: "卸载",
      okButtonProps: { danger: true },
      cancelText: "取消",
      onOk: async () => {
        try {
          await api.tenantPlugins.remove(tpAgentId, row.plugin_id);
          message.success("已卸载");
          await refreshTenant();
        } catch (error) {
          Modal.error({ title: "无法卸载", content: getErrorMessage(error) });
        }
      },
    });
  };

  const handleTpExport = async (row: TenantPluginInfo) => {
    try {
      const blob = await api.tenantPlugins.exportBlob(tpAgentId, row.plugin_id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${row.plugin_id}-${row.active_version || "active"}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openTpLogs = async (row: TenantPluginInfo) => {
    setTpLogsPlugin(row);
    setTpLogsLoading(true);
    try {
      const result = await api.tenantPlugins.logs(tpAgentId, row.plugin_id);
      setTpLogs(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setTpLogsLoading(false);
    }
  };

  const filtered = useMemo(
    () =>
      items.filter((tool) => {
        if (slotFilter && tool.plugin_type !== slotFilter) return false;
        return matchTool(tool, keyword);
      }),
    [items, keyword, slotFilter],
  );

  const pluginStage = (row: ToolInfo): string => row.plugin_type || "default";

  const rawPluginBinding = (row: ToolInfo): LlmBinding | null =>
    routing?.bindings.find(
      (binding) => binding.call_point === `plugin:${row.id}` && !binding.scenario_id,
    ) || null;

  const effectiveForPlugin = (
    row: ToolInfo,
  ): { provider: string; model: string; source: string } | null => {
    const active = routing?.bindings.find(
      (binding) =>
        binding.call_point === `plugin:${row.id}` && !binding.scenario_id && binding.is_active,
    );
    if (active) {
      return {
        provider: active.provider_key,
        model: active.model_name,
        source: "插件",
      };
    }
    const stage = routing?.stages.find((item) => item.call_point === pluginStage(row));
    if (stage?.effective) {
      return {
        provider: stage.effective.provider_key,
        model: stage.effective.model_name,
        source: stage.effective.source === "stage" ? "阶段" : "默认",
      };
    }
    if (routing?.default_effective) {
      return {
        provider: routing.default_effective.provider_key,
        model: routing.default_effective.model_name,
        source: "默认",
      };
    }
    return null;
  };

  const openPluginModel = (row: ToolInfo) => {
    const binding = rawPluginBinding(row);
    setModelPlugin(row);
    setModelBinding(binding);
    pluginForm.resetFields();
    pluginForm.setFieldsValue({
      provider_key: binding?.is_active ? binding.provider_key : INHERIT_MODEL_VALUE,
      model_name: binding?.is_active ? binding.model_name : "",
    });
  };

  const closePluginModel = () => {
    setModelPlugin(null);
    setModelBinding(null);
  };

  const submitPluginModel = async () => {
    if (!modelPlugin) return;
    const values = await pluginForm.validateFields();
    setPluginSaving(true);
    try {
      if (values.provider_key === INHERIT_MODEL_VALUE) {
        if (modelBinding) {
          await api.llm.bindings.remove(modelBinding.id);
        }
        message.success(modelBinding ? "已恢复继承阶段配置" : "未单独配置，继续继承阶段");
        closePluginModel();
        await load();
        return;
      }
      const payload = {
        call_point: `plugin:${modelPlugin.id}`,
        scenario_id: "",
        provider_key: values.provider_key,
        model_name: values.model_name,
        is_active: true,
      };
      if (modelBinding) {
        await api.llm.bindings.update(modelBinding.id, payload);
      } else {
        await api.llm.bindings.create(payload);
      }
      message.success("插件模型已保存");
      closePluginModel();
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setPluginSaving(false);
    }
  };

  const pluginEffective = modelPlugin ? effectiveForPlugin(modelPlugin) : null;
  const stageLabel = modelPlugin
    ? slots.find((slot) => slot.key === modelPlugin.plugin_type)?.title ||
      STAGE_LABEL[pluginStage(modelPlugin)]
    : "";

  return (
    <div>
      <PageHeader
        title="管道插件"
        subtitle={`共 ${items.length} 个插件实现；①⑥ 可装配，②③④⑤ 为管道内置阶段`}
      />

      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索名称 / 标识 / 用途"
          style={{ width: 300 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <Select
          allowClear
          placeholder="所属槽位"
          style={{ width: 200 }}
          value={slotFilter || undefined}
          onChange={(value) => setSlotFilter(value || "")}
          options={slots
            .filter((slot) => !slot.built_in)
            .map((slot) => ({ value: slot.key, label: slot.title }))}
        />
        <Typography.Text className="toolbar-note">当前 {filtered.length} 项</Typography.Text>
      </div>

      <Table<ToolInfo>
        rowKey="id"
        loading={loading}
        dataSource={filtered}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        scroll={{ x: 1190 }}
        tableLayout="fixed"
        onRow={(row) => ({ onClick: () => setSelected(row), style: { cursor: "pointer" } })}
        columns={[
          {
            title: "名称",
            dataIndex: "name",
            width: 240,
            render: (value: string, row) => (
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span
                  className="stat-icon"
                  style={{
                    flex: "0 0 auto",
                    width: 32,
                    height: 32,
                    fontSize: 14,
                    color: "#7c3aed",
                    background: "#f1e9ff",
                  }}
                >
                  <ThunderboltOutlined />
                </span>
                <div style={{ minWidth: 0 }}>
                  <Typography.Text ellipsis={{ tooltip: value }} style={{ display: "block" }}>
                    {value}
                  </Typography.Text>
                  <div className="cell-sub">{slotLabel(row.plugin_type)}</div>
                </div>
              </div>
            ),
          },
          {
            title: "标识",
            dataIndex: "id",
            width: 265,
            render: (value: string) => (
              <Typography.Text className="mono" ellipsis={{ tooltip: value }} style={{ display: "block" }}>
                {value}
              </Typography.Text>
            ),
          },
          {
            title: "说明",
            dataIndex: "description",
            width: 240,
            render: (value: string) => (
              <Typography.Paragraph
                type="secondary"
                ellipsis={{ rows: 2, tooltip: value }}
                style={{ marginBottom: 0 }}
              >
                {value}
              </Typography.Paragraph>
            ),
          },
          {
            title: "模型",
            width: 175,
            render: (_, row) => {
              const effective = effectiveForPlugin(row);
              if (!effective) return <Tag color="error">未配置模型</Tag>;
              return (
                <div style={{ minWidth: 0 }}>
                  <Tag color={sourceColor(effective.source)}>{SOURCE_LABEL[effective.source]}</Tag>
                  <Typography.Text className="mono" ellipsis={{ tooltip: effective.provider }}>
                    {effective.provider}
                  </Typography.Text>
                </div>
              );
            },
          },
          {
            title: "标记",
            width: 165,
            render: (_, row) => (
              <Space size={4} wrap>
                {row.is_pipeline_default ? <Tag color="cyan">槽位默认</Tag> : null}
                {row.output_channel ? <Tag color="blue">{outputChannelLabel(row.output_channel)}</Tag> : null}
              </Space>
            ),
          },
          {
            title: "操作",
            width: 105,
            render: (_, row) =>
              canManage ? (
                <Button
                  type="link"
                  size="small"
                  icon={<SettingOutlined />}
                  onClick={(event) => {
                    event.stopPropagation();
                    openPluginModel(row);
                  }}
                >
                  模型设置
                </Button>
              ) : null,
          },
        ]}
      />

      <ToolDetailDrawer tool={selected} onClose={() => setSelected(null)} />

      <Modal
        open={modelPlugin !== null}
        title={modelPlugin ? `插件模型设置：${modelPlugin.name}` : "插件模型设置"}
        onCancel={closePluginModel}
        width={680}
        footer={
          <Space>
            <Button onClick={closePluginModel}>取消</Button>
            <Button type="primary" loading={pluginSaving} onClick={() => void submitPluginModel()}>
              保存
            </Button>
          </Space>
        }
      >
        {modelPlugin ? (
          <div>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="继承关系"
              description={
                <>
                  插件未单独配置时，「{stageLabel}」依次使用场景专属阶段、整个场景、全局阶段、系统默认。
                  {pluginEffective
                    ? ` 当前生效：${pluginEffective.provider}（${
                        SOURCE_LABEL[pluginEffective.source] || pluginEffective.source
                      }）。`
                    : " 当前没有可用模型，请先在「模型配置」设置默认模型。"}
                </>
              }
            />
            {taskProviders.length === 0 ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="没有可用的文本模型"
                description="请先到「模型配置 → 模型管理」新增文本模型，再回来配置插件模型。"
              />
            ) : null}
            <Form form={pluginForm} layout="vertical">
              <Form.Item
                name="provider_key"
                label="模型"
                rules={[{ required: true, message: "请选择模型或系统默认" }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder={taskProviders.length ? "选择模型" : "还没有可用的文本模型"}
                  options={[
                    { value: INHERIT_MODEL_VALUE, label: "系统默认（不单独覆盖）" },
                    ...selectableTaskProviders.map((provider) => ({
                      value: provider.provider_key,
                      label: providerOptionLabel(provider),
                    })),
                  ]}
                  onChange={(value) => {
                    if (value === INHERIT_MODEL_VALUE) {
                      pluginForm.setFieldsValue({ model_name: "" });
                      return;
                    }
                    const provider = selectableTaskProviders.find(
                      (item) => item.provider_key === value,
                    );
                    pluginForm.setFieldsValue({ model_name: provider?.model_name || "" });
                  }}
                />
              </Form.Item>
              <Form.Item name="model_name" hidden>
                <Input />
              </Form.Item>
            </Form>
            <Typography.Text type="secondary">
              {pluginProviderKey === INHERIT_MODEL_VALUE
                ? "当前不单独覆盖：按阶段 → 系统默认 继承"
                : `作用域：plugin:${modelPlugin.id}（全局插件覆盖，优先级最高）`}
            </Typography.Text>
          </div>
        ) : null}
      </Modal>

      <div style={{ marginTop: 32 }}>
        <Typography.Title level={5} style={{ marginBottom: 12 }}>
          扩展插件包
        </Typography.Title>
        <div className="toolbar-row">
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="选择 Agent"
            style={{ width: 280 }}
            value={tpAgentId || undefined}
            onChange={(value) => {
              setTpAgentId(value || "");
              void loadTenantPlugins(value || "");
            }}
            options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
          />
          {canManageTenant ? (
            <Upload
              accept=".zip"
              showUploadList={false}
              beforeUpload={(file) => {
                void handleTpUpload(file);
                return false;
              }}
            >
              <Button icon={<UploadOutlined />} loading={tpUploading} disabled={!tpAgentId}>
                上传插件包
              </Button>
            </Upload>
          ) : null}
          <Typography.Text className="toolbar-note">
            按 Agent 隔离 · 免重启热更 · 仅管理员可上传
          </Typography.Text>
        </div>

        <Table<TenantPluginInfo>
          rowKey="plugin_id"
          loading={tpLoading}
          dataSource={tpItems}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          tableLayout="fixed"
          locale={{ emptyText: tpAgentId ? "暂无插件包" : "请先选择 Agent" }}
          columns={[
            {
              title: "名称",
              dataIndex: "name",
              width: 230,
              render: (value: string, row) => (
                <div style={{ minWidth: 0 }}>
                  <Typography.Text ellipsis={{ tooltip: value }} style={{ display: "block" }}>
                    {value}
                  </Typography.Text>
                  <div className="cell-sub mono">{row.plugin_id}</div>
                </div>
              ),
            },
            {
              title: "槽位",
              dataIndex: "hook",
              width: 120,
              render: (value: string) => STAGE_LABEL[value] || value,
            },
            {
              title: "当前版本",
              dataIndex: "active_version",
              width: 150,
              render: (value: string, row) => (
                <Select
                  size="small"
                  style={{ width: "100%" }}
                  value={value || undefined}
                  disabled={!canManageTenant}
                  onChange={(version) => void handleTpActivate(row, version)}
                  options={row.versions.map((item) => ({
                    value: item.version,
                    label: item.version,
                  }))}
                />
              ),
            },
            {
              title: "状态",
              width: 130,
              render: (_, row) => (
                <Space size={6}>
                  <Switch
                    size="small"
                    checked={row.enabled}
                    disabled={!canManageTenant}
                    onChange={(checked) => void handleTpToggle(row, checked)}
                  />
                  {row.bound_scenario_ids.length ? (
                    <Tag color="blue">绑定 {row.bound_scenario_ids.length}</Tag>
                  ) : null}
                </Space>
              ),
            },
            {
              title: "操作",
              width: 180,
              render: (_, row) =>
                canManageTenant ? (
                  <Space size={0}>
                    <Button
                      type="link"
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={() => void handleTpExport(row)}
                    >
                      导出
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      icon={<FileTextOutlined />}
                      onClick={() => void openTpLogs(row)}
                    >
                      日志
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => handleTpRemove(row)}
                    >
                      卸载
                    </Button>
                  </Space>
                ) : null,
            },
          ]}
        />
      </div>

      <Drawer
        open={tpLogsPlugin !== null}
        title={tpLogsPlugin ? `执行日志：${tpLogsPlugin.name}` : "执行日志"}
        width={760}
        onClose={() => setTpLogsPlugin(null)}
      >
        <Table<TenantPluginLog>
          rowKey={(row) => `${row.ts}-${row.verdict}-${row.duration_ms}`}
          size="small"
          loading={tpLogsLoading}
          dataSource={[...tpLogs].reverse()}
          pagination={{ pageSize: 15, hideOnSinglePage: true }}
          columns={[
            { title: "时间", dataIndex: "ts", width: 160 },
            {
              title: "结果",
              dataIndex: "verdict",
              width: 120,
              render: (value: string) => (
                <Tag color={TENANT_VERDICT_COLOR[value] || "default"}>{value}</Tag>
              ),
            },
            { title: "业务码", dataIndex: "code", width: 150, ellipsis: true },
            {
              title: "耗时",
              dataIndex: "duration_ms",
              width: 90,
              render: (value: number) => `${value}ms`,
            },
            { title: "错误", dataIndex: "error", ellipsis: true },
          ]}
        />
      </Drawer>
    </div>
  );
}
