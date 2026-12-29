import { useEffect, useMemo, useState } from "react";
import { Form, Input, InputNumber, Modal, Select, Spin, Switch, Typography, message } from "antd";
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  InfoCircleFilled,
} from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { ToolConfig, ToolConfigProperty, ToolInfo } from "../api/types";

type SelectOption = { value: string; label: string };

export function ToolConfigModal({
  tool,
  onClose,
  onSaved,
}: {
  tool: ToolInfo | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [config, setConfig] = useState<ToolConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState<Record<string, SelectOption[]>>({});
  const [optionsLoading, setOptionsLoading] = useState<Record<string, boolean>>({});
  const [form] = Form.useForm();

  useEffect(() => {
    if (!tool) return;
    let cancelled = false;
    setLoading(true);
    setConfig(null);
    setOptions({});
    setOptionsLoading({});
    form.resetFields();
    api.tools
      .getConfig(tool.id)
      .then((data) => {
        if (cancelled) return;
        setConfig(data);
        const properties = data.config_schema?.properties || {};
        const initial: Record<string, unknown> = { ...(data.values || {}) };
        for (const [name, prop] of Object.entries(properties)) {
          if (prop["x-options-source"] && initial[name] !== undefined && initial[name] !== null) {
            initial[name] = String(initial[name]);
          }
        }
        form.setFieldsValue(initial);
        const sources = Array.from(
          new Set(
            Object.values(properties)
              .map((prop) => prop["x-options-source"])
              .filter((source): source is string => Boolean(source)),
          ),
        );
        for (const source of sources) {
          setOptionsLoading((prev) => ({ ...prev, [source]: true }));
          api.tools
            .configOptions(source)
            .then((result) => {
              if (cancelled) return;
              setOptions((prev) => ({ ...prev, [source]: result.items || [] }));
            })
            .catch((error) => {
              if (!cancelled) message.error(getErrorMessage(error));
            })
            .finally(() => {
              if (!cancelled) {
                setOptionsLoading((prev) => ({ ...prev, [source]: false }));
              }
            });
        }
      })
      .catch((error) => message.error(getErrorMessage(error)))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tool, form]);

  const fields = useMemo(
    () =>
      Object.entries(config?.config_schema?.properties || {}).map(([name, prop]) => ({
        name,
        prop,
        title: prop.title || name,
        required: (config?.config_schema?.required || []).includes(name),
      })),
    [config],
  );

  const hasSecret = fields.some((field) => Boolean(field.prop.secret));
  const optionalOnly = fields.length > 0 && (config?.config_schema?.required || []).length === 0;

  const save = async () => {
    if (!tool) return;
    let values: Record<string, unknown>;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const value = values[field.name];
      if (value === undefined || value === null) {
        // Clearing a dropdown must reach the server as an explicit empty value.
        if (field.prop["x-options-source"]) payload[field.name] = "";
        continue;
      }
      if (field.prop.secret && String(value).trim() === "") continue;
      payload[field.name] = value;
    }
    setSaving(true);
    try {
      const result = await api.tools.saveConfig(tool.id, payload);
      setConfig(result);
      form.resetFields();
      message.success("配置已保存");
      onSaved();
      onClose();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const renderControl = (prop: ToolConfigProperty) => {
    const source = prop["x-options-source"];
    if (source) {
      const loadingOptions = Boolean(optionsLoading[source]);
      const items = options[source] || [];
      return (
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="自动（按回复收口绑定选择）"
          loading={loadingOptions}
          options={items}
          notFoundContent={
            loadingOptions
              ? "加载中…"
              : "没有可选模型：请先在模型配置中启用并勾选「支持图片识别」"
          }
        />
      );
    }
    if (prop.secret) {
      return (
        <Input.Password
          autoComplete="new-password"
          placeholder={config?.configured ? "留空保持不变" : "请输入"}
        />
      );
    }
    if (prop.type === "integer" || prop.type === "number") {
      return <InputNumber style={{ width: "100%" }} />;
    }
    if (prop.type === "boolean") {
      return <Switch />;
    }
    return <Input />;
  };

  const statusClass = optionalOnly ? "is-info" : config?.configured ? "is-ok" : "is-warn";
  const statusIcon = optionalOnly ? (
    <InfoCircleFilled className="tool-config-status-icon" />
  ) : config?.configured ? (
    <CheckCircleFilled className="tool-config-status-icon" />
  ) : (
    <ExclamationCircleFilled className="tool-config-status-icon" />
  );
  const statusTitle = optionalOnly ? "可选配置" : config?.configured ? "已配置" : "尚未配置";
  const statusHint = optionalOnly
    ? "不选择时自动匹配视觉模型"
    : config?.configured
      ? config.hint || "配置已保存"
      : "填写下方 API Key 后即可调用";

  return (
    <Modal
      open={tool !== null}
      width={480}
      title={tool ? `配置「${tool.name}」` : ""}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      onCancel={onClose}
      onOk={() => void save()}
      destroyOnHidden
    >
      {loading ? (
        <div style={{ textAlign: "center", padding: 32 }}>
          <Spin />
        </div>
      ) : (
        <>
          <div className={`tool-config-status ${statusClass}`}>
            {statusIcon}
            <span className="tool-config-status-title">{statusTitle}</span>
            <span className="tool-config-status-hint">{statusHint}</span>
          </div>
          <Form form={form} layout="vertical">
            {fields.map((field) => {
              const keepExisting = Boolean(field.prop.secret && config?.configured);
              return (
                <Form.Item
                  key={field.name}
                  name={field.name}
                  label={field.title}
                  extra={field.prop.description}
                  rules={
                    field.required && !keepExisting
                      ? [{ required: true, message: `请填写${field.title}` }]
                      : []
                  }
                >
                  {renderControl(field.prop)}
                </Form.Item>
              );
            })}
          </Form>
          {hasSecret && (
            <Typography.Text type="secondary" className="tool-config-note">
              密钥只保存在服务端并加密存储，不会回显到页面或进入模型上下文。
            </Typography.Text>
          )}
        </>
      )}
    </Modal>
  );
}