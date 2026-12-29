import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
  type FormInstance,
  type TableColumnsType,
} from "antd";
import {
  ClockCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  UnlockOutlined,
} from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { IpBan } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { formatTime } from "../utils/format";

const DURATION_OPTIONS = [
  { value: "600", label: "10 分钟" },
  { value: "3600", label: "1 小时" },
  { value: "21600", label: "6 小时" },
  { value: "86400", label: "1 天" },
  { value: "604800", label: "7 天" },
  { value: "2592000", label: "30 天" },
  { value: "permanent", label: "永久" },
  { value: "custom", label: "自定义" },
];

const CUSTOM_UNITS = [
  { value: 1, label: "秒" },
  { value: 60, label: "分钟" },
  { value: 3600, label: "小时" },
  { value: 86400, label: "天" },
];

const SOURCE_OPTIONS = [
  { value: "", label: "全部来源" },
  { value: "auto", label: "自动封禁" },
  { value: "manual", label: "手动封禁" },
];

type DurationFormValues = {
  duration_mode: string;
  custom_value?: number;
  custom_unit?: number;
};

type CreateFormValues = DurationFormValues & {
  ip: string;
  reason?: string;
};

function resolveDuration(
  mode: string,
  customValue?: number,
  customUnit?: number,
): number | null {
  if (mode === "permanent") return null;
  if (mode === "custom") {
    const unit = Number(customUnit || 60);
    const value = Number(customValue || 1);
    return Math.max(1, Math.floor(value * unit));
  }
  return Math.max(1, Number(mode));
}

function formatSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "永久";
  const value = Math.max(0, Math.floor(seconds));
  if (value >= 86400 && value % 86400 === 0) return `${value / 86400} 天`;
  if (value >= 3600 && value % 3600 === 0) return `${value / 3600} 小时`;
  if (value >= 60 && value % 60 === 0) return `${value / 60} 分钟`;
  return `${value} 秒`;
}

function formatRemaining(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "永久";
  if (seconds <= 0) return "已到期";
  const total = Math.floor(seconds);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  if (minutes > 0) return `${minutes} 分 ${secs} 秒`;
  return `${secs} 秒`;
}

function sourceTag(source: string) {
  return source === "auto" ? <Tag color="volcano">自动</Tag> : <Tag color="blue">手动</Tag>;
}

function levelText(row: IpBan): string {
  return row.source === "auto" && row.level ? `第 ${row.level} 档` : "-";
}

function statusTag(row: IpBan) {
  if (row.released_at) {
    if (row.release_reason === "expired") return <Tag>已到期</Tag>;
    return <Tag color="green">手动解封</Tag>;
  }
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    return <Tag>已到期</Tag>;
  }
  return <Tag color="red">封禁中</Tag>;
}

function DurationFields({ form }: { form: FormInstance }) {
  const mode = Form.useWatch("duration_mode", form);
  return (
    <>
      <Form.Item
        name="duration_mode"
        label="封禁时长"
        rules={[{ required: true, message: "请选择封禁时长" }]}
      >
        <Select options={DURATION_OPTIONS} />
      </Form.Item>
      {mode === "custom" ? (
        <Space size={12} align="start">
          <Form.Item
            name="custom_value"
            label="自定义时长"
            rules={[{ required: true, message: "请输入时长" }]}
          >
            <InputNumber min={1} precision={0} style={{ width: 140 }} />
          </Form.Item>
          <Form.Item name="custom_unit" label="单位">
            <Select style={{ width: 100 }} options={CUSTOM_UNITS} />
          </Form.Item>
        </Space>
      ) : null}
    </>
  );
}

