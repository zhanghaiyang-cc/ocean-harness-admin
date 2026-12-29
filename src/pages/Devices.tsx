import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import type { TableColumnsType } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { DeviceItem } from "../api/types";
import { P } from "../auth/permissions";
import { useAuth } from "../auth/AuthContext";
import { PageHeader } from "../components/PageHeader";
import { formatTime } from "../utils/format";

const CLIENT_OPTIONS = [
  { value: "", label: "全部客户端" },
  { value: "app", label: "app" },
  { value: "workstation", label: "workstation" },
];

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "active", label: "active（在用）" },
  { value: "revoked", label: "revoked（已下线）" },
];

const ATTESTATION_OPTIONS = [
  { value: "", label: "全部证明状态" },
  { value: "verified", label: "verified" },
  { value: "unverified", label: "unverified" },
  { value: "failed", label: "failed" },
];

const RISK_OPTIONS = [
  { value: "", label: "全部风险等级" },
  { value: "normal", label: "normal" },
  { value: "warning", label: "warning" },
  { value: "high", label: "high" },
];

const CLIENT_COLORS: Record<string, string> = {
  app: "cyan",
  workstation: "blue",
};

const ATTESTATION_META: Record<string, { color: string; label: string }> = {
  verified: { color: "green", label: "已验证" },
  unverified: { color: "gold", label: "未验证" },
  failed: { color: "red", label: "验证失败" },
};

const RISK_META: Record<string, { color: string; label: string }> = {
  normal: { color: "green", label: "正常" },
  warning: { color: "orange", label: "警告" },
  high: { color: "red", label: "高风险" },
};

function attestationTag(status: string, level: string) {
  const meta = ATTESTATION_META[status] || { color: "default", label: status || "-" };
  return (
    <Space size={4}>
      <Tag color={meta.color}>{meta.label}</Tag>
      {level ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {level}
        </Typography.Text>
      ) : null}
    </Space>
  );
}

