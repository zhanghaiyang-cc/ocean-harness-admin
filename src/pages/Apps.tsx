import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Divider,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { AppstoreOutlined, ArrowLeftOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { AppItem, Scenario, ScenarioAppBinding, ToolInfo } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { Can } from "../components/Can";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const RULES_MAX = 4096;

interface AppForm {
  name: string;
  description?: string;
  planner_rules?: string;
  tool_ids?: string[];
  is_active?: boolean;
}

export function AppsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const scenarioId = searchParams.get("scenario_id") || "";
  const effectiveScenarioId = can(P.AGENT_VIEW) ? scenarioId : "";

  const [apps, setApps] = useState<AppItem[]>([]);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [bindings, setBindings] = useState<ScenarioAppBinding[]>([]);
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AppItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [form] = Form.useForm<AppForm>();

  const load = useCallback(async (search = keyword) => {
    setLoading(true);
    try {
      const result = await api.apps.list(search);
      setApps(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [keyword]);

  const loadBindings = useCallback(async () => {
    if (!effectiveScenarioId) return;
    const data = await api.apps.listForScenario(effectiveScenarioId);
    setBindings(data.items);
  }, [effectiveScenarioId]);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const [toolCatalog] = await Promise.all([api.tools.catalog()]);
        // Apps may only reference ordinary business tools, never pipeline plugins.
        setTools(toolCatalog.items.filter((item) => !item.plugin_type));
      } catch (error) {
        message.error(getErrorMessage(error));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!effectiveScenarioId) return;
    void (async () => {
      try {
        const [scenarioData] = await Promise.all([
          api.scenarios.get(effectiveScenarioId),
        ]);
        setScenario(scenarioData);
        await loadBindings();
      } catch (error) {
        message.error(getErrorMessage(error));
      }
    })();
  }, [effectiveScenarioId, loadBindings]);

  const bindingByAppId = useMemo(
    () => new Map(bindings.map((binding) => [binding.app_id, binding])),
    [bindings],
  );

  const toolOptions = useMemo(
    () =>
      tools.map((tool) => ({
        label: `${tool.name || tool.id}（${tool.id}）`,
        value: tool.id,
      })),
    [tools],
  );

  const openModal = (app: AppItem | null) => {
    setEditing(app);
    setOpen(true);
    if (app) {
      form.setFieldsValue({
        name: app.name,
        description: app.description,
        tool_ids: app.tool_ids,
        is_active: app.is_active,
      });
      setRulesText(app.planner_rules || "");
    } else {
      form.resetFields();
      form.setFieldsValue({ is_active: true, tool_ids: [] });
      setRulesText("");
    }
  };

  const submit = async () => {
    const values = await form.validateFields();
    if (rulesText.length > RULES_MAX) {
      message.error(`应用规则最多 ${RULES_MAX} 字符`);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...values,
        planner_rules: rulesText,
        tool_ids: values.tool_ids || [],
      };
      if (editing) {
        await api.apps.update(editing.id, payload);
      } else {
        await api.apps.create(payload);
      }
      message.success("已保存");
      setOpen(false);
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (app: AppItem) => {
    setBusyId(app.id);
    try {
      await api.apps.remove(app.id);
      message.success("已删除");
      await load();
      await loadBindings();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusyId("");
    }
  };

  const install = async (app: AppItem) => {
    if (!effectiveScenarioId) return;
    setBusyId(app.id);
    try {
      await api.apps.install(effectiveScenarioId, app.id);
      message.success("已安装到场景");
      await loadBindings();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusyId("");
    }
  };

  const toggleBinding = async (binding: ScenarioAppBinding, enabled: boolean) => {
    setBusyId(binding.app_id);
    try {
      await api.apps.setEnabled(effectiveScenarioId, binding.app_id, enabled);
      await loadBindings();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusyId("");
    }
  };

  const uninstall = async (binding: ScenarioAppBinding) => {
    setBusyId(binding.app_id);
    try {
      await api.apps.uninstall(effectiveScenarioId, binding.app_id);
      message.success("已卸载");
      await loadBindings();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusyId("");
    }
  };

  const toolsText = (ids: string[]) => {
    if (!ids.length) return "未声明工具";
    const names = ids.slice(0, 3).map((id) => tools.find((tool) => tool.id === id)?.name || id);
    return ids.length > 3 ? `${names.join("、")} 等 ${ids.length} 个` : names.join("、");
  };

  return (
    <div>
      {effectiveScenarioId ? (
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          style={{ paddingLeft: 0, marginBottom: 6 }}
          onClick={() => navigate(`/scenarios/${effectiveScenarioId}?tab=app`)}
        >
          返回场景详情
        </Button>
      ) : null}

      <PageHeader
        title="应用"
        subtitle={
          effectiveScenarioId
            ? `正在为场景「${scenario?.name || effectiveScenarioId}」安装应用，已安装 ${bindings.length} 个；应用规则只引导计划器，不改变候选工具范围`
            : "面向 App 场景的定制包：一段编排规则 + 一组 MCP 工具，安装到场景后引导计划器编排已有工具"
        }
        extra={
          effectiveScenarioId ? null : (
            <Can anyOf={[P.APP_MANAGE]}>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal(null)}>
                新建应用
              </Button>
            </Can>
          )
        }
      />

      {effectiveScenarioId && bindings.length > 3 ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="该场景已安装较多应用，多份规则可能相互干扰，建议不超过 3 个"
        />
      ) : null}

      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索应用"
          style={{ width: 300 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => void load(value)}
        />
        <Typography.Text className="toolbar-note">共 {apps.length} 个应用</Typography.Text>
      </div>

      <Table<AppItem>
        rowKey="id"
        loading={loading}
        dataSource={apps}
        pagination={false}
        scroll={{ x: effectiveScenarioId ? 1040 : 960 }}
        locale={{ emptyText: "还没有应用，点击右上角新建" }}
        columns={[
          {
            title: "名称",
            dataIndex: "name",
            width: 300,
            render: (value: string, row) => (
              <Space size={10}>
                <Avatar
                  shape="square"
                  size={32}
                  className="agent-avatar"
                  icon={<AppstoreOutlined />}
                />
                <div>
                  <div>{value}</div>
                  <div className="cell-sub">{row.description || "未填写描述"}</div>
                </div>
              </Space>
            ),
          },
          {
            title: "规则预览",
            dataIndex: "planner_rules",
            ellipsis: true,
            render: (value: string) => value?.slice(0, 100) || "-",
          },
          {
            title: "工具",
            dataIndex: "tool_ids",
            width: 220,
            ellipsis: true,
            render: (value: string[]) => toolsText(value || []),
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
            width: effectiveScenarioId ? 220 : 130,
            render: (_, row) => {
              const binding = bindingByAppId.get(row.id);
              return (
                <Space split={<Divider type="vertical" />} size={0}>
                  {effectiveScenarioId ? null : (
                    <Can anyOf={[P.APP_MANAGE]}>
                      <Button type="link" size="small" onClick={() => openModal(row)}>
                        编辑
                      </Button>
                    </Can>
                  )}
                  {effectiveScenarioId ? (
                    <Can anyOf={[P.AGENT_MANAGE]}>
                      {binding ? (
                        <>
                          <Button
                            type="link"
                            size="small"
                            loading={busyId === row.id}
                            onClick={() =>
                              void toggleBinding(binding, !binding.is_enabled)
                            }
                          >
                            {binding.is_enabled ? "停用" : "启用"}
                          </Button>
                          <Popconfirm
                            title="卸载该应用？由应用带入且非原本手动绑定的工具会被移除"
                            onConfirm={() => void uninstall(binding)}
                          >
                            <Button type="link" size="small" danger loading={busyId === row.id}>
                              卸载
                            </Button>
                          </Popconfirm>
                        </>
                      ) : (
                        <Button
                          type="link"
                          size="small"
                          loading={busyId === row.id}
                          onClick={() => void install(row)}
                        >
                          安装
                        </Button>
                      )}
                    </Can>
                  ) : (
                    <Can anyOf={[P.APP_MANAGE]}>
                      <Popconfirm
                        title="删除该应用？所有场景的安装会一并解除"
                        onConfirm={() => void remove(row)}
                      >
                        <Button type="link" size="small" danger loading={busyId === row.id}>
                          删除
                        </Button>
                      </Popconfirm>
                    </Can>
                  )}
                </Space>
              );
            },
          },
        ]}
      />

      <Modal
        open={open}
        title={editing ? "编辑应用" : "新建应用"}
        onCancel={() => setOpen(false)}
        onOk={submit}
        confirmLoading={saving}
        width={760}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: "请输入名称" }]}>
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label={`计划器规则（${rulesText.length}/${RULES_MAX}）`} required>
            <Input.TextArea
              rows={12}
              value={rulesText}
              onChange={(event) => setRulesText(event.target.value)}
              placeholder={
                "写清目标、适用场景、步骤顺序与参数约定、失败兜底与交互要求。\n" +
                "只能引用下方已选工具；需要强约束时请改用插件。"
              }
              style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}
            />
          </Form.Item>
          <Form.Item name="tool_ids" label="声明的工具（仅业务工具，不含管道插件）">
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              options={toolOptions}
              placeholder="选择该应用会使用的工具"
            />
          </Form.Item>
          <Form.Item name="is_active" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
