import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type {
  A2aCandidate,
  Binding,
  ToolInfo,
} from "../api/types";
import { CopyableId } from "./CopyableId";

const REASONING_OPTIONS = [
  { value: "", label: "不覆盖（用被调场景配置）" },
  { value: "off", label: "关闭（off）" },
  { value: "low", label: "低（low）" },
  { value: "medium", label: "中（medium）" },
  { value: "high", label: "高（high）" },
];

const REASONING_LABELS: Record<string, string> = {
  "": "不覆盖",
  off: "off",
  low: "low",
  medium: "medium",
  high: "high",
};

export function A2aAgentsTab({
  scenarioId,
  bindings,
  catalog,
  canManage,
  onChanged,
}: {
  scenarioId: string;
  bindings: Binding[];
  catalog: ToolInfo[];
  canManage: boolean;
  onChanged: () => Promise<void> | void;
}) {
  const [candidates, setCandidates] = useState<A2aCandidate[]>([]);
  const [bindOpen, setBindOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<string>("");
  const [binding, setBinding] = useState(false);
  const [configTarget, setConfigTarget] = useState<Binding | null>(null);
  const [configLevel, setConfigLevel] = useState<string>("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [configByToolId, setConfigByToolId] = useState<Record<string, string>>({});

  const toolMap = useMemo(
    () => new Map(catalog.map((tool) => [tool.id, tool])),
    [catalog],
  );
  const a2aBindings = useMemo(
    () => bindings.filter((item) => item.tool_id.startsWith("a2a_") && !item.slot),
    [bindings],
  );

  const loadConfigs = useCallback(async (rows: Binding[]) => {
    const next: Record<string, string> = {};
    await Promise.all(
      rows.map(async (row) => {
        try {
          const cfg = await api.a2a.getBindConfig(scenarioId, row.tool_id);
          next[row.tool_id] = cfg.default_reasoning_level || "";
        } catch {
          next[row.tool_id] = "";
        }
      }),
    );
    setConfigByToolId(next);
  }, [scenarioId]);

  useEffect(() => {
    void loadConfigs(a2aBindings);
  }, [a2aBindings, loadConfigs]);

  const openBind = async () => {
    try {
      const list = await api.a2a.candidates(scenarioId);
      setCandidates(list);
      setSelectedCandidate("");
      setBindOpen(true);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const submitBind = async () => {
    if (!selectedCandidate) {
      message.warning("请选择要绑定的 Agent");
      return;
    }
    setBinding(true);
    try {
      await api.tools.bind(scenarioId, { tool_id: selectedCandidate });
      message.success("已绑定 Agent");
      setBindOpen(false);
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBinding(false);
    }
  };

  const unbind = async (row: Binding) => {
    try {
      await api.tools.unbind(scenarioId, row.id);
      message.success("已解绑");
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openConfig = (row: Binding) => {
    setConfigTarget(row);
    setConfigLevel(configByToolId[row.tool_id] || "");
  };

  const saveConfig = async () => {
    if (!configTarget) return;
    setSavingConfig(true);
    try {
      await api.a2a.setBindConfig(scenarioId, configTarget.tool_id, configLevel);
      setConfigByToolId((prev) => ({ ...prev, [configTarget.tool_id]: configLevel }));
      message.success("已保存配置");
      setConfigTarget(null);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingConfig(false);
    }
  };

  const candidateOptions = candidates.map((item) => ({
    value: item.tool_id,
    label: `${item.title || item.scenario_name}（${item.agent_name} / ${item.scenario_name}）`,
    description: item.description,
  }));

  return (
    <div>
      <div className="subsection-title" style={{ marginTop: 0 }}>
        <div>
          <h5>已绑定的 Agents</h5>
          <Typography.Text className="toolbar-note">
            绑定全平台已开启 AtoA 暴露的场景，规划器可像工具一样规划给执行器同步调用。
          </Typography.Text>
        </div>
        {canManage ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => void openBind()}>
            绑定 Agent
          </Button>
        ) : null}
      </div>
      <Table<Binding>
        rowKey="id"
        size="middle"
        pagination={false}
        dataSource={a2aBindings}
        locale={{ emptyText: "还没有绑定 Agent" }}
        scroll={{ x: 760 }}
        columns={[
          {
            title: "展示名",
            dataIndex: "tool_id",
            render: (_: string, row) => {
              const definition = toolMap.get(row.tool_id);
              return (
                <div>
                  <div>
                    {definition?.name || row.title || row.tool_id}
                    {row.stale ? (
                      <Tag color="default" style={{ marginLeft: 8 }}>
                        失效
                      </Tag>
                    ) : null}
                  </div>
                  <CopyableId value={row.tool_id} />
                </div>
              );
            },
          },
          {
            title: "说明",
            dataIndex: "tool_id",
            render: (_: string, row) => {
              const definition = toolMap.get(row.tool_id);
              return definition?.description || row.description || "-";
            },
          },
          {
            title: "默认思考强度",
            dataIndex: "tool_id",
            width: 150,
            render: (_: string, row) => (
              <Tag color={configByToolId[row.tool_id] ? "blue" : "default"}>
                {REASONING_LABELS[configByToolId[row.tool_id] || ""] || "不覆盖"}
              </Tag>
            ),
          },
          {
            title: "操作",
            width: 170,
            render: (_, row) =>
              canManage ? (
                <Space size={0} split={<span style={{ margin: "0 6px", color: "#d9d9d9" }}>|</span>}>
                  <Button type="link" size="small" onClick={() => openConfig(row)}>
                    配置
                  </Button>
                  <Popconfirm
                    title="解绑该 Agent？"
                    description="同时删除该绑定的默认思考强度配置。"
                    onConfirm={() => void unbind(row)}
                  >
                    <Button type="link" size="small" danger>
                      解绑
                    </Button>
                  </Popconfirm>
                </Space>
              ) : null,
          },
        ]}
      />

      <Modal
        open={bindOpen}
        title="绑定 Agent"
        onCancel={() => setBindOpen(false)}
        onOk={() => void submitBind()}
        confirmLoading={binding}
        okText="绑定"
        destroyOnHidden
      >
        <Typography.Paragraph className="toolbar-note">
          仅显示全平台已开启 AtoA 暴露的场景（已排除当前场景）。
        </Typography.Paragraph>
        <Select
          style={{ width: "100%" }}
          placeholder="选择一个 A2A Agent"
          value={selectedCandidate || undefined}
          onChange={setSelectedCandidate}
          options={candidateOptions}
          notFoundContent="暂无可绑定的已暴露 Agent"
        />
      </Modal>

      <Modal
        open={!!configTarget}
        title={configTarget ? `配置 · ${configTarget.title || configTarget.tool_id}` : "配置"}
        onCancel={() => setConfigTarget(null)}
        onOk={() => void saveConfig()}
        confirmLoading={savingConfig}
        okText="保存"
        destroyOnHidden
      >
        <Typography.Paragraph className="toolbar-note">
          默认思考强度仅在调用方本次未传 reasoning_level 时生效。
        </Typography.Paragraph>
        <Select
          style={{ width: "100%" }}
          value={configLevel}
          onChange={setConfigLevel}
          options={REASONING_OPTIONS}
        />
      </Modal>
    </div>
  );
}
