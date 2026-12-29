import { useState } from "react";
import { Button, Form, Input, Switch, message } from "antd";
import type { FormInstance } from "antd";
import { api, getErrorMessage } from "../api";

export function ScenarioA2aExposeFields({
  form,
  scenarioId,
  defaultTitle,
}: {
  form: FormInstance;
  scenarioId?: string;
  defaultTitle?: string;
}) {
  const [generating, setGenerating] = useState(false);
  const enabled = Form.useWatch(["a2a_expose", "enabled"], form);

  const regenerate = async () => {
    if (!scenarioId) {
      message.warning("保存场景后才能重新生成说明");
      return;
    }
    setGenerating(true);
    try {
      const result = await api.scenarios.a2aDescription(scenarioId);
      form.setFieldValue(["a2a_expose", "description"], result.description);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <Form.Item
        name={["a2a_expose", "enabled"]}
        label="AtoA 协议"
        valuePropName="checked"
        extra="开启后可通过标准 A2A 协议暴露给持有 API Key 的外部 agent，并可被其他场景绑定调用"
      >
        <Switch
          onChange={(checked) => {
            if (checked) {
              const title = form.getFieldValue(["a2a_expose", "title"]);
              if (!title) {
                form.setFieldValue(
                  ["a2a_expose", "title"],
                  defaultTitle ?? form.getFieldValue("name") ?? "",
                );
              }
            }
          }}
        />
      </Form.Item>
      {enabled ? (
        <>
          <Form.Item
            name={["a2a_expose", "title"]}
            label="展示名"
            rules={[
              { required: true, message: "请输入展示名" },
              { max: 60, message: "展示名最长 60 字" },
            ]}
          >
            <Input placeholder="对外暴露的 A2A Agent 名称" />
          </Form.Item>
          <Form.Item
            name={["a2a_expose", "description"]}
            label="说明"
            required
            extra="说明留空保存时会自动生成；已有说明不会被覆盖"
            rules={[
              { required: true, message: "请填写或生成说明" },
              { max: 800, message: "说明最长 800 字" },
            ]}
          >
            <Input.TextArea rows={3} placeholder="建议说清能力、输入、调用时机与输出" />
          </Form.Item>
          <Button loading={generating} onClick={regenerate} style={{ marginBottom: 16 }}>
            重新生成说明
          </Button>
        </>
      ) : null}
    </>
  );
}
