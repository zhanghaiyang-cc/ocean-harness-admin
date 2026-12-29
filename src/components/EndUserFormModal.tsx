import { useEffect, useMemo, useState } from "react";
import { Alert, Divider, Form, Input, Modal, Select, Switch, Typography, message } from "antd";
import { api, getErrorMessage } from "../api";
import type { Agent, EndUser, EndUserPayload, LlmProvider, Scenario } from "../api/types";
import { providerOptionLabel, selectableProviders } from "../utils/modelOptions";

export function EndUserFormModal({
  open,
  user,
  onClose,
  onSaved,
}: {
  open: boolean;
  user: EndUser | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [basicInfoText, setBasicInfoText] = useState("{}");
  const [agents, setAgents] = useState<Agent[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [formHydrated, setFormHydrated] = useState(false);

  const inheritAgents = Form.useWatch("inherit_agents", form);
  const inheritScenarios = Form.useWatch("inherit_scenarios", form);
  const inheritProviders = Form.useWatch("inherit_providers", form);
  const selectedAgents: string[] =
    Form.useWatch("allowed_agent_ids", { form, preserve: true }) || [];
  const selectedProviders: string[] = Form.useWatch("allowed_provider_keys", form) || [];

  const account = user?.account;

  useEffect(() => {
    if (!open) {
      setFormHydrated(false);
      return;
    }
    if (user) {
      const scope = user.account;
      form.setFieldsValue({
        profile: user.profile,
        inherit_agents: scope?.allowed_agent_ids == null,
        inherit_scenarios: scope?.allowed_scenario_ids == null,
        inherit_providers: scope?.allowed_provider_keys == null,
        allowed_agent_ids: scope?.allowed_agent_ids ?? [],
        allowed_scenario_ids: scope?.allowed_scenario_ids ?? [],
        allowed_provider_keys: scope?.allowed_provider_keys ?? [],
      });
      setBasicInfoText(JSON.stringify(user.basic_info || {}, null, 2));
    } else {
      form.resetFields();
      form.setFieldsValue({ profile: "" });
      setBasicInfoText("{}");
    }
    setFormHydrated(true);
  }, [open, user, form]);

  useEffect(() => {
    if (!open || !account) return;
    let cancelled = false;
    setOptionsLoading(true);
    Promise.all([
      api.agents.list(),
      api.scenarios.list(),
      api.llm.providers.list(),
    ])
      .then(([agentsResult, scenariosResult, providersResult]) => {
        if (cancelled) return;
        setAgents(agentsResult.items);
        setScenarios(scenariosResult.items);
        setProviders(providersResult.items);
      })
      .catch((error) => {
        if (!cancelled) message.error(getErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setOptionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, account]);

  const agentName = useMemo(() => {
    const map = new Map<string, string>();
    for (const agent of agents) map.set(agent.id, agent.name || agent.id);
    return (id: string) => map.get(id) || id;
  }, [agents]);

  const followKeyAgents = inheritAgents ?? account?.allowed_agent_ids == null;
  const accessibleAgentIds = useMemo(
    () =>
      followKeyAgents ? account?.inherited_agent_ids ?? [] : selectedAgents,
    [followKeyAgents, account, selectedAgents],
  );

  const scenarioOptions = useMemo(() => {
    const allowed = new Set(accessibleAgentIds);
    const agentIndex = new Map(agents.map((item, index) => [item.id, index]));
    const orderOf = (agentId: string) => agentIndex.get(agentId) ?? agents.length;
    return scenarios
      .filter((item) => allowed.has(item.agent_id))
      .sort((a, b) => orderOf(a.agent_id) - orderOf(b.agent_id))
      .map((item) => ({
        label: `${item.agent_name || agentName(item.agent_id)} · ${item.name}`,
        value: item.id,
      }));
  }, [scenarios, accessibleAgentIds, agents, agentName]);

  useEffect(() => {
    if (!open || !account || !formHydrated || optionsLoading || !scenarios.length) {
      return;
    }
    const inheritAgentsNow =
      form.getFieldValue("inherit_agents") ?? account.allowed_agent_ids == null;
    const allowedAgentIds: string[] = inheritAgentsNow
      ? account.inherited_agent_ids ?? []
      : form.getFieldValue("allowed_agent_ids") || [];
    const agentByScenario = new Map(scenarios.map((item) => [item.id, item.agent_id]));
    const allowed = new Set(allowedAgentIds);
    const current: string[] = form.getFieldValue("allowed_scenario_ids") || [];
    const next = current.filter((id) => {
      const agentId = agentByScenario.get(id);
      return agentId !== undefined && allowed.has(agentId);
    });
    if (next.length !== current.length) {
      form.setFieldValue("allowed_scenario_ids", next);
    }
  }, [
    open,
    account,
    formHydrated,
    optionsLoading,
    scenarios,
    inheritAgents,
    selectedAgents,
    form,
  ]);

  const providerOptions = useMemo(
    () =>
      selectableProviders(
        providers,
        (provider) => provider.model_type === "task" && provider.relay_enabled,
        selectedProviders,
      ).map((provider) => ({
        label: providerOptionLabel(provider),
        value: provider.provider_key,
      })),
    [providers, selectedProviders],
  );

  const submit = async () => {
    const values = await form.validateFields();
    let basicInfo: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(basicInfoText || "{}");
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("basic_info must be an object");
      }
      basicInfo = parsed as Record<string, unknown>;
    } catch {
      message.error("基本信息不是合法的 JSON 对象");
      return;
    }

    setSaving(true);
    try {
      if (user) {
        const payload: Partial<EndUserPayload> = {
          basic_info: basicInfo,
          profile: values.profile || "",
        };
        if (user.account) {
          payload.allowed_agent_ids = values.inherit_agents
            ? null
            : values.allowed_agent_ids || [];
          payload.allowed_scenario_ids = values.inherit_scenarios
            ? null
            : values.allowed_scenario_ids || [];
          payload.allowed_provider_keys = values.inherit_providers
            ? null
            : values.allowed_provider_keys || [];
        }
        await api.users.update(user.id, payload);
      } else {
        await api.users.create({
          basic_info: basicInfo,
          profile: values.profile || "",
        });
      }
      message.success("已保存");
      onSaved();
      onClose();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={user ? "编辑用户" : "新建用户"}
      onCancel={onClose}
      onOk={submit}
      confirmLoading={saving}
      width={720}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <Form.Item label="基本信息（JSON 对象）" extra="字段不固定，按需要填写键值">
          <Input.TextArea
            rows={10}
            value={basicInfoText}
            onChange={(event) => setBasicInfoText(event.target.value)}
            placeholder={'例如：{"name": "张三", "city": "杭州"}'}
            className="mono"
          />
        </Form.Item>
        <Form.Item name="profile" label="用户画像">
          <Input.TextArea
            rows={6}
            maxLength={2048}
            showCount
            placeholder="例如：偏好简洁回答，称呼我小王；关注退款流程"
          />
        </Form.Item>

        {account && account.status === "cancelled" ? (
          <Alert
            type="warning"
            showIcon
            message="该账号已注销"
            description="账号注销后已关闭全部访问范围，原邮箱与注销时间可在用户列表中查看，无法再配置账号级 Agent、场景或转发模型授权。"
          />
        ) : account ? (
          <>
            <Divider orientation="left" style={{ marginTop: 8 }}>
              访问范围（仅对该登录账号生效）
            </Divider>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
              每项未自定义时继承所属 API Key 的配置；自定义后完全按本账号配置生效（可超出 Key 白名单），
              自定义但一项都不选表示完全不允许。
            </Typography.Paragraph>

            <Form.Item
              label="可访问的 Agent"
              extra="开启则跟随所属 API Key；关闭后仅允许勾选的 Agent"
            >
              <Form.Item name="inherit_agents" valuePropName="checked" noStyle>
                <Switch
                  checkedChildren="跟随 Key"
                  unCheckedChildren="自定义"
                  onChange={(checked) => {
                    if (checked) return;
                    const current: string[] = form.getFieldValue("allowed_agent_ids") || [];
                    if (current.length) return;
                    const inherited = account?.inherited_agent_ids ?? [];
                    if (inherited.length) {
                      form.setFieldValue("allowed_agent_ids", inherited);
                    }
                  }}
                />
              </Form.Item>
              {!followKeyAgents ? (
                <Form.Item name="allowed_agent_ids" noStyle>
                  <Select
                    mode="multiple"
                    allowClear
                    loading={optionsLoading}
                    placeholder="不选表示一个都不允许"
                    optionFilterProp="label"
                    options={agents.map((item) => ({
                      label: item.name || item.id,
                      value: item.id,
                    }))}
                    style={{ marginTop: 8 }}
                  />
                </Form.Item>
              ) : null}
            </Form.Item>

            <Form.Item
              label="可访问的场景"
              extra="开启则跟随所属 API Key；关闭后仅允许勾选的场景"
            >
              <Form.Item name="inherit_scenarios" valuePropName="checked" noStyle>
                <Switch checkedChildren="跟随 Key" unCheckedChildren="自定义" />
              </Form.Item>
              {!inheritScenarios ? (
                <Form.Item name="allowed_scenario_ids" noStyle>
                  <Select
                    mode="multiple"
                    allowClear
                    loading={optionsLoading}
                    placeholder="不选表示一个都不允许"
                    optionFilterProp="label"
                    options={scenarioOptions}
                    style={{ marginTop: 8 }}
                  />
                </Form.Item>
              ) : null}
            </Form.Item>

            <Form.Item
              label="可转发的模型"
              extra="开启则跟随所属 API Key；关闭后仅允许勾选的已开启转发模型"
            >
              <Form.Item name="inherit_providers" valuePropName="checked" noStyle>
                <Switch checkedChildren="跟随 Key" unCheckedChildren="自定义" />
              </Form.Item>
              {!inheritProviders ? (
                <Form.Item name="allowed_provider_keys" noStyle>
                  <Select
                    mode="multiple"
                    allowClear
                    loading={optionsLoading}
                    placeholder="不选表示一个都不允许"
                    optionFilterProp="label"
                    options={providerOptions}
                    style={{ marginTop: 8 }}
                  />
                </Form.Item>
              ) : null}
            </Form.Item>
          </>
        ) : (
          <Alert
            type="info"
            showIcon
            message="该用户没有登录账号，不支持账号级访问范围配置"
            description="Agent、场景与转发模型的账号级授权仅对 App / 官网 / 工作台登录账号生效。开放 API 用户请在「API Key 管理」中调整所属 Key 的授权；用户注册登录后会自动出现这些配置项。"
          />
        )}
      </Form>
    </Modal>
  );
}