export function DevicesPage() {
  const { can } = useAuth();
  const canManage = can(P.DEVICE_MANAGE);

  const [account, setAccount] = useState("");
  const [apiKeyId, setApiKeyId] = useState("");
  const [client, setClient] = useState("");
  const [status, setStatus] = useState("");
  const [attestationStatus, setAttestationStatus] = useState("");
  const [riskLevel, setRiskLevel] = useState("");
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<DeviceItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.devices.list({
        account: account.trim() || undefined,
        api_key_id: apiKeyId.trim() || undefined,
        client: client || undefined,
        status: status || undefined,
        attestation_status: attestationStatus || undefined,
        risk_level: riskLevel || undefined,
        keyword: keyword.trim() || undefined,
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
  }, [
    account,
    apiKeyId,
    client,
    status,
    attestationStatus,
    riskLevel,
    keyword,
    page,
    pageSize,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = (row: DeviceItem) => {
    Modal.confirm({
      title: "确认强制下线该设备？",
      content: `设备「${row.deviceName || row.id}」将被吊销，需重新认证后才能继续访问。`,
      okText: "强制下线",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.devices.revoke(row.id);
          message.success("已强制下线");
          await load();
        } catch (error) {
          message.error(getErrorMessage(error));
        }
      },
    });
  };

  const columns: TableColumnsType<DeviceItem> = [
    {
      title: "设备名 / 型号",
      key: "device",
      width: 220,
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{row.deviceName || "-"}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {row.model || "-"}
            {row.osVersion ? ` · ${row.osVersion}` : ""}
            {row.appVersion ? ` · v${row.appVersion}` : ""}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "平台",
      dataIndex: "platform",
      width: 100,
      render: (value: string) => value || "-",
    },
    {
      title: "客户端",
      dataIndex: "client",
      width: 110,
      render: (value: string) =>
        value ? <Tag color={CLIENT_COLORS[value] || "default"}>{value}</Tag> : "-",
    },
    {
      title: "账号",
      key: "account",
      width: 200,
      render: (_, row) => {
        if (!row.accountNickname && !row.accountEmail) return "-";
        return (
          <Space direction="vertical" size={0}>
            <span>{row.accountNickname || "-"}</span>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {row.accountEmail || "-"}
            </Typography.Text>
          </Space>
        );
      },
    },
    {
      title: "Key",
      dataIndex: "apiKeyName",
      width: 150,
      ellipsis: true,
      render: (value: string) => value || "-",
    },
    {
      title: "硬件证明",
      key: "attestation",
      width: 150,
      render: (_, row) => attestationTag(row.attestationStatus, row.attestationLevel),
    },
    {
      title: "风险",
      key: "risk",
      width: 210,
      render: (_, row) => {
        const meta = RISK_META[row.riskLevel] || {
          color: "default",
          label: row.riskLevel || "-",
        };
        return (
          <Space size={[4, 4]} wrap>
            <Tag color={meta.color}>{meta.label}</Tag>
            {(row.riskFlags || []).map((flag) => (
              <Tag key={flag} color="volcano">
                {flag}
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: "安装包校验",
      key: "install",
      width: 170,
      render: (_, row) => (
        <Space direction="vertical" size={2}>
          {row.installHashMatch ? (
            <Tag color="green">匹配</Tag>
          ) : (
            <Tag color="red">不匹配</Tag>
          )}
          {row.installSha256 ? (
            <Tooltip title={row.installSha256}>
              <Typography.Text code style={{ fontSize: 12 }}>
                {row.installSha256.slice(0, 12)}…
              </Typography.Text>
            </Tooltip>
          ) : null}
        </Space>
      ),
    },
    {
      title: "最近活跃",
      key: "lastSeen",
      width: 170,
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <span>{row.lastSeenAt ? formatTime(row.lastSeenAt, "MM-DD HH:mm:ss") : "-"}</span>
          {row.lastIp ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {row.lastIp}
            </Typography.Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (value: string) =>
        value === "active" ? (
          <Tag color="green">在用</Tag>
        ) : value === "revoked" ? (
          <Tag color="red">已下线</Tag>
        ) : (
          <Tag>{value || "-"}</Tag>
        ),
    },
    {
      title: "操作",
      key: "actions",
      width: 130,
      fixed: "right",
      render: (_, row) => (
        <Tooltip title={canManage ? "" : "需要设备管理权限"}>
          <Button
            type="link"
            size="small"
            danger
            disabled={!canManage || row.status === "revoked"}
            onClick={() => revoke(row)}
          >
            强制下线
          </Button>
        </Tooltip>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="设备管理"
        subtitle="查看终端与工作站设备绑定、硬件证明与风险状态，可对可疑设备强制下线"
      />
      <Card size="small" className="section-card" style={{ marginBottom: 16 }}>
        <Space size={12} wrap>
          <Input
            value={account}
            allowClear
            placeholder="账号（邮箱/昵称）"
            style={{ width: 190 }}
            onChange={(event) => {
              setAccount(event.target.value);
              setPage(1);
            }}
          />
          <Input
            value={apiKeyId}
            allowClear
            placeholder="API Key ID"
            style={{ width: 170 }}
            onChange={(event) => {
              setApiKeyId(event.target.value);
              setPage(1);
            }}
          />
          <Select
            value={client}
            style={{ width: 130 }}
            options={CLIENT_OPTIONS}
            onChange={(value) => {
              setClient(value);
              setPage(1);
            }}
          />
          <Select
            value={status}
            style={{ width: 150 }}
            options={STATUS_OPTIONS}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
          <Select
            value={attestationStatus}
            style={{ width: 160 }}
            options={ATTESTATION_OPTIONS}
            onChange={(value) => {
              setAttestationStatus(value);
              setPage(1);
            }}
          />
          <Select
            value={riskLevel}
            style={{ width: 150 }}
            options={RISK_OPTIONS}
            onChange={(value) => {
              setRiskLevel(value);
              setPage(1);
            }}
          />
          <Input
            value={keyword}
            allowClear
            placeholder="关键字（设备名/型号/IP/版本等）"
            style={{ width: 230 }}
            onChange={(event) => {
              setKeyword(event.target.value);
              setPage(1);
            }}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </Card>
      <Table<DeviceItem>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 1700 }}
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
