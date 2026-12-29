import { useEffect, useState } from "react";
import { Button, Input, Popconfirm, Select, Space, Table, Tag, Tooltip, Typography, message } from "antd";
import { EyeOutlined } from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { Agent, ChatSession } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { Can } from "../components/Can";
import { CopyableId } from "../components/CopyableId";
import { formatTime } from "../utils/format";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const STATE_STATUS: Record<string, { label: string; color: string }> = {
  active: { label: "进行中", color: "processing" },
  done: { label: "已完成", color: "success" },
  paused: { label: "已暂停", color: "warning" },
};

function sessionStatusMeta(row: ChatSession): {
  label: string;
  color: string;
  hint?: string;
} {
  if (row.status === "deleted") {
    return {
      label: "删除",
      color: "red",
      hint: row.running_run_id
        ? "该会话已被用户删除，但仍有运行中的请求"
        : undefined,
    };
  }
  if (row.running_run_id) return { label: "运行中", color: "processing" };
  return { label: "正常", color: "success" };
}

export function SessionsPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentId, setAgentId] = useState("");
  const [userId, setUserId] = useState(searchParams.get("user_id") || "");
  const [sessionId, setSessionId] = useState(searchParams.get("session_id") || "");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const load = async (
    filterAgent = agentId,
    filterUser = userId,
    filterSession = sessionId,
    nextPage = page,
    nextSize = pageSize,
  ) => {
    setLoading(true);
    try {
      const result = await api.sessions.list({
        agent_id: filterAgent,
        user_id: filterUser,
        session_id: filterSession,
        offset: (nextPage - 1) * nextSize,
        limit: nextSize,
      });
      setSessions(result.items);
      setTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (nextAgent: string, nextUser: string, nextSession: string) => {
    setAgentId(nextAgent);
    setUserId(nextUser);
    setSessionId(nextSession);
    setPage(1);
    if (nextUser) {
      searchParams.set("user_id", nextUser);
    } else {
      searchParams.delete("user_id");
    }
    if (nextSession) {
      searchParams.set("session_id", nextSession);
    } else {
      searchParams.delete("session_id");
    }
    setSearchParams(searchParams, { replace: true });
    void load(nextAgent, nextUser, nextSession, 1, pageSize);
  };

  const refreshSilent = async (
    filterAgent = agentId,
    filterUser = userId,
    filterSession = sessionId,
  ) => {
    try {
      const result = await api.sessions.list({
        agent_id: filterAgent,
        user_id: filterUser,
        session_id: filterSession,
        offset: (page - 1) * pageSize,
        limit: pageSize,
      });
      setSessions(result.items);
      setTotal(result.total);
    } catch {
      /* non-critical */
    }
  };

  const hasRunning = sessions.some((item) => item.running_run_id);
  useEffect(() => {
    if (!hasRunning) return;
    // 运行中的会话在后台跑，这里轮询取最新状态；全部落定后自动停止。
    const timer = window.setInterval(() => void refreshSilent(), 1500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasRunning, agentId, userId, sessionId, page, pageSize]);

  useEffect(() => {
    if (can(P.AGENT_VIEW)) {
      api.agents
        .list()
        .then((result) => setAgents(result.items))
        .catch((error) => message.error(getErrorMessage(error)));
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openDetail = (id: string) => navigate(`/sessions/${id}`);

  const remove = async (id: string) => {
    try {
      await api.sessions.remove(id);
      message.success("已删除");
      const nextPage = sessions.length === 1 && page > 1 ? page - 1 : page;
      setPage(nextPage);
      void load(agentId, userId, sessionId, nextPage, pageSize);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div>
      <PageHeader
        title="对话记录"
        subtitle={`共 ${total} 个会话；进入详情可回放完整消息与 Langfuse trace`}
      />
      <Space style={{ marginBottom: 12 }} wrap>
        {can(P.AGENT_VIEW) ? (
          <Select
            allowClear
            style={{ width: 260 }}
            placeholder="按 Agent 过滤"
            value={agentId || undefined}
            onChange={(value) => {
              applyFilters(value || "", userId, sessionId);
            }}
            options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
          />
        ) : null}
        <Input.Search
          allowClear
          style={{ width: 320 }}
          placeholder="按会话 ID 搜索"
          value={sessionId}
          onChange={(event) => setSessionId(event.target.value)}
          onSearch={(value) => applyFilters(agentId, userId, value.trim())}
        />
        <Input.Search
          allowClear
          style={{ width: 320 }}
          placeholder="按用户 ID 过滤"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
          onSearch={(value) => applyFilters(agentId, value.trim(), sessionId)}
        />
      </Space>
      <Table<ChatSession>
        rowKey="id"
        loading={loading}
        dataSource={sessions}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          showTotal: (value) => `共 ${value} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
            void load(agentId, userId, sessionId, nextPage, nextSize);
          },
        }}
        scroll={{ x: 1560 }}
        onRow={(row) => ({ onClick: () => openDetail(row.id), style: { cursor: "pointer" } })}
        columns={[
          { title: "标题", dataIndex: "title", render: (value, row) => value || row.id.slice(0, 8) },
          {
            title: "会话 ID",
            dataIndex: "id",
            width: 190,
            render: (value: string) => <CopyableId value={value} />,
          },
          {
            title: "用户 ID",
            dataIndex: "user_id",
            width: 190,
            render: (value: string | null) => <CopyableId value={value} />,
          },
          { title: "Agent", dataIndex: "agent_name", width: 180 },
          { title: "场景", dataIndex: "scenario_name", width: 160, render: (value) => value || "-" },
          {
            title: "任务",
            dataIndex: "state_goal",
            width: 230,
            render: (value: string, row) => {
              if (!value) return <Typography.Text type="secondary">-</Typography.Text>;
              const meta = (row.state_status && STATE_STATUS[row.state_status]) || STATE_STATUS.active;
              return (
                <Tooltip title={value}>
                  <Space size={6}>
                    <Tag color={meta.color}>{meta.label}</Tag>
                    <span className="cell-ellipsis" style={{ maxWidth: 130 }}>
                      {value}
                    </span>
                  </Space>
                </Tooltip>
              );
            },
          },
          {
            title: "会话状态",
            dataIndex: "status",
            width: 110,
            render: (_, row) => {
              const meta = sessionStatusMeta(row);
              const tag = <Tag color={meta.color}>{meta.label}</Tag>;
              return meta.hint ? <Tooltip title={meta.hint}>{tag}</Tooltip> : tag;
            },
          },
          {
            title: "消息",
            dataIndex: "message_count",
            width: 80,
            render: (value: number) => <Tag>{value || 0}</Tag>,
          },
          {
            title: "最近活动",
            dataIndex: "last_message_at",
            width: 180,
            render: (value: string | null) =>
              value ? formatTime(value) : "-",
          },
          {
            title: "操作",
            width: 150,
            render: (_, row) => (
              <Space size={0}>
                <Button
                  type="link"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={(event) => {
                    event.stopPropagation();
                    openDetail(row.id);
                  }}
                >
                  详情
                </Button>
                <Can anyOf={[P.SESSION_MANAGE]}>
                  <Popconfirm
                    title="删除该会话及消息？"
                    onConfirm={(event) => {
                      event?.stopPropagation();
                      void remove(row.id);
                    }}
                  >
                    <Button
                      type="link"
                      size="small"
                      danger
                      onClick={(event) => event.stopPropagation()}
                    >
                      删除
                    </Button>
                  </Popconfirm>
                </Can>
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
}