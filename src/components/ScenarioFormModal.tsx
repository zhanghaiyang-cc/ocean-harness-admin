import { useEffect, useState } from "react";
import { Checkbox, Form, Input, Modal, Select, Switch, message } from "antd";
import { api, getErrorMessage } from "../api";
import type { Scenario, ScenarioPayload } from "../api/types";
import { PromptOptimizeTextArea } from "./PromptOptimizeTextArea";
import {
  buildCounterpartPayload,
  ScenarioCounterpartFields,
} from "./ScenarioCounterpartFields";
import { ScenarioMcpExposeFields } from "./ScenarioMcpExposeFields";
import { ScenarioA2aExposeFields } from "./ScenarioA2aExposeFields";

const MEMORY_CATEGORIES = [
  { value: "identity", label: "身份标识（姓名/证件/电话/精确住址）" },
  { value: "health", label: "健康医疗（疾病/用药/过敏/生理数据）" },
  { value: "finance", label: "财务信息（收入/资产/银行卡/负债）" },
  { value: "credentials", label: "账号凭证（密码/密钥/验证码）" },
  { value: "sensitive_attributes", label: "敏感属性（宗教/政治倾向/性取向等）" },
] as const;
const ALL_MEMORY_CATEGORIES = MEMORY_CATEGORIES.map((item) => item.value);

