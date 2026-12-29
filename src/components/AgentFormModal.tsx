import { useEffect, useState } from "react";
import { Form, Input, InputNumber, Modal, Select, Switch, message } from "antd";
import { api, getErrorMessage } from "../api";
import type { Agent, LlmProvider } from "../api/types";
import { PromptOptimizeTextArea } from "./PromptOptimizeTextArea";
import { providerOptionLabel, selectableProviders } from "../utils/modelOptions";

export function AgentFormModal({
  open,
  agent,
  onClose,
  onSaved,
}: {
  open: boolean;
  agent: Agent | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const selectedModel = Form.useWatch("model", form);
  const taskProviders = selectableProviders(
    providers,
    (provider) => provider.model_type === "task",
    selectedModel,
  );

  useEffect(() => {
    if (!open) return;
    void api.llm.providers
      .list()
      .then((result) => setProviders(result.items))
      .catch(() => setProviders([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (agent) {
      form.setFieldsValue(agent);
    } else {
      form.resetFields();
      form.setFieldsValue({ temperature: 0.2, is_active: true });
    }
  }, [open, agent, form]);

  const submit = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (agent) {
        await api.agents.update(agent.id, values);
      } else {
        await api.agents.create(values);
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

  const optimizePrompt = async () => {
    const name = String(form.getFieldValue("name") || "").trim();
    const description = String(form.getFieldValue("description") || "").trim();
    const systemPrompt = String(form.getFieldValue("system_prompt") || "").trim();
    if (!name && !description && !systemPrompt) {
      message.warning("请先填写名称、描述或提示词");
      return null;
    }
    const result = await api.agents.optimizePrompt({
      name,
      description,
      system_prompt: systemPrompt,
    });
    return result.system_prompt;
  };

  return (
    <Modal
      open={open}
      title={agent ? "编辑 Agent" : "新建 Agent"}
      onCancel={onClose}
      onOk={submit}
      confirmLoading={saving}
      width={680}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <Form.Item name="name" label="名称" rules={[{ required: true, message: "请输入名称" }]}>
          <Input placeholder="例如：Ocean 通用助手" />
        </Form.Item>
        <Form.Item name="description" label="描述">
          <Input.TextArea rows={2} placeholder="这个 Agent 负责什么" />
        </Form.Item>
        <Form.Item name="system_prompt" label="系统提示词">
          <PromptOptimizeTextArea
            rows={6}
            placeholder="Agent 级共享提示词；场景提示词会追加在其后"
            onOptimize={optimizePrompt}
          />
        </Form.Item>
        <Form.Item
          name="model"
          label="模型覆盖"
          extra="留空使用系统默认路由；选项来自「模型配置」中已绑定的模型"
        >
          <Select
            allowClear
            placeholder="使用系统默认路由"
            options={taskProviders.map((provider) => ({
              value: provider.provider_key,
              label: providerOptionLabel(provider),
            }))}
          />
        </Form.Item>
        <Form.Item name="temperature" label="温度">
          <InputNumber min={0} max={2} step={0.1} style={{ width: 160 }} />
        </Form.Item>
        <Form.Item name="is_active" label="启用" valuePropName="checked">
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  );
}
