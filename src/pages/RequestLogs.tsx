import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  DatePicker,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import type { TableColumnsType } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { ApiRequestLogFilters, ApiRequestLogItem } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { formatTime, formatTokens } from "../utils/format";

const { RangePicker } = DatePicker;

const TERMINAL_COLORS: Record<string, string> = {
  app: "cyan",
  workstation: "blue",
  web: "purple",
  "open-api": "orange",
  account: "default",
};

const AUTH_METHOD_META: Record<string, { color: string; label: string }> = {
  api_key: { color: "orange", label: "API Key" },
  device_token: { color: "blue", label: "设备令牌" },
  web_session: { color: "purple", label: "网页会话" },
  legacy_account: { color: "default", label: "旧账号" },
  anonymous: { color: "default", label: "匿名" },
};

const AUTH_METHOD_OPTIONS = [
  { value: "api_key", label: "api_key（明文 Key 直连）" },
  { value: "device_token", label: "device_token（设备令牌）" },
  { value: "web_session", label: "web_session（网页会话）" },
  { value: "legacy_account", label: "legacy_account" },
  { value: "anonymous", label: "anonymous" },
];

const TERMINAL_OPTIONS = [
  { value: "app", label: "app" },
  { value: "workstation", label: "workstation" },
  { value: "web", label: "web" },
  { value: "open-api", label: "open-api" },
  { value: "account", label: "account" },
];

type FilterState = {
  terminal: string;
  authMethod: string;
  isApiKey: string;
  apiKeyId: string;
  deviceId: string;
  accountUserId: string;
  minStatus: string;
  maxStatus: string;
  model: string;
  pathKeyword: string;
  keyword: string;
};

const EMPTY_FILTERS: FilterState = {
  terminal: "",
  authMethod: "",
  isApiKey: "",
  apiKeyId: "",
  deviceId: "",
  accountUserId: "",
  minStatus: "",
  maxStatus: "",
  model: "",
  pathKeyword: "",
  keyword: "",
};

type QueryParams = {
  start?: string;
  end?: string;
  terminal?: string;
  auth_method?: string;
  is_api_key?: boolean;
  api_key_id?: string;
  device_id?: string;
  account_user_id?: string;
  min_status?: number;
  max_status?: number;
  model?: string;
  path_keyword?: string;
  keyword?: string;
};

function toNumber(value: string): number | undefined {
  const text = value.trim();
  if (!text) return undefined;
  const num = Number(text);
  return Number.isFinite(num) ? Math.trunc(num) : undefined;
}

function defaultRange(): [Dayjs, Dayjs] {
  return [dayjs().subtract(6, "day"), dayjs()];
}

