import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  DatePicker,
  Descriptions,
  Divider,
  Drawer,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { CopyableId } from "../components/CopyableId";
import { BranchesOutlined, ReloadOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { TraceScore, TraceScoreSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { PageHeader } from "../components/PageHeader";
import { formatTime } from "../utils/format";
import { formatDuration } from "../utils/trace";

const { RangePicker } = DatePicker;

const FILTERS_STORAGE_KEY = "trace-scores:filters";

type SavedFilters = {
  start: string;
  end: string;
  status: string;
  minScore: number | null;
  maxScore: number | null;
  keyword: string;
  page: number;
  pageSize: number;
};

function readSavedFilters(): Partial<SavedFilters> {
  try {
    const raw = window.sessionStorage.getItem(FILTERS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<SavedFilters>) : {};
  } catch {
    return {};
  }
}

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "ok", label: "通过" },
  { value: "failed", label: "失败" },
  { value: "timeout", label: "超时" },
  { value: "replan_exhausted", label: "重规划耗尽" },
  { value: "manual", label: "转人工" },
];

const STATUS_META: Record<string, { color: string; label: string }> = {
  ok: { color: "green", label: "通过" },
  failed: { color: "red", label: "失败" },
  timeout: { color: "orange", label: "超时" },
  replan_exhausted: { color: "volcano", label: "重规划耗尽" },
  manual: { color: "blue", label: "转人工" },
};

function statusMeta(status: string) {
  return STATUS_META[status] || { color: "default", label: status || "-" };
}

