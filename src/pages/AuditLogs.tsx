import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  DatePicker,
  Input,
  Popover,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs, { type Dayjs } from "dayjs";
import { ReloadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { ChangeLog, LoginLog, RequestLog } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { formatTime } from "../utils/format";

const { RangePicker } = DatePicker;

type TabKey = "changes" | "requests" | "login";

const ACTION_META: Record<string, { color: string; label: string }> = {
  update: { color: "blue", label: "更新" },
  delete: { color: "red", label: "删除" },
  bulk_delete: { color: "volcano", label: "批量删除" },
};

function actionTag(action: string) {
  const meta = ACTION_META[action] || { color: "default", label: action || "-" };
  return <Tag color={meta.color}>{meta.label}</Tag>;
}

function ChangesPopover({ changes }: { changes: ChangeLog["changes"] }) {
  if (!changes || Object.keys(changes).length === 0) return <span>-</span>;
  const summary = Object.keys(changes).join("、");
  return (
    <Popover
      trigger="click"
      content={
        <pre
          style={{
            margin: 0,
            maxHeight: 320,
            maxWidth: 480,
            overflow: "auto",
            fontSize: 12,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {JSON.stringify(changes, null, 2)}
        </pre>
      }
    >
      <Typography.Link>查看 ({summary})</Typography.Link>
    </Popover>
  );
}

function useRange(initial: [Dayjs, Dayjs]) {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(initial);
  const params = useMemo(
    () => ({ start: range[0].format("YYYY-MM-DD"), end: range[1].format("YYYY-MM-DD") }),
    [range],
  );
  return { range, setRange, params };
}

const rangeControl = (
  range: [Dayjs, Dayjs],
  setRange: (value: [Dayjs, Dayjs]) => void,
  onResetPage: () => void,
) => (
  <RangePicker
    value={range}
    allowClear={false}
    onChange={(values) => {
      if (values && values[0] && values[1]) {
        setRange([values[0], values[1]]);
        onResetPage();
      }
    }}
  />
);

function ChangesTab() {
  const { range, setRange, params } = useRange([dayjs().subtract(29, "day"), dayjs()]);
  const [resourceType, setResourceType] = useState("");
  const [action, setAction] = useState("");
  const [actor, setActor] = useState("");
  const [items, setItems] = useState<ChangeLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const result = await api.audit.changes({
        ...params,
        resource_type: resourceType.trim() || undefined,
        action: action || undefined,
        actor: actor.trim() || undefined,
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
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, resourceType, action, actor, page, pageSize]);

  const columns: ColumnsType<ChangeLog> = [
    {
      title: "时间",
      dataIndex: "created_at",
      width: 172,
      render: (value: string) => formatTime(value, "MM-DD HH:mm:ss"),
    },
    { title: "操作人", dataIndex: "actor", width: 150, ellipsis: true },
    { title: "动作", dataIndex: "action", width: 96, render: (value: string) => actionTag(value) },
    { title: "资源类型", dataIndex: "resource_type", width: 160, ellipsis: true },
    {
      title: "资源",
      key: "resource",
      width: 180,
      ellipsis: true,
      render: (_, row) => (
        <span>
          {row.label || "-"}
          {row.resource_id ? (
            <Typography.Text type="secondary"> ({row.resource_id})</Typography.Text>
          ) : null}
        </span>
      ),
    },
    {
      title: "变更内容",
      dataIndex: "changes",
      render: (value: ChangeLog["changes"]) => <ChangesPopover changes={value} />,
    },
    { title: "来源", dataIndex: "source", width: 90 },
  ];

  return (
    <>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space size={12} wrap>
          {rangeControl(range, setRange, () => setPage(1))}
          <Input
            value={resourceType}
            allowClear
            placeholder="资源类型，如 Agent"
            style={{ width: 180 }}
            onChange={(event) => {
              setResourceType(event.target.value);
              setPage(1);
            }}
          />
          <Select
            value={action}
            style={{ width: 130 }}
            onChange={(value) => {
              setAction(value);
              setPage(1);
            }}
            options={[
              { value: "", label: "全部动作" },
              { value: "update", label: "更新" },
              { value: "delete", label: "删除" },
              { value: "bulk_delete", label: "批量删除" },
            ]}
          />
          <Input
            value={actor}
            allowClear
            placeholder="操作人，如 admin:1"
            style={{ width: 180 }}
            onChange={(event) => {
              setActor(event.target.value);
              setPage(1);
            }}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </Card>
      <Table<ChangeLog>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 1100 }}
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

function RequestsTab() {
  const { range, setRange, params } = useRange([dayjs().subtract(6, "day"), dayjs()]);
  const [actor, setActor] = useState("");
  const [method, setMethod] = useState("");
  const [items, setItems] = useState<RequestLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const result = await api.audit.requests({
        ...params,
        actor: actor.trim() || undefined,
        method: method || undefined,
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
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, actor, method, page, pageSize]);

  const columns: ColumnsType<RequestLog> = [
    {
      title: "时间",
      dataIndex: "created_at",
      width: 172,
      render: (value: string) => formatTime(value, "MM-DD HH:mm:ss"),
    },
    { title: "操作人", dataIndex: "actor", width: 150, ellipsis: true },
    { title: "方法", dataIndex: "method", width: 90 },
    { title: "路由", dataIndex: "route", ellipsis: true },
    {
      title: "状态",
      dataIndex: "status_code",
      width: 90,
      render: (value: number) => (
        <Tag color={value >= 400 ? "red" : "green"}>{value}</Tag>
      ),
    },
    { title: "耗时(ms)", dataIndex: "duration_ms", width: 100, align: "right" },
    { title: "IP", dataIndex: "ip", width: 130, ellipsis: true },
  ];

  return (
    <>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space size={12} wrap>
          {rangeControl(range, setRange, () => setPage(1))}
          <Input
            value={actor}
            allowClear
            placeholder="操作人，如 admin:1 / mcp:shared-key"
            style={{ width: 240 }}
            onChange={(event) => {
              setActor(event.target.value);
              setPage(1);
            }}
          />
          <Select
            value={method}
            style={{ width: 120 }}
            onChange={(value) => {
              setMethod(value);
              setPage(1);
            }}
            options={[
              { value: "", label: "全部方法" },
              { value: "POST", label: "POST" },
              { value: "PUT", label: "PUT" },
              { value: "PATCH", label: "PATCH" },
              { value: "DELETE", label: "DELETE" },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </Card>
      <Table<RequestLog>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 1000 }}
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

function LoginTab() {
  const { range, setRange, params } = useRange([dayjs().subtract(29, "day"), dayjs()]);
  const [keyword, setKeyword] = useState("");
  const [success, setSuccess] = useState("");
  const [items, setItems] = useState<LoginLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const result = await api.audit.login({
        ...params,
        keyword: keyword.trim() || undefined,
        success: success === "" ? undefined : success === "true",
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
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, keyword, success, page, pageSize]);

  const columns: ColumnsType<LoginLog> = [
    {
      title: "时间",
      dataIndex: "created_at",
      width: 172,
      render: (value: string) => formatTime(value, "MM-DD HH:mm:ss"),
    },
    { title: "用户名", dataIndex: "username", width: 150, ellipsis: true },
    {
      title: "结果",
      dataIndex: "success",
      width: 90,
      render: (value: boolean) =>
        value ? <Tag color="green">成功</Tag> : <Tag color="red">失败</Tag>,
    },
    {
      title: "原因",
      dataIndex: "reason",
      width: 160,
      render: (value: string) => {
        const label =
          value === "ok"
            ? "成功"
            : value === "bad_credentials"
              ? "用户名或密码错误"
              : value === "inactive"
                ? "账号已停用"
                : value || "-";
        return label;
      },
    },
    { title: "IP", dataIndex: "ip", width: 130, ellipsis: true },
    { title: "User-Agent", dataIndex: "user_agent", ellipsis: true },
  ];

  return (
    <>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space size={12} wrap>
          {rangeControl(range, setRange, () => setPage(1))}
          <Input
            value={keyword}
            allowClear
            placeholder="用户名关键字"
            style={{ width: 180 }}
            onChange={(event) => {
              setKeyword(event.target.value);
              setPage(1);
            }}
          />
          <Select
            value={success}
            style={{ width: 120 }}
            onChange={(value) => {
              setSuccess(value);
              setPage(1);
            }}
            options={[
              { value: "", label: "全部结果" },
              { value: "true", label: "成功" },
              { value: "false", label: "失败" },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </Card>
      <Table<LoginLog>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 900 }}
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

export function AuditLogsPage() {
  const [tab, setTab] = useState<TabKey>("changes");
  return (
    <>
      <PageHeader
        title="审计日志"
        subtitle="记录管理员登录尝试、管理端写操作请求与数据变更，最新在前。"
      />
      <Card size="small">
        <Tabs
          activeKey={tab}
          onChange={(key) => setTab(key as TabKey)}
          items={[
            { key: "changes", label: "数据变更", children: <ChangesTab /> },
            { key: "requests", label: "写操作请求", children: <RequestsTab /> },
            { key: "login", label: "登录尝试", children: <LoginTab /> },
          ]}
        />
      </Card>
    </>
  );
}
