import { useEffect, useState } from "react";
import { Button, Card, Col, Row, Space, Table, Tag, Typography, message } from "antd";
import {
  ApiOutlined,
  ApartmentOutlined,
  ArrowRightOutlined,
  BookOutlined,
  CommentOutlined,
  DeploymentUnitOutlined,
  MessageOutlined,
  PlusOutlined,
  RobotOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { Link, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { ChatSession, DashboardSummary } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { formatMoney, formatTime, formatTokens } from "../utils/format";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const STATS = [
  { key: "agents", label: "Agents", hint: "助手容器", color: "#1677ff", bg: "#e8f2ff", icon: <RobotOutlined /> },
  { key: "scenarios", label: "场景", hint: "装配单元", color: "#0891b2", bg: "#e0f7fa", icon: <ApartmentOutlined /> },
  { key: "tools", label: "注册工具", hint: "MCP 能力", color: "#7c3aed", bg: "#f1e9ff", icon: <ApiOutlined /> },
  { key: "plugins", label: "管道插件", hint: "已注册插件", color: "#d97706", bg: "#fff4e0", icon: <DeploymentUnitOutlined /> },
  { key: "apps", label: "场景应用", hint: "规则 + 工具", color: "#059669", bg: "#e7f8f1", icon: <BookOutlined /> },
  { key: "sessions", label: "会话", hint: "调试记录", color: "#db2777", bg: "#fdebf4", icon: <MessageOutlined /> },
  { key: "messages", label: "消息", hint: "往来条数", color: "#4f46e5", bg: "#ecebff", icon: <CommentOutlined /> },
  { key: "pipeline_runs", label: "管道运行", hint: "trace 样本", color: "#ea580c", bg: "#ffefe5", icon: <ThunderboltOutlined /> },
] as const;

const FLOW = ["建 Agent", "建场景", "装配管道插件", "绑工具技能", "对话验证"];

export function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { can } = useAuth();
  const visibleStats = STATS.filter((item) => {
    if (item.key === "agents" || item.key === "scenarios") return can(P.AGENT_VIEW);
    if (item.key === "tools") return can(P.MCP_VIEW);
    if (item.key === "plugins") return can(P.PLUGIN_VIEW);
    if (item.key === "apps") return can(P.APP_VIEW);
    return can(P.SESSION_VIEW);
  });

  const load = async () => {
    setLoading(true);
    try {
      setSummary(await api.dashboard.summary());
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <PageHeader
        title="概览"
        subtitle="装配式 Agent 控制台：Agent = 业务 + 工具 + 技能 + 插件"
        extra={
          <Button onClick={() => void load()} loading={loading}>
            刷新数据
          </Button>
        }
      />

      <section className="hero-card">
        <div className="hero-content">
          <div className="hero-title">以海赋智，以缰束流。</div>
          <div className="hero-sub">
            Vast as the sea in intelligence, firm as a harness in execution.
          </div>
        </div>
        <div className="hero-actions">
          {can(P.AGENT_MANAGE) ? (
            <Button icon={<PlusOutlined />} onClick={() => navigate("/agents")}>
              新建 Agent
            </Button>
          ) : null}
          {can(P.CHAT_DEBUG) ? (
            <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => navigate("/chat")}>
              去对话调试
            </Button>
          ) : null}
        </div>
      </section>

      {can(P.USAGE_VIEW) ? (
        <Card
          className="section-card"
          title="Token 概览"
          loading={loading}
          extra={<Link to="/usage">查看统计</Link>}
          style={{ marginBottom: 20 }}
        >
        <Row gutter={[16, 16]}>
          {[
            { label: "今日 Token", value: formatTokens(summary?.today_tokens) },
            { label: "本月 Token", value: formatTokens(summary?.month_tokens) },
            { label: "本月金额（估算）", value: formatMoney(summary?.month_amount) },
            {
              label: "预算告警",
              value: summary?.budget_alerts ? `${summary.budget_alerts} 条` : "无",
            },
          ].map((item) => (
            <Col key={item.label} xs={12} md={6}>
              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>{item.label}</div>
                <div style={{ fontSize: 22, fontWeight: 600, marginTop: 4 }}>{item.value}</div>
              </div>
            </Col>
          ))}
        </Row>
        </Card>
      ) : null}

      <Row gutter={[16, 16]} className="stat-grid">
        {visibleStats.map((item) => (
          <Col key={item.key} xs={12} sm={12} md={8} xl={6}>
            <Card className="stat-card" loading={loading} bodyStyle={{ padding: 18 }}>
              <div className="stat-top">
                <div className="stat-value">{summary?.[item.key] ?? 0}</div>
                <div className="stat-icon" style={{ color: item.color, background: item.bg }}>
                  {item.icon}
                </div>
              </div>
              <div>
                <div className="stat-label">{item.label}</div>
                <div className="stat-hint">{item.hint}</div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {can(P.SESSION_VIEW) ? (
        <Card
          className="section-card"
          title="最近会话"
          extra={<Link to="/sessions">全部会话</Link>}
          style={{ marginBottom: 20 }}
        >
        <Table<ChatSession>
          rowKey="id"
          loading={loading}
          dataSource={summary?.recent_sessions || []}
          pagination={false}
          size="middle"
          scroll={{ x: 760 }}
          locale={{ emptyText: "还没有会话，去对话调试发第一条消息" }}
          columns={[
            {
              title: "标题",
              dataIndex: "title",
              render: (value: string, row) => (
                <Link to={`/sessions/${row.id}`}>{value || row.id.slice(0, 8)}</Link>
              ),
            },
            { title: "Agent", dataIndex: "agent_name", width: 180 },
            {
              title: "场景",
              dataIndex: "scenario_name",
              width: 160,
              render: (value) => value || <Typography.Text type="secondary">-</Typography.Text>,
            },
            {
              title: "消息",
              dataIndex: "message_count",
              width: 90,
              render: (value: number) => <Tag color="blue">{value || 0}</Tag>,
            },
            {
              title: "最近活动",
              dataIndex: "last_message_at",
              width: 180,
              render: (value: string | null) => (value ? formatTime(value, "YYYY-MM-DD HH:mm") : "-"),
            },
          ]}
        />
        </Card>
      ) : null}

      {can(P.AGENT_VIEW) || can(P.KNOWLEDGE_VIEW) || can(P.CHAT_DEBUG) ? (
        <Card className="section-card" title="快速开始">
        <div className="pipeline-strip">
          {FLOW.map((label, index) => (
            <Space key={label} size={8} align="center">
              {index > 0 ? <span className="flow-arrow">→</span> : null}
              <span className="flow-step">
                <b>{index + 1}</b>
                {label}
              </span>
            </Space>
          ))}
        </div>
        <Typography.Paragraph type="secondary" style={{ margin: "14px 0 0" }}>
          仅需 5 步，快速搭建你的专属 Agent。
        </Typography.Paragraph>
        </Card>
      ) : null}
    </div>
  );
}