export function IpBansPage() {
  const [tab, setTab] = useState<"active" | "records">("active");

  const [activeKeyword, setActiveKeyword] = useState("");
  const [activeSource, setActiveSource] = useState("");
  const [activePage, setActivePage] = useState(1);
  const [activePageSize, setActivePageSize] = useState(20);
  const [activeItems, setActiveItems] = useState<IpBan[]>([]);
  const [activeTotal, setActiveTotal] = useState(0);
  const [activeLoading, setActiveLoading] = useState(true);

  const [recordKeyword, setRecordKeyword] = useState("");
  const [recordSource, setRecordSource] = useState("");
  const [recordPage, setRecordPage] = useState(1);
  const [recordPageSize, setRecordPageSize] = useState(20);
  const [recordItems, setRecordItems] = useState<IpBan[]>([]);
  const [recordTotal, setRecordTotal] = useState(0);
  const [recordLoading, setRecordLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<IpBan | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [createForm] = Form.useForm<CreateFormValues>();
  const [adjustForm] = Form.useForm<DurationFormValues>();

  const loadActive = useCallback(async () => {
    setActiveLoading(true);
    try {
      const result = await api.ipBans.active({
        keyword: activeKeyword.trim() || undefined,
        source: activeSource || undefined,
        offset: (activePage - 1) * activePageSize,
        limit: activePageSize,
      });
      setActiveItems(result.items);
      setActiveTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setActiveLoading(false);
    }
  }, [activeKeyword, activeSource, activePage, activePageSize]);

  const loadRecords = useCallback(async () => {
    setRecordLoading(true);
    try {
      const result = await api.ipBans.records({
        keyword: recordKeyword.trim() || undefined,
        source: recordSource || undefined,
        offset: (recordPage - 1) * recordPageSize,
        limit: recordPageSize,
      });
      setRecordItems(result.items);
      setRecordTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setRecordLoading(false);
    }
  }, [recordKeyword, recordSource, recordPage, recordPageSize]);

  useEffect(() => {
    void loadActive();
  }, [loadActive]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadActive();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadActive]);

  const refreshAll = async () => {
    await Promise.all([loadActive(), loadRecords()]);
  };

  const openCreate = () => {
    createForm.resetFields();
    createForm.setFieldsValue({
      duration_mode: "86400",
      custom_value: 1,
      custom_unit: 60,
      reason: "",
    });
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    let values: CreateFormValues;
    try {
      values = await createForm.validateFields();
    } catch {
      return;
    }
    setCreating(true);
    try {
      await api.ipBans.create({
        ip: String(values.ip || "").trim(),
        duration_seconds: resolveDuration(
          values.duration_mode,
          values.custom_value,
          values.custom_unit,
        ),
        reason: String(values.reason || "").trim(),
      });
      message.success("已添加封禁");
      setCreateOpen(false);
      await refreshAll();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setCreating(false);
    }
  };

  const openAdjust = (row: IpBan) => {
    adjustForm.resetFields();
    adjustForm.setFieldsValue({
      duration_mode: row.expires_at ? "3600" : "permanent",
      custom_value: 1,
      custom_unit: 60,
    });
    setAdjustTarget(row);
  };

  const submitAdjust = async () => {
    if (!adjustTarget) return;
    let values: DurationFormValues;
    try {
      values = await adjustForm.validateFields();
    } catch {
      return;
    }
    setAdjusting(true);
    try {
      await api.ipBans.updateDuration(
        adjustTarget.id,
        resolveDuration(values.duration_mode, values.custom_value, values.custom_unit),
      );
      message.success("已调整封禁时长");
      setAdjustTarget(null);
      await refreshAll();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setAdjusting(false);
    }
  };

  const release = async (row: IpBan) => {
    try {
      await api.ipBans.release(row.id);
      message.success("已解封");
      await refreshAll();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const activeColumns: TableColumnsType<IpBan> = [
    {
      title: "IP",
      dataIndex: "ip",
      width: 170,
      render: (value: string) => <Typography.Text copyable>{value}</Typography.Text>,
    },
    {
      title: "来源",
      dataIndex: "source",
      width: 90,
      render: (value: string) => sourceTag(value),
    },
    {
      title: "档位",
      dataIndex: "level",
      width: 90,
      render: (_, row) => levelText(row),
    },
    { title: "原因", dataIndex: "reason", ellipsis: true },
    {
      title: "封禁时间",
      dataIndex: "banned_at",
      width: 170,
      render: (value: string) => formatTime(value),
    },
    {
      title: "到期时间",
      dataIndex: "expires_at",
      width: 250,
      render: (value: string | null, row) =>
        value ? (
          <Space size={4}>
            <span>{formatTime(value)}</span>
            <Typography.Text type="secondary">
              （剩余 {formatRemaining(row.remaining_seconds)}）
            </Typography.Text>
          </Space>
        ) : (
          <Tag>永久</Tag>
        ),
    },
    {
      title: "操作人",
      dataIndex: "created_by",
      width: 110,
      render: (value: string, row) => value || (row.source === "auto" ? "系统" : "-"),
    },
    {
      title: "操作",
      key: "actions",
      width: 180,
      fixed: "right",
      render: (_, row) => (
        <Space size={0}>
          <Button
            type="link"
            size="small"
            icon={<ClockCircleOutlined />}
            onClick={() => openAdjust(row)}
          >
            调整时长
          </Button>
          <Popconfirm
            title={`确定解封 ${row.ip}？`}
            description="解封后该 IP 立即恢复访问（Nginx 与 OSS 黑名单同步移除）。"
            onConfirm={() => release(row)}
          >
            <Button type="link" size="small" danger icon={<UnlockOutlined />}>
              解封
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const recordColumns: TableColumnsType<IpBan> = [
    {
      title: "IP",
      dataIndex: "ip",
      width: 170,
      render: (value: string) => <Typography.Text copyable>{value}</Typography.Text>,
    },
    {
      title: "来源",
      dataIndex: "source",
      width: 90,
      render: (value: string) => sourceTag(value),
    },
    {
      title: "档位",
      dataIndex: "level",
      width: 90,
      render: (_, row) => levelText(row),
    },
    { title: "原因", dataIndex: "reason", ellipsis: true },
    {
      title: "时长",
      dataIndex: "duration_seconds",
      width: 110,
      render: (value: number | null) => formatSeconds(value),
    },
    {
      title: "封禁时间",
      dataIndex: "banned_at",
      width: 170,
      render: (value: string) => formatTime(value),
    },
    {
      title: "到期时间",
      dataIndex: "expires_at",
      width: 170,
      render: (value: string | null) => (value ? formatTime(value) : "永久"),
    },
    {
      title: "状态",
      key: "status",
      width: 100,
      render: (_, row) => statusTag(row),
    },
    {
      title: "操作人",
      dataIndex: "created_by",
      width: 110,
      render: (value: string, row) => value || (row.source === "auto" ? "系统" : "-"),
    },
    {
      title: "解封时间",
      dataIndex: "released_at",
      width: 170,
      render: (value: string | null) => (value ? formatTime(value) : "-"),
    },
    {
      title: "解封人",
      dataIndex: "released_by",
      width: 110,
      render: (value: string, row) => {
        if (value) return value;
        if (row.released_at && row.release_reason === "expired") return "到期自动";
        return "-";
      },
    },
  ];

  const textFilters = (
    keyword: string,
    setKeyword: (value: string) => void,
    source: string,
    setSource: (value: string) => void,
    onResetPage: () => void,
    onRefresh: () => void,
  ) => (
    <Space size={12} wrap>
      <Input
        value={keyword}
        allowClear
        placeholder="搜索 IP / 原因"
        style={{ width: 220 }}
        onChange={(event) => {
          setKeyword(event.target.value);
          onResetPage();
        }}
      />
      <Select
        value={source}
        style={{ width: 140 }}
        options={SOURCE_OPTIONS}
        onChange={(value) => {
          setSource(value);
          onResetPage();
        }}
      />
      <Button icon={<ReloadOutlined />} onClick={onRefresh}>
        刷新
      </Button>
    </Space>
  );

  const tabItems = [
    {
      key: "active",
      label: `封禁中${activeTotal ? ` (${activeTotal})` : ""}`,
      children: (
        <>
          <Card size="small" style={{ marginBottom: 16 }}>
            <Space style={{ width: "100%", justifyContent: "space-between" }} wrap>
              {textFilters(
                activeKeyword,
                setActiveKeyword,
                activeSource,
                setActiveSource,
                () => setActivePage(1),
                () => void loadActive(),
              )}
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                手动封禁
              </Button>
            </Space>
          </Card>
          <Table<IpBan>
            rowKey="id"
            size="middle"
            loading={activeLoading}
            columns={activeColumns}
            dataSource={activeItems}
            scroll={{ x: 1250 }}
            pagination={{
              current: activePage,
              pageSize: activePageSize,
              total: activeTotal,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showTotal: (count) => `共 ${count} 条`,
              onChange: (nextPage, nextSize) => {
                setActivePage(nextPage);
                setActivePageSize(nextSize);
              },
            }}
          />
        </>
      ),
    },
    {
      key: "records",
      label: "封禁记录",
      children: (
        <>
          <Card size="small" style={{ marginBottom: 16 }}>
            {textFilters(
              recordKeyword,
              setRecordKeyword,
              recordSource,
              setRecordSource,
              () => setRecordPage(1),
              () => void loadRecords(),
            )}
          </Card>
          <Table<IpBan>
            rowKey="id"
            size="middle"
            loading={recordLoading}
            columns={recordColumns}
            dataSource={recordItems}
            scroll={{ x: 1450 }}
            pagination={{
              current: recordPage,
              pageSize: recordPageSize,
              total: recordTotal,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showTotal: (count) => `共 ${count} 条`,
              onChange: (nextPage, nextSize) => {
                setRecordPage(nextPage);
                setRecordPageSize(nextSize);
              },
            }}
          />
        </>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="IP 封禁"
        subtitle="高频请求自动阶梯封禁（60秒 → 120秒 → 5分钟 → 12小时 → 1周）；生效中的 IP 同步联动 Nginx 与 OSS 黑名单"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void refreshAll()}>
            刷新
          </Button>
        }
      />
      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as "active" | "records")}
        items={tabItems}
      />

      <Modal
        title="手动封禁 IP"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void submitCreate()}
        confirmLoading={creating}
        okText="封禁"
        destroyOnClose
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="ip"
            label="IP 地址"
            rules={[{ required: true, message: "请输入 IP 地址" }]}
          >
            <Input placeholder="例如 203.0.113.10（支持 IPv4 / IPv6）" />
          </Form.Item>
          <DurationFields form={createForm} />
          <Form.Item name="reason" label="原因">
            <Input placeholder="可选，默认「管理员手动封禁」" maxLength={200} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`调整封禁时长${adjustTarget ? ` · ${adjustTarget.ip}` : ""}`}
        open={Boolean(adjustTarget)}
        onCancel={() => setAdjustTarget(null)}
        onOk={() => void submitAdjust()}
        confirmLoading={adjusting}
        okText="保存"
        destroyOnClose
      >
        <Typography.Paragraph type="secondary">
          新时长从现在起计算；选择「永久」则不再自动到期。
        </Typography.Paragraph>
        <Form form={adjustForm} layout="vertical">
          <DurationFields form={adjustForm} />
        </Form>
      </Modal>
    </>
  );
}
