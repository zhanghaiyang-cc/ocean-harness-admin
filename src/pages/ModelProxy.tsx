import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { api, getErrorMessage } from "../api";
import type {
  ApiKeyUsageStatus,
  LlmProvider,
  RequestUsage,
  UsageBreakdownItem,
  UsageBucket,
  UsageSummary,
} from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { TokenTrendChart } from "../components/TokenTrendChart";
import { BudgetPanel } from "../components/BudgetPanel";
import { formatBudgetAmount, formatMoney, formatTime, formatTokens } from "../utils/format";

const { RangePicker } = DatePicker;
const PAGE_SIZE = 5;

const DIMENSIONS = [
  { key: "model", label: "按模型", first: "模型（Ocean标识）" },
  { key: "api_key", label: "按 API Key", first: "API Key" },
];

const ACTION_LABEL: Record<string, { label: string; color: string }> = {
  openai_embeddings: { label: "向量", color: "cyan" },
  openai_chat: { label: "OpenAI", color: "geekblue" },
  anthropic_messages: { label: "Anthropic", color: "magenta" },
};

function durationText(ms: number) {
  if (!ms) return "-";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function ModelProxyPage() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(29, "day"),
    dayjs(),
  ]);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [buckets, setBuckets] = useState<UsageBucket[]>([]);
  const [breakdowns, setBreakdowns] = useState<Record<string, UsageBreakdownItem[]>>({});
  const [dimension, setDimension] = useState("model");
  const [providerKey, setProviderKey] = useState("");
  const [apiKeyId, setApiKeyId] = useState("");
  const [providerOptions, setProviderOptions] = useState<LlmProvider[]>([]);
  const [apiKeyOptions, setApiKeyOptions] = useState<ApiKeyUsageStatus[]>([]);
  const [requests, setRequests] = useState<RequestUsage[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [budgetRefreshKey, setBudgetRefreshKey] = useState(0);
  const [selectedDay, setSelectedDay] = useState<{ paramsKey: string; bucket: string } | null>(null);

  const params = useMemo(
    () => ({
      start: range[0].format("YYYY-MM-DD"),
      end: range[1].format("YYYY-MM-DD"),
      provider_key: providerKey,
      api_key_id: apiKeyId,
    }),
    [range, providerKey, apiKeyId],
  );
  const paramsKey = `${params.start}|${params.end}|${params.provider_key}|${params.api_key_id}`;

  const activeDay = selectedDay && selectedDay.paramsKey === paramsKey ? selectedDay.bucket : null;
  const detailParams = useMemo(
    () => (activeDay ? { ...params, start: activeDay, end: activeDay } : params),
    [params, activeDay],
  );
  const detailKey = `${detailParams.start}|${detailParams.end}|${detailParams.provider_key}|${detailParams.api_key_id}`;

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

  const loadSummary = async () => {
    setLoading(true);
    try {
      const [summaryResult, seriesResult] = await Promise.all([
        api.relayUsage.summary(params),
        api.relayUsage.timeseries(params),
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
      const result = await api.relayUsage.breakdown({ ...detailParams, dimension: dim, limit: 20 });
      setBreakdowns((prev) => ({ ...prev, [cacheKey]: result.items }));
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const loadRequests = async (targetPage = page) => {
    try {
      const result = await api.relayUsage.requests({
        ...detailParams,
        offset: (targetPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      setRequests(result.items);
      setTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        const [providerResult, keyResult] = await Promise.all([
          api.llm.providers.list(),
          api.usage.apiKeyStatus(),
        ]);
        setProviderOptions(providerResult.items.filter((item) => item.relay_enabled));
        setApiKeyOptions(keyResult.items);
      } catch (error) {
        message.error(getErrorMessage(error));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSelectedDay(null);
    void loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);

  useEffect(() => {
    void loadRequests(1);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailKey]);

  useEffect(() => {
    void loadBreakdown(dimension);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailKey, dimension]);

  const applyQuickRange = (kind: "today" | "week" | "month" | "last30") => {
    const today = dayjs();
    if (kind === "today") setRange([today, today]);
    if (kind === "week") setRange([today.subtract(6, "day"), today]);
    if (kind === "month") setRange([today.startOf("month"), today]);
    if (kind === "last30") setRange([today.subtract(29, "day"), today]);
    setPage(1);
  };

  const totals = summary?.totals;
  const activeBucket = activeDay
    ? buckets.find((item) => item.bucket === activeDay) || null
    : null;
  const displayTotals = activeBucket
    ? {
        requests: activeBucket.requests,
        total_tokens: activeBucket.total_tokens,
        input_tokens: activeBucket.input_tokens,
        output_tokens: activeBucket.output_tokens,
        amount: activeBucket.amount,
      }
    : totals;

  const breakdownTable = (dim: string) => {
    const items = breakdowns[`${detailKey}::${dim}`] || [];
    const current = DIMENSIONS.find((item) => item.key === dim);
    return (
      <Table<UsageBreakdownItem>
        rowKey="key"
        size="middle"
        dataSource={items}
        pagination={false}
        locale={{ emptyText: activeDay ? "该日没有转发用量" : "该区间没有转发用量" }}
        scroll={{ x: 860 }}
        columns={[
          {
            title: current?.first || dim,
            dataIndex: "label",
            width: 240,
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
            render: (_, row) =>
              `${formatTokens(row.input_tokens)} / ${formatTokens(row.output_tokens)}`,
          },
          {
            title: "总 Token",
            dataIndex: "total_tokens",
            width: 120,
            render: (value: number) => formatTokens(value),
          },
          {
            title: "费用",
            dataIndex: "amount",
            width: 120,
            render: (value: number) => formatMoney(value),
          },
        ]}
      />
    );
  };

  return (
    <div>
      <PageHeader
        title="转发统计"
        subtitle="通过后台 API Key 调用 /v1 转发接口产生的用量；模型筛选口径为 pipeline=model_proxy"
        extra={
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => {
              void loadSummary();
              void loadBreakdown(dimension);
              void loadRequests();
              setBudgetRefreshKey((key) => key + 1);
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
            showSearch
            optionFilterProp="label"
            style={{ width: 220 }}
            placeholder="全部模型"
            value={providerKey || undefined}
            onChange={(value) => setProviderKey(value || "")}
            options={providerOptions.map((item) => ({
              value: item.provider_key,
              label: item.display_name || item.model_name || item.provider_key,
            }))}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 220 }}
            placeholder="全部 API Key"
            value={apiKeyId || undefined}
            onChange={(value) => setApiKeyId(value || "")}
            options={apiKeyOptions.map((item) => ({
              value: item.api_key_id,
              label: `${item.name || "未命名"}（${item.key_prefix}…）`,
            }))}
          />
        </Space>
      </Card>

      {summary?.budget_alerts?.length ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="转发预算已超限"
          description={
            <Space direction="vertical" size={2}>
              {summary.budget_alerts.map((item) => (
                <span key={`${item.budget_id}-${item.period_key}`}>
                  #{item.budget_id} · {item.period_key}：已用 {formatBudgetAmount(item.metric, item.used)} / 上限{" "}
                  {formatBudgetAmount(item.metric, item.limit)}（{Math.round(item.ratio * 100)}%）
                </span>
              ))}
            </Space>
          }
        />
      ) : null}

      <Card className="section-card" style={{ marginBottom: 16 }}>
        {activeDay ? (
          <Space size={8} style={{ marginBottom: 8 }}>
            <Tag color="blue">{activeDay} 单日</Tag>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              指标卡已切换为当日数据
            </Typography.Text>
          </Space>
        ) : null}
        <Row gutter={24}>
          <Col xs={12} md={6}>
            <Statistic title="请求数" value={displayTotals?.requests || 0} />
          </Col>
          <Col xs={12} md={6}>
            <Statistic
              title="总 Token"
              value={formatTokens(displayTotals?.total_tokens || 0)}
            />
          </Col>
          <Col xs={12} md={6}>
            <Statistic
              title="输入 / 输出"
              value={`${formatTokens(displayTotals?.input_tokens || 0)} / ${formatTokens(displayTotals?.output_tokens || 0)}`}
            />
          </Col>
          <Col xs={12} md={6}>
            <Statistic title="费用" value={formatMoney(displayTotals?.amount || 0)} />
          </Col>
        </Row>
      </Card>

      <Card className="section-card" style={{ marginBottom: 16 }}>
        <Space size={8}>
          <Typography.Text strong>按日趋势</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            悬停高亮，点击柱子查看当日指标与明细，点击图表外区域恢复区间
          </Typography.Text>
        </Space>
        <div style={{ marginTop: 12 }}>
          <TokenTrendChart
            items={buckets}
            height={240}
            selectedBucket={activeDay}
            onSelect={handleSelectDay}
          />
        </div>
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
          items={DIMENSIONS.map((item) => ({
            key: item.key,
            label: item.label,
            children: breakdownTable(item.key),
          }))}
        />
      </Card>

      <Card className="section-card">
        <Space size={8}>
          <Typography.Text strong>最近请求</Typography.Text>
          {activeDay ? <Tag color="blue">{activeDay} 单日</Tag> : null}
        </Space>
        <Table<RequestUsage>
          rowKey="request_id"
          size="middle"
          style={{ marginTop: 12 }}
          dataSource={requests}
          loading={loading}
          locale={{ emptyText: activeDay ? "该日没有转发请求" : "该区间没有转发请求" }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            onChange: (nextPage) => {
              setPage(nextPage);
              void loadRequests(nextPage);
            },
          }}
          columns={[
            {
              title: "时间",
              dataIndex: "started_at",
              width: 170,
              render: (value: string) => formatTime(value),
            },
            {
              title: "协议",
              dataIndex: "action",
              width: 110,
              render: (value: string) => {
                const meta = ACTION_LABEL[value] || {
                  label: value || "-",
                  color: "default",
                };
                return <Tag color={meta.color}>{meta.label}</Tag>;
              },
            },
            {
              title: "状态",
              dataIndex: "status",
              width: 90,
              render: (value: string) =>
                value === "ok" ? (
                  <Tag color="success">成功</Tag>
                ) : (
                  <Tag color="error">{value || "失败"}</Tag>
                ),
            },
            {
              title: "输入 / 输出",
              width: 180,
              render: (_, row) =>
                `${formatTokens(row.input_tokens)} / ${formatTokens(row.output_tokens)}`,
            },
            {
              title: "总 Token",
              dataIndex: "total_tokens",
              width: 120,
              render: (value: number) => formatTokens(value),
            },
            {
              title: "耗时",
              dataIndex: "duration_ms",
              width: 100,
              render: (value: number) => durationText(value),
            },
            {
              title: "费用",
              dataIndex: "amount",
              width: 110,
              render: (value: number) => formatMoney(value),
            },
          ]}
        />
      </Card>

      <BudgetPanel kind="relay" refreshKey={budgetRefreshKey} />
    </div>
  );
}
