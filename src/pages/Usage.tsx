import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { api, getErrorMessage } from "../api";
import { useAuth } from "../auth/AuthContext";
import type {
  ApiKeyUsageStatus,
  RequestUsage,
  UsageBreakdownItem,
  UsageBucket,
  UsageEvent,
  UsageSummary,
} from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { BudgetPanel } from "../components/BudgetPanel";
import { TokenTrendChart } from "../components/TokenTrendChart";
import { formatBudgetAmount, formatMoney, formatTime, formatTokens } from "../utils/format";

const { RangePicker } = DatePicker;

const DIMENSIONS = [
  { key: "agent", label: "Agent", first: "Agent" },
  { key: "scenario", label: "场景", first: "场景" },
  { key: "call_point", label: "调用点", first: "调用点" },
  { key: "model", label: "模型", first: "模型" },
  { key: "user", label: "用户", first: "用户" },
];

const API_KEY_DIMENSION = { key: "api_key", label: "API Key", first: "API Key" };

const SCOPE_LABEL: Record<string, string> = {
  global: "全局",
  agent: "Agent",
  scenario: "场景",
  relay: "模型转发",
};

export function UsagePage() {
  const { isSuperuser } = useAuth();
  const [range, setRange] = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(29, "day"),
    dayjs(),
  ]);
  const [agentId, setAgentId] = useState("");
  const [scenarioId, setScenarioId] = useState("");
  const [apiKeyId, setApiKeyId] = useState("");
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [scenarios, setScenarios] = useState<{ id: string; name: string }[]>([]);
  const [apiKeyOptions, setApiKeyOptions] = useState<ApiKeyUsageStatus[]>([]);

  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [buckets, setBuckets] = useState<UsageBucket[]>([]);
  const [loading, setLoading] = useState(true);

  const [dimension, setDimension] = useState("agent");
  const [breakdowns, setBreakdowns] = useState<Record<string, UsageBreakdownItem[]>>({});

  const [requests, setRequests] = useState<RequestUsage[]>([]);
  const [requestTotal, setRequestTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [eventMap, setEventMap] = useState<Record<string, UsageEvent[]>>({});
  const [selectedDay, setSelectedDay] = useState<{ paramsKey: string; bucket: string } | null>(null);


  const params = useMemo(
    () => ({
      start: range[0].format("YYYY-MM-DD"),
      end: range[1].format("YYYY-MM-DD"),
      agent_id: agentId,
      scenario_id: scenarioId,
      api_key_id: apiKeyId,
    }),
    [range, agentId, scenarioId, apiKeyId],
  );
  const paramsKey = `${params.start}|${params.end}|${params.agent_id}|${params.scenario_id}|${params.api_key_id}`;

  const activeDay = selectedDay && selectedDay.paramsKey === paramsKey ? selectedDay.bucket : null;
  const detailParams = useMemo(
    () => (activeDay ? { ...params, start: activeDay, end: activeDay } : params),
    [params, activeDay],
  );
  const detailKey = `${detailParams.start}|${detailParams.end}|${detailParams.agent_id}|${detailParams.scenario_id}|${detailParams.api_key_id}`;

  const handleSelectDay = (bucket: string | null) => {
    if (!bucket) {
      if (!activeDay) return;
      setSelectedDay(null);
      setPage(1);
      return;
    }
    setSelectedDay(activeDay === bucket ? null : { paramsKey, bucket });
    setPage(1);
  };

  const dimensions = useMemo(
    () => (isSuperuser ? [...DIMENSIONS, API_KEY_DIMENSION] : DIMENSIONS),
    [isSuperuser],
  );

  const loadSummary = async () => {
    setLoading(true);
    try {
      const [summaryResult, seriesResult] = await Promise.all([
        api.usage.summary(params),
        api.usage.timeseries(params),
      ]);
      setSummary(summaryResult);
      setBuckets(seriesResult.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const loadBreakdown = async (dim: string) => {
    const cacheKey = `${detailKey}::${dim}`;
    try {
      const result = await api.usage.breakdown({ ...detailParams, dimension: dim, limit: 20 });
      setBreakdowns((prev) => ({ ...prev, [cacheKey]: result.items }));
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const loadRequests = async (targetPage = page) => {
    try {
      const result = await api.usage.requests({
        ...detailParams,
        offset: (targetPage - 1) * pageSize,
        limit: pageSize,
      });
      setRequests(result.items);
      setRequestTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  useEffect(() => {
    if (!isSuperuser) return;
    void (async () => {
      try {
        const result = await api.usage.apiKeyStatus();
        setApiKeyOptions(result.items);
      } catch (error) {
        message.error(getErrorMessage(error));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperuser]);

  useEffect(() => {
    void (async () => {
      try {
        const [agentResult, scenarioResult] = await Promise.all([
          api.usage.breakdown({
            start: params.start,
            end: params.end,
            dimension: "agent",
            limit: 100,
          }),
          api.usage.breakdown({
            start: params.start,
            end: params.end,
            dimension: "scenario",
            limit: 100,
          }),
        ]);
        setAgents(
          agentResult.items.map((item) => ({ id: item.key, name: item.label || item.key })),
        );
        setScenarios(
          scenarioResult.items.map((item) => ({
            id: item.key,
            name: item.label || item.key,
          })),
        );
      } catch (error) {
        message.error(getErrorMessage(error));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);

  useEffect(() => {
    setSelectedDay(null);
    void loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);

  useEffect(() => {
    void loadBreakdown(dimension);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailKey, dimension]);

  useEffect(() => {
    void loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailKey, page]);

  const applyQuickRange = (kind: "today" | "week" | "month" | "last30") => {
    const today = dayjs();
    if (kind === "today") setRange([today, today]);
    if (kind === "week") setRange([today.subtract(6, "day"), today]);
    if (kind === "month") setRange([today.startOf("month"), today]);
    if (kind === "last30") setRange([today.subtract(29, "day"), today]);
    setPage(1);
  };

  const loadEvents = async (requestId: string) => {
    if (eventMap[requestId]) return;
    try {
      const result = await api.usage.requestDetail(requestId);
      setEventMap((prev) => ({ ...prev, [requestId]: result.events }));
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const totals = summary?.totals;
  const activeBucket = activeDay
    ? buckets.find((item) => item.bucket === activeDay) || null
    : null;
  const displayTotals = activeBucket
    ? {
        total_tokens: activeBucket.total_tokens,
        input_tokens: activeBucket.input_tokens,
        output_tokens: activeBucket.output_tokens,
        requests: activeBucket.requests,
        amount: activeBucket.amount,
        currency: totals?.currency || "CNY",
      }
    : totals;
  const avgTokensPerRequest =
    displayTotals && displayTotals.requests > 0
      ? Math.round(displayTotals.total_tokens / displayTotals.requests)
      : null;

  const metricCards = [
    { label: "总 Token", value: formatTokens(displayTotals?.total_tokens), hint: "输入 + 输出" },
    { label: "输入 Token", value: formatTokens(displayTotals?.input_tokens), hint: "prompt" },
    { label: "输出 Token", value: formatTokens(displayTotals?.output_tokens), hint: "completion" },
    { label: "请求数", value: formatTokens(displayTotals?.requests), hint: "成功请求" },
    {
      label: "平均每请求 Token",
      value: avgTokensPerRequest == null ? "-" : formatTokens(avgTokensPerRequest),
      hint: "总 Token ÷ 请求数",
    },
    {
      label: "估算金额",
      value: formatMoney(displayTotals?.amount),
      hint: displayTotals?.currency || "CNY",
    },
  ];

  const breakdownTable = (dim: string) => {
    const items = breakdowns[`${detailKey}::${dim}`] || [];
    const current = dimensions.find((item) => item.key === dim);
    return (
      <Table<UsageBreakdownItem>
        rowKey="key"
        size="middle"
        dataSource={items}
        pagination={false}
        locale={{ emptyText: activeDay ? "该日没有用量数据" : "该区间没有用量数据" }}
        scroll={{ x: 860 }}
        columns={[
          {
            title: current?.first || dim,
            dataIndex: "label",
            width: 220,
            render: (value: string, row) => (
              <div>
                <div>{value || row.key || "-"}</div>
                {value && value !== row.key ? <div className="cell-sub mono">{row.key}</div> : null}
              </div>
            ),
          },
          { title: "请求", dataIndex: "requests", width: 80, render: (v: number) => formatTokens(v) },
          { title: "调用", dataIndex: "llm_calls", width: 80, render: (v: number) => formatTokens(v) },
          {
            title: "输入 / 输出",
            width: 160,
            render: (_, row) => `${formatTokens(row.input_tokens)} / ${formatTokens(row.output_tokens)}`,
          },
          { title: "总 Token", dataIndex: "total_tokens", width: 120, render: (v: number) => formatTokens(v) },
          { title: "金额", dataIndex: "amount", width: 120, render: (v: number) => formatMoney(v) },
          {
            title: "占比",
            dataIndex: "share",
            width: 160,
            render: (value: number) => (
              <Progress percent={Math.round((value || 0) * 1000) / 10} size="small" />
            ),
          },
        ]}
      />
    );
  };

  return (
    <div>
      <PageHeader
        title="Agent 统计"
        subtitle="按请求采集 Agent 链路的 LLM 用量（不含模型转发），按模型单价快照估算金额（CNY）"
        extra={
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              void loadSummary();
              void loadBreakdown(dimension);
              void loadRequests();
            }}
          >
            刷新
          </Button>
        }
      />

      <Card className="section-card" style={{ marginBottom: 16 }}>
        <Space wrap size={12}>
          <RangePicker
            value={range}
            allowClear={false}
            onChange={(value) => {
              if (value && value[0] && value[1]) {
                setRange([value[0], value[1]]);
                setPage(1);
              }
            }}
          />
          <Space size={4}>
            <Button size="small" onClick={() => applyQuickRange("today")}>
              今天
            </Button>
            <Button size="small" onClick={() => applyQuickRange("week")}>
              近 7 天
            </Button>
            <Button size="small" onClick={() => applyQuickRange("last30")}>
              近 30 天
            </Button>
            <Button size="small" onClick={() => applyQuickRange("month")}>
              本月
            </Button>
          </Space>
          <Select
            allowClear
            style={{ width: 200 }}
            placeholder="全部 Agent"
            value={agentId || undefined}
            onChange={(value) => {
              setAgentId(value || "");
              setPage(1);
            }}
            options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
          />
          <Select
            allowClear
            style={{ width: 240 }}
            placeholder="全部场景"
            value={scenarioId || undefined}
            onChange={(value) => {
              setScenarioId(value || "");
              setPage(1);
            }}
            options={scenarios.map((scenario) => ({
              value: scenario.id,
              label: scenario.name,
            }))}
          />
          {isSuperuser ? (
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              style={{ width: 240 }}
              placeholder="全部 API Key"
              value={apiKeyId || undefined}
              onChange={(value) => {
                setApiKeyId(value || "");
                setPage(1);
              }}
              options={apiKeyOptions.map((item) => ({
                value: item.api_key_id,
                label: `${item.name || "未命名"}（${item.key_prefix}…）`,
              }))}
            />
          ) : null}
        </Space>
      </Card>

      {summary?.budget_alerts?.length ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="预算已超限"
          description={
            <Space direction="vertical" size={2}>
              {summary.budget_alerts.map((item) => (
                <span key={`${item.budget_id}-${item.period_key}`}>
                  #{item.budget_id} {SCOPE_LABEL[item.scope] || item.scope} · {item.period_key}：已用{" "}
                  {formatBudgetAmount(item.metric, item.used)} / 上限 {formatBudgetAmount(item.metric, item.limit)}（{Math.round(item.ratio * 100)}%）
                </span>
              ))}
            </Space>
          }
        />
      ) : null}

      {activeDay ? (
        <Space size={8} style={{ marginBottom: 8 }}>
          <Tag color="blue">{activeDay} 单日</Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            指标卡已切换为当日数据
          </Typography.Text>
        </Space>
      ) : null}

      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {metricCards.map((item) => (
          <Col key={item.label} xs={12} sm={8} xl={4}>
            <Card className="stat-card" bodyStyle={{ padding: 16 }} loading={loading}>
              <div style={{ color: "#64748b", fontSize: 12 }}>{item.label}</div>
              <div style={{ fontSize: 22, fontWeight: 600, margin: "6px 0 2px" }}>{item.value}</div>
              <div style={{ color: "#94a3b8", fontSize: 12 }}>{item.hint}</div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card
        className="section-card"
        title="Token 趋势"
        style={{ marginBottom: 16 }}
        extra={
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            悬停高亮，点击柱子查看当日指标与明细，点击图表外区域恢复区间
          </Typography.Text>
        }
      >
        <TokenTrendChart
          items={buckets}
          height={240}
          selectedBucket={activeDay}
          onSelect={handleSelectDay}
        />
      </Card>

      <Card
        className="section-card"
        title="用量排行"
        style={{ marginBottom: 16 }}
        extra={activeDay ? <Tag color="blue">{activeDay} 单日</Tag> : null}
      >
        <Tabs
          activeKey={dimension}
          onChange={(key) => setDimension(key)}
          items={dimensions.map((item) => ({
            key: item.key,
            label: item.label,
            children: breakdownTable(item.key),
          }))}
        />
      </Card>

      <Card
        className="section-card"
        title="请求明细"
        style={{ marginBottom: 16 }}
        extra={activeDay ? <Tag color="blue">{activeDay} 单日</Tag> : null}
      >
        <Table<RequestUsage>
          rowKey="request_id"
          size="middle"
          loading={loading}
          dataSource={requests}
          scroll={{ x: 1000 }}
          locale={{ emptyText: activeDay ? "该日没有请求记录" : "该区间没有请求记录" }}
          pagination={{
            current: page,
            pageSize,
            total: requestTotal,
            showSizeChanger: false,
            onChange: (next) => setPage(next),
          }}
          expandable={{
            onExpand: (expanded, row) => {
              if (expanded) void loadEvents(row.request_id);
            },
            expandedRowRender: (row) => {
              const events = eventMap[row.request_id];
              if (!events) {
                return <Typography.Text type="secondary">加载中…</Typography.Text>;
              }
              return (
                <Table<UsageEvent>
                  rowKey={(event) => `${event.occurred_at}-${event.call_point}-${event.model_name}`}
                  size="small"
                  pagination={false}
                  dataSource={events}
                  columns={[
                    { title: "调用点", dataIndex: "call_point", width: 150 },
                    {
                      title: "模型",
                      width: 220,
                      render: (_, event) => `${event.provider_key}/${event.model_name}`,
                    },
                    {
                      title: "输入 / 输出",
                      width: 140,
                      render: (_, event) =>
                        `${formatTokens(event.input_tokens)} / ${formatTokens(event.output_tokens)}`,
                    },
                    { title: "金额", dataIndex: "amount", width: 110, render: (v: number) => formatMoney(v) },
                    { title: "耗时", dataIndex: "latency_ms", width: 90, render: (v: number) => `${v}ms` },
                    {
                      title: "标记",
                      render: (_, event) => (
                        <Space size={2} wrap>
                          {event.via_fallback ? <Tag color="orange">fallback</Tag> : null}
                          {event.usage_missing ? <Tag color="red">缺失 usage</Tag> : null}
                          {event.stream ? <Tag>stream</Tag> : null}
                          {event.status !== "ok" ? <Tag color="red">{event.status}</Tag> : null}
                        </Space>
                      ),
                    },
                  ]}
                />
              );
            },
          }}
          columns={[
            {
              title: "请求",
              dataIndex: "request_id",
              width: 150,
              render: (value: string) => <CopyableId value={value} head={10} tail={6} />,
            },
            { title: "Agent", dataIndex: "agent_name", width: 140, render: (v: string) => v || "-" },
            { title: "场景", dataIndex: "scenario_name", width: 140, render: (v: string) => v || "-" },
            ...(isSuperuser
              ? [
                  {
                    title: "API Key",
                    dataIndex: "api_key_id",
                    width: 160,
                    render: (value: string) => {
                      const key = apiKeyOptions.find((item) => item.api_key_id === value);
                      return key ? key.name || key.key_prefix : value || "-";
                    },
                  },
                ]
              : []),
            {
              title: "状态",
              dataIndex: "status",
              width: 80,
              render: (value: string) => (
                <Tag color={value === "ok" ? "success" : "error"}>{value}</Tag>
              ),
            },
            { title: "调用", dataIndex: "llm_calls", width: 70 },
            { title: "Token", dataIndex: "total_tokens", width: 110, render: (v: number) => formatTokens(v) },
            { title: "金额", dataIndex: "amount", width: 110, render: (v: number) => formatMoney(v) },
            { title: "耗时", dataIndex: "duration_ms", width: 90, render: (v: number) => `${v}ms` },
            {
              title: "时间",
              dataIndex: "started_at",
              width: 170,
              render: (value: string) => formatTime(value),
            },
          ]}
        />
      </Card>

      <BudgetPanel kind="agent" agents={agents} scenarios={scenarios} />
    </div>
  );
}