export function ScenarioFormModal({
  open,
  scenario,
  agentId,
  onClose,
  onSaved,
}: {
  open: boolean;
  scenario: Scenario | null;
  agentId: string;
  onClose: () => void;
  onSaved: (scenario: Scenario) => void;
}) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (scenario) {
      const denied = scenario.memory?.denied_categories ?? ALL_MEMORY_CATEGORIES;
      form.setFieldsValue({
        ...scenario,
        memory_enabled: scenario.memory?.enabled ?? true,
        memory_allowed: ALL_MEMORY_CATEGORIES.filter((c) => !denied.includes(c)),
        display_enabled: scenario.display?.enabled ?? false,
        terminal_mode: scenario.terminal?.mode ?? "off",
        reply_format: scenario.reply_format?.format ?? "normal",
        mcp_expose: {
          enabled: scenario.mcp_expose?.enabled ?? false,
          title: scenario.mcp_expose?.title ?? "",
          description: scenario.mcp_expose?.description ?? "",
        },
        a2a_expose: {
          enabled: scenario.a2a_expose?.enabled ?? false,
          title: scenario.a2a_expose?.title ?? "",
          description: scenario.a2a_expose?.description ?? "",
        },
        counterpart: {
          type: scenario.counterpart?.type ?? "person",
          organization_source: scenario.counterpart?.organization_source ?? "init_api",
          default_enterprise_id: scenario.counterpart?.default_enterprise_id ?? "",
        },
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        is_active: true,
        memory_enabled: true,
        memory_allowed: [],
        display_enabled: false,
        terminal_mode: "off",
        reply_format: "normal",
        counterpart: {
          type: "person",
          organization_source: "init_api",
          default_enterprise_id: "",
        },
      });
    }
  }, [open, scenario, form]);

  const submit = async () => {
    const values = await form.validateFields();
    const {
      memory_enabled,
      memory_allowed,
      display_enabled,
      terminal_mode,
      reply_format,
      mcp_expose,
      a2a_expose,
      counterpart,
      memory: _ignored,
      ...rest
    } = values;
    const payload: Record<string, unknown> = {
      ...rest,
      memory: {
        enabled: !!memory_enabled,
        denied_categories: ALL_MEMORY_CATEGORIES.filter(
          (c) => !((memory_allowed as string[] | undefined) ?? []).includes(c),
        ),
      },
      display: { enabled: !!display_enabled },
      terminal: { mode: terminal_mode ?? "off" },
      reply_format: { format: reply_format ?? "normal" },
      counterpart: buildCounterpartPayload(counterpart),
    };
    if (scenario && mcp_expose) {
      payload.mcp_expose = {
        enabled: !!mcp_expose.enabled,
        title: String(mcp_expose.title ?? "").trim(),
        description: String(mcp_expose.description ?? "").trim(),
      };
    }
    if (scenario && a2a_expose) {
      payload.a2a_expose = {
        enabled: !!a2a_expose.enabled,
        title: String(a2a_expose.title ?? "").trim(),
        description: String(a2a_expose.description ?? "").trim(),
      };
    }
    setSaving(true);
    try {
      const saved = scenario
        ? await api.scenarios.update(scenario.id, payload as Partial<ScenarioPayload>)
        : await api.scenarios.create({ ...payload, agent_id: agentId } as ScenarioPayload);
      message.success(scenario ? "已保存" : "已创建，请确认 ①⑥ 管道插件");
      onSaved(saved);
      onClose();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const optimizePrompt = async () => {
    const name = String(form.getFieldValue("name") || "").trim();
    const description = String(form.getFieldValue("description") || "").trim();
    const systemPrompt = String(form.getFieldValue("system_prompt") || "").trim();
    if (!name && !description && !systemPrompt) {
      message.warning("请先填写场景名称、描述或提示词");
      return null;
    }
    const result = await api.scenarios.optimizePrompt({
      agent_id: agentId,
      name,
      description,
      system_prompt: systemPrompt,
    });
    return result.system_prompt;
  };

  return (
    <Modal
      open={open}
      title={scenario ? "编辑场景" : "新建场景"}
      onCancel={onClose}
      onOk={submit}
      confirmLoading={saving}
      width={760}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <Form.Item name="name" label="场景名称" rules={[{ required: true, message: "请输入场景名称" }]}>
          <Input placeholder="例如：默认接待 / 售前咨询" />
        </Form.Item>
        <Form.Item name="description" label="描述">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="system_prompt" label="场景提示词">
          <PromptOptimizeTextArea
            rows={6}
            placeholder="该场景的职责、边界、话术风格；技能内容会追加在其后"
            onOptimize={optimizePrompt}
          />
        </Form.Item>
        <Form.Item name="welcome_message" label="欢迎语">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="is_active" label="启用" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item
          name="display_enabled"
          label="展示执行过程"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
        <Form.Item
          name="terminal_mode"
          label="终止判断器"
          extra="关闭时不启用拒答/转人工；开启后由规划器判定终止，命中后跳过回复生成"
        >
          <Select
            options={[
              { value: "off", label: "关闭" },
              { value: "refuse", label: "可拒绝" },
              { value: "handoff", label: "可转人工" },
            ]}
          />
        </Form.Item>
        <Form.Item name="reply_format" label="回复格式">
          <Select
            options={[
              { value: "normal", label: "正常" },
              { value: "md", label: "md" },
              { value: "json", label: "json" },
            ]}
          />
        </Form.Item>
        <Form.Item
          name="memory_enabled"
          label="启用用户记忆抽取"
          valuePropName="checked"
          extra="关闭后该场景不会自动记录用户信息与画像"
        >
          <Switch />
        </Form.Item>
        <Form.Item
          name="memory_allowed"
          label="允许记录的敏感类别"
          extra="默认全部禁止；勾选即表示该场景允许记录对应类别"
        >
          <Checkbox.Group
            options={
              MEMORY_CATEGORIES as unknown as { label: string; value: string }[]
            }
          />
        </Form.Item>
        <ScenarioCounterpartFields form={form} open={open} />
        {scenario ? (
          <>
            <ScenarioMcpExposeFields
              form={form}
              scenarioId={scenario.id}
              defaultTitle={scenario.name}
            />
            <ScenarioA2aExposeFields
              form={form}
              scenarioId={scenario.id}
              defaultTitle={scenario.name}
            />
          </>
        ) : null}
      </Form>
    </Modal>
  );
}