import { useState } from "react";
import { Button, Form, Input, Switch, message } from "antd";
import type { FormInstance } from "antd";
import { api, getErrorMessage } from "../api";

export function ScenarioMcpExposeFields({
  form,
  scenarioId,
  defaultTitle,
}: {
  form: FormInstance;
  scenarioId?: string;
  defaultTitle?: string;
}) {
  const [generating, setGenerating] = useState(false);
  const enabled = Form.useWatch(["mcp_expose", "enabled"], form);

  const regenerate = async () => {
    if (!scenarioId) {
      message.warning("保存场景后才能重新生成说明");
      return;
    }
    setGenerating(true);
    try {
      const result = await api.scenarios.exposeDescription(scenarioId);
      form.setFieldValue(["mcp_expose", "description"], result.description);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <Form.Item
        name={["mcp_expose", "enabled"]}
        label="暴露为 MCP 工具"
        valuePropName="checked"
        extra="开启后其他场景可像普通 MCP 工具一样调用该场景，也可加入 MCP 发布组对外发布"
      >
        <Switch
          onChange={(checked) => {
            if (checked) {
              const title = form.getFieldValue(["mcp_expose", "title"]);
              if (!title) {
                form.setFieldValue(
                  ["mcp_expose", "title"],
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
            name={["mcp_expose", "title"]}
            label="工具展示名"
            rules={[
              { required: true, message: "请输入工具展示名" },
              { max: 60, message: "工具展示名过长（≤60 字）" },
            ]}
          >
            <Input placeholder="面向其他场景/模型的工具名称" />
          </Form.Item>
          <Form.Item
            name={["mcp_expose", "description"]}
            label="工具说明"
            required
            extra="说明留空保存时会自动生成；已有说明不会被覆盖"
            rules={[
              { required: true, message: "请填写或生成工具说明" },
              { max: 800, message: "工具说明过长（≤800 字）" },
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