function scoreColor(score: number): string {
  if (score >= 80) return "#389e0d";
  if (score >= 60) return "#d48806";
  return "#cf1322";
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <Space direction="vertical" size={0}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {label}
      </Typography.Text>
      <Typography.Text style={{ fontSize: 20, fontWeight: 600 }}>{value}</Typography.Text>
    </Space>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  const empty =
    value === null ||
    value === undefined ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" && !Array.isArray(value) && Object.keys(value || {}).length === 0);
  return (
    <div>
      <Typography.Text strong>{title}</Typography.Text>
      <pre
        style={{
          marginTop: 8,
          marginBottom: 0,
          padding: 12,
          borderRadius: 8,
          background: "rgba(0, 0, 0, 0.04)",
          fontSize: 12,
          lineHeight: 1.6,
          maxHeight: 260,
          overflow: "auto",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {empty ? "（无）" : JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

export function TraceScoresPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canViewTrace = can(P.SESSION_VIEW) || can(P.CHAT_DEBUG);
  const [saved] = useState(readSavedFilters);
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() =>
    saved.start && saved.end
      ? [dayjs(saved.start), dayjs(saved.end)]
      : [dayjs().subtract(29, "day"), dayjs()],
  );
  const [status, setStatus] = useState(saved.status || "");
  const [minScore, setMinScore] = useState<number | null>(saved.minScore ?? null);
  const [maxScore, setMaxScore] = useState<number | null>(saved.maxScore ?? null);
  const [keyword, setKeyword] = useState(saved.keyword || "");
  const [page, setPage] = useState(saved.page || 1);
  const [pageSize, setPageSize] = useState(saved.pageSize || 20);
  const [items, setItems] = useState<TraceScore[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<TraceScoreSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<TraceScore | null>(null);

  const rangeParams = useMemo(
    () => ({ start: range[0].format("YYYY-MM-DD"), end: range[1].format("YYYY-MM-DD") }),
    [range],
  );

  const load = async () => {
    setLoading(true);
    try {
      const [list, stats] = await Promise.all([
        api.traceScores.list({
          ...rangeParams,
          status,
          min_score: minScore ?? undefined,
          max_score: maxScore ?? undefined,
          keyword: keyword.trim() || undefined,
          offset: (page - 1) * pageSize,
          limit: pageSize,
        }),
        api.traceScores.summary(rangeParams),
      ]);
      setItems(list.items);
      setTotal(list.total);
      setSummary(stats);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeParams, status, minScore, maxScore, keyword, page, pageSize]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        FILTERS_STORAGE_KEY,
        JSON.stringify({
          start: range[0].format("YYYY-MM-DD"),
          end: range[1].format("YYYY-MM-DD"),
          status,
          minScore,
          maxScore,
          keyword,
          page,
          pageSize,
        }),
      );
    } catch {
      /* storage unavailable */
    }
  }, [range, status, minScore, maxScore, keyword, page, pageSize]);

  const openTrace = (row: TraceScore) => {
    if (!row.session_id || !row.trace_id || !canViewTrace) return;
    navigate(`/sessions/${row.session_id}/trace?trace_id=${row.trace_id}&from=scores`);
  };

  const reset = () => {
    setRange([dayjs().subtract(29, "day"), dayjs()]);
    setStatus("");
    setMinScore(null);
    setMaxScore(null);
    setKeyword("");
    setPage(1);
  };

  const columns: ColumnsType<TraceScore> = [
    {
      title: "时间",
      dataIndex: "created_at",
      width: 172,
      render: (value: string) => formatTime(value, "MM-DD HH:mm:ss"),
    },
    {
      title: "场景",
      key: "scenario",
      width: 160,
      ellipsis: true,
      render: (_, row) => row.scenario_name || row.scenario_id || "-",
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 118,
      render: (value: string) => {
        const meta = statusMeta(value);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: "总分",
      dataIndex: "score",
      width: 84,
      sorter: (left, right) => left.score - right.score,
      render: (value: number) => (
        <span style={{ fontWeight: 600, color: scoreColor(value) }}>{value}</span>
      ),
    },
    { title: "结果", dataIndex: "outcome_score", width: 72, align: "center" },
    { title: "重试", dataIndex: "retry_score", width: 72, align: "center" },
    { title: "时长", dataIndex: "latency_score", width: 72, align: "center" },
    { title: "审查", dataIndex: "review_score", width: 72, align: "center" },
    { title: "重规划", dataIndex: "replan_count", width: 82, align: "center" },
    {
      title: "步骤",
      key: "steps",
      width: 120,
      render: (_, row) => (
        <span>
          {row.step_success}/{row.step_total}
          {row.step_failed > 0 ? (
            <Typography.Text type="danger"> · 失败 {row.step_failed}</Typography.Text>
          ) : null}
        </span>
      ),
    },
    {
      title: "进入原因",
      dataIndex: "entry_summary",
      ellipsis: true,
      render: (value: string) => value || "-",
    },
    {
      title: "trace_id",
      dataIndex: "trace_id",
      width: 190,
      ellipsis: true,
      render: (value: string) => (value ? <CopyableId value={value} head={10} tail={6} /> : "-"),
    },
    {
      title: "操作",
      key: "actions",
      width: 108,
      align: "center",
      fixed: "right",
      render: (_, row) => {
        const disabled = !row.session_id || !row.trace_id || !canViewTrace;
        const tip = !row.session_id
          ? "该评分没有关联会话"
          : !row.trace_id
            ? "该评分没有关联 Trace"
            : !canViewTrace
              ? "无 Trace 查看权限"
              : "";
        return (
          <Tooltip title={tip}>
            <Button
              size="small"
              type="link"
              icon={<BranchesOutlined />}
              disabled={disabled}
              onClick={(event) => {
                event.stopPropagation();
                openTrace(row);
              }}
            >
              查看 Trace
            </Button>
          </Tooltip>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Trace 评分"
        subtitle="仅覆盖场景对话；记录失败、超时、重规划与低分链路，完整明细请在 Langfuse 查看。"
      />

      <Card size="small" style={{ marginBottom: 16 }}>
        <Space size={32} wrap>
          <Metric label="记录数" value={summary?.total ?? total} />
          <Metric label="平均分" value={summary ? summary.avg_score.toFixed(1) : "-"} />
          {(summary?.by_status ? Object.entries(summary.by_status) : []).map(([key, count]) => (
            <Metric key={key} label={statusMeta(key).label} value={count} />
          ))}
        </Space>
      </Card>

      <Card size="small" style={{ marginBottom: 16 }}>
        <Space size={12} wrap>
          <RangePicker
            value={range}
            allowClear={false}
            onChange={(values) => {
              if (values && values[0] && values[1]) {
                setRange([values[0], values[1]]);
                setPage(1);
              }
            }}
          />
          <Select
            value={status}
            options={STATUS_OPTIONS}
            style={{ width: 150 }}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
          <InputNumber
            value={minScore}
            min={0}
            max={100}
            placeholder="最低分"
            style={{ width: 110 }}
            onChange={(value) => {
              setMinScore(value ?? null);
              setPage(1);
            }}
          />
          <InputNumber
            value={maxScore}
            min={0}
            max={100}
            placeholder="最高分"
            style={{ width: 110 }}
            onChange={(value) => {
              setMaxScore(value ?? null);
              setPage(1);
            }}
          />
          <Input
            value={keyword}
            allowClear
            placeholder="trace_id / request_id / 进入原因"
            style={{ width: 280 }}
            onChange={(event) => {
              setKeyword(event.target.value);
              setPage(1);
            }}
          />
          <Button icon={<ReloadOutlined />} onClick={reset}>
            重置
          </Button>
        </Space>
        <Divider style={{ margin: "14px 0 0" }} />
        <Typography.Text type="secondary">
          点击任意一行查看失败步骤、审查结论与重规划历史；点击「查看 Trace」进入对应链路。
        </Typography.Text>
      </Card>

      <Table<TraceScore>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 1330 }}
        onRow={(row) => ({
          onClick: () => setActive(row),
          style: { cursor: "pointer" },
        })}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          showTotal: (count) => `共 ${count} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
          },
        }}
      />

      <Drawer
        open={active !== null}
        width={760}
        title="Trace 评分详情"
        onClose={() => setActive(null)}
        extra={
          active ? (
            <Button
              type="primary"
              icon={<BranchesOutlined />}
              disabled={!active.session_id || !active.trace_id || !canViewTrace}
              onClick={() => openTrace(active)}
            >
              查看 Trace
            </Button>
          ) : null
        }
      >
        {active ? (
          <Space direction="vertical" size={18} style={{ width: "100%" }}>
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="状态">
                <Tag color={statusMeta(active.status).color}>
                  {statusMeta(active.status).label}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="总分">
                <span style={{ fontWeight: 600, color: scoreColor(active.score) }}>
                  {active.score}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="Agent">
                {active.agent_name || active.agent_id || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="场景">
                {active.scenario_name || active.scenario_id || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="结果分">{active.outcome_score}</Descriptions.Item>
              <Descriptions.Item label="重试分">{active.retry_score}</Descriptions.Item>
              <Descriptions.Item label="时长分">{active.latency_score}</Descriptions.Item>
              <Descriptions.Item label="审查分">{active.review_score}</Descriptions.Item>
              <Descriptions.Item label="重规划次数">{active.replan_count}</Descriptions.Item>
              <Descriptions.Item label="步骤">
                {active.step_success}/{active.step_total}
                {active.step_failed > 0 ? ` · 失败 ${active.step_failed}` : ""}
              </Descriptions.Item>
              <Descriptions.Item label="耗时">
                {formatDuration(active.duration_ms)}
              </Descriptions.Item>
              <Descriptions.Item label="记录时间">
                {formatTime(active.created_at)}
              </Descriptions.Item>
              <Descriptions.Item label="trace_id" span={2}>
                {active.trace_id ? (
                  <CopyableId value={active.trace_id} head={12} tail={8} />
                ) : (
                  "-"
                )}
              </Descriptions.Item>
              <Descriptions.Item label="request_id" span={2}>
                {active.request_id ? (
                  <CopyableId value={active.request_id} head={12} tail={8} />
                ) : (
                  "-"
                )}
              </Descriptions.Item>
              <Descriptions.Item label="session_id" span={2}>
                <CopyableId value={active.session_id} />
              </Descriptions.Item>
              <Descriptions.Item label="进入原因" span={2}>
                {active.entry_summary || "-"}
              </Descriptions.Item>
            </Descriptions>

            <JsonBlock title="失败步骤" value={active.failed_step_ids} />
            <JsonBlock title="审查结论" value={active.reviewer_verdict} />
            <JsonBlock title="重规划历史" value={active.replan_history} />
          </Space>
        ) : null}
      </Drawer>
    </>
  );
}