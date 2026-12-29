import { useEffect, useState } from "react";
import { Avatar, Button, Divider, Popconfirm, Space, Table, Tag, Typography, message } from "antd";
import { ApartmentOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { Agent, Scenario } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { ScenarioFormModal } from "../components/ScenarioFormModal";
import { Can } from "../components/Can";
import { CopyableId } from "../components/CopyableId";
import { P } from "../auth/permissions";

export function ScenariosPage() {
  const { agentId = "" } = useParams();
  const navigate = useNavigate();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Scenario | null>(null);

  const load = async () => {
    if (!agentId) return;
    setLoading(true);
    try {
      const [agentResult, scenarioResult] = await Promise.all([
        api.agents.get(agentId),
        api.scenarios.list(agentId),
      ]);
      setAgent(agentResult);
      setScenarios(scenarioResult.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  const remove = async (scenario: Scenario) => {
    try {
      await api.scenarios.remove(scenario.id);
      message.success("已删除");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div>
      <PageHeader
        title={agent ? `${agent.name} · 场景` : "场景"}
        subtitle="场景承载提示词、优先级与全部装配关系"
        extra={
          <>
            <Button onClick={() => navigate("/agents")}>返回 Agents</Button>
            <Can anyOf={[P.AGENT_MANAGE]}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  setEditing(null);
                  setOpen(true);
                }}
              >
                新建场景
              </Button>
            </Can>
          </>
        }
      />

      <Typography.Text className="toolbar-note" style={{ display: "block", marginBottom: 12 }}>
        共 {scenarios.length} 个场景
      </Typography.Text>

      <Table<Scenario>
        rowKey="id"
        loading={loading}
        dataSource={scenarios}
        pagination={false}
        scroll={{ x: 1300 }}
        locale={{ emptyText: "该 Agent 下还没有场景" }}
        columns={[
          {
            title: "场景",
            dataIndex: "name",
            render: (value: string, row) => (
              <Space size={10}>
                <Avatar shape="square" size={34} className="agent-avatar" icon={<ApartmentOutlined />} />
                <div>
                  <a onClick={() => navigate(`/scenarios/${row.id}`)}>{value}</a>
                  {row.description ? <div className="cell-sub">{row.description}</div> : null}
                </div>
              </Space>
            ),
          },
          {
            title: "场景 ID",
            dataIndex: "id",
            width: 200,
            render: (value: string) => <CopyableId value={value} />,
          },
          {
            title: "装配",
            width: 280,
            render: (_, row) => (
              <Space size={4} wrap>
                <Tag color="blue">{row.tool_count || 0} 工具</Tag>
                <Tag color="gold">{row.plugin_count || 0} 插件</Tag>
                <Tag color="purple">{row.app_count || 0} 应用</Tag>
              </Space>
            ),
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
            width: 220,
            render: (_, row) => (
              <Space split={<Divider type="vertical" />} size={0}>
                <Button type="link" size="small" onClick={() => navigate(`/scenarios/${row.id}`)}>
                  详情
                </Button>
                <Can anyOf={[P.AGENT_MANAGE]}>
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setEditing(row);
                      setOpen(true);
                    }}
                  >
                    编辑
                  </Button>
                </Can>
                <Can anyOf={[P.AGENT_MANAGE]}>
                  <Popconfirm title="删除该场景及其绑定？" onConfirm={() => void remove(row)}>
                    <Button type="link" size="small" danger>
                      删除
                    </Button>
                  </Popconfirm>
                </Can>
              </Space>
            ),
          },
        ]}
      />

      <ScenarioFormModal
        open={open}
        scenario={editing}
        agentId={agentId}
        onClose={() => setOpen(false)}
        onSaved={(saved) => {
          if (editing) void load();
          else navigate(`/scenarios/${saved.id}/assemble`);
        }}
      />
    </div>
  );
}