export function RequestLogsPage() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(defaultRange);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<QueryParams>(() => ({
    start: defaultRange()[0].format("YYYY-MM-DD"),
    end: defaultRange()[1].format("YYYY-MM-DD"),
  }));
  const [filterOptions, setFilterOptions] = useState<ApiRequestLogFilters>({
    terminals: [],
    authMethods: [],
    models: [],
  });
  const [items, setItems] = useState<ApiRequestLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.requestLogs.list({
        ...applied,
        offset: (page - 1) * pageSize,
        limit: pageSize,
      });
      setItems(result.items);
      setTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [applied, page, pageSize]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api.requestLogs
      .filters()
      .then(setFilterOptions)
      .catch(() => undefined);
  }, []);

  const terminalOptions = useMemo(() => {
    const values = new Set<string>(TERMINAL_OPTIONS.map((item) => item.value));
    for (const item of filterOptions.terminals) values.add(item);
    return [{ value: "", label: "全部终端" }].concat(
      [...values].map((value) => ({ value, label: value })),
    );
  }, [filterOptions.terminals]);

  const authMethodOptions = useMemo(() => {
    const values = new Set<string>(AUTH_METHOD_OPTIONS.map((item) => item.value));
    for (const item of filterOptions.authMethods) values.add(item);
    return [{ value: "", label: "全部鉴权方式" }].concat(
      [...values].map((value) => ({
        value,
        label: AUTH_METHOD_META[value]?.label || value,
      })),
    );
  }, [filterOptions.authMethods]);

  const setField = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleQuery = () => {
    const next: QueryParams = {
      start: range[0].format("YYYY-MM-DD"),
      end: range[1].format("YYYY-MM-DD"),
      terminal: filters.terminal || undefined,
      auth_method: filters.authMethod || undefined,
      is_api_key:
        filters.isApiKey === "" ? undefined : filters.isApiKey === "true",
      api_key_id: filters.apiKeyId.trim() || undefined,
      device_id: filters.deviceId.trim() || undefined,
      account_user_id: filters.accountUserId.trim() || undefined,
      min_status: toNumber(filters.minStatus),
      max_status: toNumber(filters.maxStatus),
      model: filters.model.trim() || undefined,
      path_keyword: filters.pathKeyword.trim() || undefined,
      keyword: filters.keyword.trim() || undefined,
    };
    setPage(1);
    setApplied(next);
  };

  const handleReset = () => {
    const nextRange = defaultRange();
    setRange(nextRange);
    setFilters(EMPTY_FILTERS);
    setPage(1);
    setApplied({
      start: nextRange[0].format("YYYY-MM-DD"),
      end: nextRange[1].format("YYYY-MM-DD"),
    });
  };

  const columns: TableColumnsType<ApiRequestLogItem> = [
    {
      title: "时间",
      dataIndex: "created_at",
      width: 170,
      fixed: "left",
      render: (value: string) => formatTime(value, "MM-DD HH:mm:ss"),
    },
    {
      title: "终端",
      dataIndex: "terminal",
      width: 100,
      render: (value: string) =>
        value ? <Tag color={TERMINAL_COLORS[value] || "default"}>{value}</Tag> : "-",
    },
    {
      title: "鉴权方式",
      dataIndex: "auth_method",
      width: 120,
      render: (value: string) => {
        if (!value) return "-";
        const meta = AUTH_METHOD_META[value];
        return (
          <Tooltip title={value}>
            <Tag color={meta?.color || "default"}>{meta?.label || value}</Tag>
          </Tooltip>
        );
      },
    },
    {
      title: "终端/设备",
      dataIndex: "device_id",
      width: 160,
      render: (value: string) =>
        value ? <Typography.Text copyable>{value}</Typography.Text> : "-",
    },
    {
      title: "Key",
      dataIndex: "api_key_prefix",
      width: 170,
      render: (value: string, row) => {
        if (!value && !row.api_key_id) return "-";
        return (
          <Tooltip title={row.api_key_id || value}>
            <Typography.Text code>
              {value ? `${value}…` : row.api_key_id.slice(0, 8)}
            </Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      title: "方法 / 路径",
      dataIndex: "path",
      width: 280,
      render: (value: string, row) => (
        <Space size={6} style={{ maxWidth: "100%" }}>
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            {row.method || "-"}
          </Tag>
          <Typography.Text
            ellipsis={{ tooltip: `${row.path}${row.route ? `（${row.route}）` : ""}` }}
            style={{ maxWidth: 200 }}
          >
            {value || row.route || "-"}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "状态码",
      dataIndex: "status_code",
      width: 90,
      render: (value: number) => (
        <Tag color={value >= 400 ? "red" : "green"}>{value}</Tag>
      ),
    },
    {
      title: "耗时(ms)",
      dataIndex: "duration_ms",
      width: 96,
      align: "right",
      render: (value: number) => value ?? "-",
    },
    {
      title: "模型",
      key: "model",
      width: 190,
      render: (_, row) => {
        if (!row.model_name && !row.provider_key) return "-";
        return (
          <Space direction="vertical" size={0}>
            <span>{row.model_name || "-"}</span>
            {row.provider_key ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {row.provider_key}
              </Typography.Text>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: "Tokens（入/出/总）",
      key: "tokens",
      width: 150,
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <span>{formatTokens(row.total_tokens)}</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {formatTokens(row.input_tokens)} / {formatTokens(row.output_tokens)}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "IP",
      dataIndex: "ip",
      width: 130,
      render: (value: string) =>
        value ? <Typography.Text copyable>{value}</Typography.Text> : "-",
    },
    {
      title: "UA",
      dataIndex: "user_agent",
      width: 200,
      render: (value: string) =>
        value ? (
          <Typography.Text ellipsis={{ tooltip: value }} style={{ maxWidth: 180 }}>
            {value}
          </Typography.Text>
        ) : (
          "-"
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="请求日志"
        subtitle="记录各终端与鉴权方式的 API 请求明细，最新在前"
      />
      <Card size="small" className="section-card" style={{ marginBottom: 16 }}>
        <Space size={12} wrap>
          <RangePicker
            value={range}
            allowClear={false}
            onChange={(values) => {
              if (values && values[0] && values[1]) {
                setRange([values[0], values[1]]);
              }
            }}
          />
          <Select
            value={filters.terminal}
            style={{ width: 130 }}
            options={terminalOptions}
            onChange={(value) => setField("terminal", value)}
          />
          <Select
            value={filters.authMethod}
            style={{ width: 160 }}
            options={authMethodOptions}
            onChange={(value) => setField("authMethod", value)}
          />
          <Select
            value={filters.isApiKey}
            style={{ width: 130 }}
            options={[
              { value: "", label: "Key 直连: 全部" },
              { value: "true", label: "是" },
              { value: "false", label: "否" },
            ]}
            onChange={(value) => setField("isApiKey", value)}
          />
          <Input
            value={filters.apiKeyId}
            allowClear
            placeholder="API Key ID"
            style={{ width: 160 }}
            onChange={(event) => setField("apiKeyId", event.target.value)}
          />
          <Input
            value={filters.deviceId}
            allowClear
            placeholder="设备 ID"
            style={{ width: 160 }}
            onChange={(event) => setField("deviceId", event.target.value)}
          />
          <Input
            value={filters.accountUserId}
            allowClear
            placeholder="账号 ID"
            style={{ width: 150 }}
            onChange={(event) => setField("accountUserId", event.target.value)}
          />
          <Input
            value={filters.minStatus}
            allowClear
            placeholder="最小状态码"
            style={{ width: 110 }}
            onChange={(event) => setField("minStatus", event.target.value)}
          />
          <Input
            value={filters.maxStatus}
            allowClear
            placeholder="最大状态码"
            style={{ width: 110 }}
            onChange={(event) => setField("maxStatus", event.target.value)}
          />
          <Input
            value={filters.model}
            allowClear
            placeholder="模型"
            style={{ width: 150 }}
            onChange={(event) => setField("model", event.target.value)}
          />
          <Input
            value={filters.pathKeyword}
            allowClear
            placeholder="路径关键字"
            style={{ width: 160 }}
            onChange={(event) => setField("pathKeyword", event.target.value)}
          />
          <Input
            value={filters.keyword}
            allowClear
            placeholder="关键字（IP/UA/路径/前缀等）"
            style={{ width: 220 }}
            onChange={(event) => setField("keyword", event.target.value)}
            onPressEnter={handleQuery}
          />
          <Button type="primary" icon={<SearchOutlined />} onClick={handleQuery}>
            查询
          </Button>
          <Button onClick={handleReset}>重置</Button>
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </Card>
      <Table<ApiRequestLogItem>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 2000 }}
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
    </>
  );
}
