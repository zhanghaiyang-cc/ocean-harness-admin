import { useEffect, useState } from "react";
import { Avatar, Button, Divider, Input, Popconfirm, Space, Table, Tag, Typography, message } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { Agent } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { AgentFormModal } from "../components/AgentFormModal";
import { Can } from "../components/Can";
import { CopyableId } from "../components/CopyableId";
import { P } from "../auth/permissions";

export function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const navigate = useNavigate();

  const load = async (search = keyword) => {
    setLoading(true);
    try {
      const result = await api.agents.list(search);
      setAgents(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = async (agent: Agent) => {
    try {
      await api.agents.remove(agent.id);
      message.success("已删除");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div>
      <PageHeader
        title="Agents"
        subtitle="Agent 是助手容器；每个 Agent 下可以挂多个场景（Scenario）"
        extra={
          <Can anyOf={[P.AGENT_MANAGE]}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              新建 Agent
            </Button>
          </Can>
        }
      />

      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索名称 / 描述"
          style={{ width: 300 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => void load(value)}
        />
        <Typography.Text className="toolbar-note">共 {agents.length} 个 Agent</Typography.Text>
      </div>

      <Table<Agent>
        rowKey="id"
        loading={loading}
        dataSource={agents}
        pagination={false}
        scroll={{ x: 1200 }}
        locale={{ emptyText: "还没有 Agent，点击右上角新建" }}
        columns={[
          {
            title: "名称",
            dataIndex: "name",
            render: (value: string, row) => (
              <Space size={10}>
                <Avatar shape="square" size={34} className="agent-avatar">
                  {value.slice(0, 1)}
                </Avatar>
                <div>
                  <a onClick={() => navigate(`/agents/${row.id}/scenarios`)}>{value}</a>
                  <div className="cell-sub">{row.description || "未填写描述"}</div>
                </div>
              </Space>
            ),
          },
          {
            title: "Agent ID",
            dataIndex: "id",
            width: 200,
            render: (value: string) => <CopyableId value={value} />,
          },
          {
            title: "模型",
            dataIndex: "model",
            width: 160,
            render: (value: string) => (value ? <Tag color="geekblue">{value}</Tag> : <Tag>默认模型</Tag>),
          },
          {
            title: "场景",
            dataIndex: "scenario_count",
            width: 100,
            render: (value: number) => <Tag color="blue">{value || 0}</Tag>,
          },
          {
            title: "状态",
            dataIndex: "is_active",
            width: 100,
            render: (value: boolean) =>
              value ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>,
          },
          {
            title: "操作",
            width: 250,
            render: (_, row) => (
              <Space split={<Divider type="vertical" />} size={0}>
                <Button type="link" size="small" onClick={() => navigate(`/agents/${row.id}/scenarios`)}>
                  场景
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
                  <Popconfirm title="删除该 Agent 及其场景/绑定？" onConfirm={() => void remove(row)}>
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

      <AgentFormModal
        open={open}
        agent={editing}
        onClose={() => setOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  );
}
