import { useEffect, useState } from "react";
import { Button, Card, Collapse, Descriptions, Drawer, Empty, Select, Table, Tag, Typography, message } from "antd";
import { api, getErrorMessage } from "../api";
import type { ToolInfo } from "../api/types";
import {
  capabilityLabel,
  originLabel,
  outputChannelLabel,
  RESULT_MODE_LABEL,
  resultModeLabel,
  schemaParams,
  slotLabel,
  type SchemaParam,
} from "./toolMeta";

const RESULT_MODE_OPTIONS = Object.entries(RESULT_MODE_LABEL).map(([value, label]) => ({
  value,
  label,
}));

export function ToolDetailDrawer({
  tool,
  onClose,
  canEdit = false,
  onSaved,
}: {
  tool: ToolInfo | null;
  onClose: () => void;
  canEdit?: boolean;
  onSaved?: (toolId: string, resultMode: string) => void;
}) {
  const [modeDraft, setModeDraft] = useState("");
  const [savingMode, setSavingMode] = useState(false);

  useEffect(() => {
    setModeDraft(tool?.result_mode || "");
    setSavingMode(false);
  }, [tool]);

  const isPlugin = Boolean(tool?.plugin_type);
  const params = schemaParams(tool?.input_schema);
  const rawSchema = JSON.stringify(tool?.input_schema || {}, null, 2);
  const acceptsLooseArgs = Boolean(tool?.input_schema?.additionalProperties);
  const modeDirty = Boolean(tool) && modeDraft !== (tool?.result_mode || "");

  const saveResultMode = async () => {
    if (!tool || !modeDirty) return;
    setSavingMode(true);
    try {
      const result = await api.tools.setResultMode(tool.id, modeDraft);
      message.success("结果模式已保存");
      onSaved?.(tool.id, result.result_mode);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingMode(false);
    }
  };

  return (
    <Drawer
      open={tool !== null}
      width={720}
      title={tool ? `${tool.name}（${tool.id}）` : ""}
      onClose={onClose}
      footer={
        canEdit && tool && modeDirty ? (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              type="primary"
              loading={savingMode}
              onClick={() => void saveResultMode()}
            >
              保存
            </Button>
          </div>
        ) : null
      }
    >
      {tool ? (
        <div>
          <Descriptions
            bordered
            size="middle"
            column={1}
            labelStyle={{ width: 96, whiteSpace: "nowrap" }}
          >
            <Descriptions.Item label="用途说明">{tool.description}</Descriptions.Item>
            <Descriptions.Item label="实现备注">{tool.remark || "-"}</Descriptions.Item>
            <Descriptions.Item label="类别">
              <Tag color={isPlugin ? "purple" : "blue"}>{capabilityLabel(tool.capability_type)}</Tag>
            </Descriptions.Item>
            {isPlugin ? (
              <Descriptions.Item label="所属槽位">
                <Tag color="gold">{slotLabel(tool.plugin_type)}</Tag>
              </Descriptions.Item>
            ) : null}
            <Descriptions.Item label="结果模式">
              {canEdit ? (
                <Select
                  style={{ width: 220 }}
                  value={modeDraft}
                  options={RESULT_MODE_OPTIONS}
                  onChange={(value) => setModeDraft(value)}
                />
              ) : (
                resultModeLabel(tool.result_mode)
              )}
            </Descriptions.Item>
            <Descriptions.Item label="来源">
              {originLabel(tool.origin || "code")}
              {tool.origin_name ? ` · ${tool.origin_name}` : ""}
            </Descriptions.Item>
            {isPlugin ? (
              <Descriptions.Item label="交付通道">
                {tool.output_channel ? outputChannelLabel(tool.output_channel) : "-"}
              </Descriptions.Item>
            ) : null}
            <Descriptions.Item label="模型可见">
              {tool.hidden_from_search ? "否（仅管道内部调用）" : "是（进入候选工具池）"}
            </Descriptions.Item>
          </Descriptions>

          <Card size="small" title="入参定义" style={{ marginTop: 18 }}>
            {params.length ? (
              <Table<SchemaParam>
                rowKey="name"
                size="small"
                pagination={false}
                dataSource={params}
                columns={[
                  {
                    title: "参数",
                    dataIndex: "name",
                    width: 130,
                    render: (value: string) => <span className="mono">{value}</span>,
                  },
                  { title: "类型", dataIndex: "type", width: 90 },
                  { title: "要求", dataIndex: "required", width: 70 },
                  { title: "说明", dataIndex: "description" },
                  { title: "默认值", dataIndex: "defaultValue", width: 90 },
                ]}
              />
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={acceptsLooseArgs ? "该插件接收管道骨架参数，没有固定入参" : "该工具没有入参"}
              />
            )}
            <Collapse
              ghost
              size="small"
              style={{ marginTop: 10 }}
              items={[
                {
                  key: "raw",
                  label: <Typography.Text type="secondary">查看原始 JSON Schema</Typography.Text>,
                  children: <pre className="code-block">{rawSchema}</pre>,
                },
              ]}
            />
          </Card>
        </div>
      ) : null}
    </Drawer>
  );
}
