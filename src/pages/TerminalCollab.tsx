import { useCallback, useEffect, useState } from "react";
import { Badge, Input, Space, Table, Tag, Tooltip, Typography } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import { PageHeader } from "../components/PageHeader";

interface CollabWorkstation {
  deviceId: string;
  name: string;
  online: boolean;
  collabEnabled: boolean;
  lastHeartbeatAt: string | null;
}

interface CollabPresenceRow {
  userId: string;
  externalRef: string | null;
  name: string;
  apiKeyName: string;
  workstations: CollabWorkstation[];
  workstationOnline: boolean;
  appOnline: boolean;
  appLastHeartbeatAt: string | null;
}

function formatTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", { hour12: false });
}

function OnlineDot({ online }: { online: boolean }) {
  return (
    <Space size={6}>
      <Badge status={online ? "success" : "default"} />
      <span>{online ? "在线" : "离线"}</span>
    </Space>
  );
}

export function TerminalCollabPage() {
  const [items, setItems] = useState<CollabPresenceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 20;

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const result = await api.collab.presence({ keyword, offset, limit });
        setItems(result.items);
        setTotal(result.total);
      } catch (error) {
        if (!silent) console.error(getErrorMessage(error));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [keyword, offset],
  );

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(true), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div>
      <PageHeader
        title="终端协作"
        subtitle="按终端用户展示工作台与 App 的在线状态；在线判定为最近 90 秒内有心跳。"
        extra={
          <Space>
            <Input.Search
              placeholder="搜索用户 ID / 业务 ID"
              allowClear
              style={{ width: 240 }}
              onSearch={(value) => {
                setOffset(0);
                setKeyword(value.trim());
              }}
            />
            <Tooltip title="刷新">
              <ReloadOutlined onClick={() => void load()} />
            </Tooltip>
          </Space>
        }
      />
      <Table<CollabPresenceRow>
        rowKey="userId"
        loading={loading}
        dataSource={items}
        pagination={{
          current: Math.floor(offset / limit) + 1,
          pageSize: limit,
          total,
          showSizeChanger: false,
          onChange: (page) => setOffset((page - 1) * limit),
        }}
        columns={[
          {
            title: "用户",
            dataIndex: "name",
            render: (_, row) => (
              <Space direction="vertical" size={0}>
                <Typography.Text strong>{row.name || row.externalRef || row.userId}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {row.externalRef || row.userId}
                </Typography.Text>
              </Space>
            ),
          },
          { title: "API Key", dataIndex: "apiKeyName", render: (value: string) => value || "—" },
          {
            title: "工作台",
            dataIndex: "workstationOnline",
            render: (_, row) => {
              if (row.workstations.length === 0) {
                return <Typography.Text type="secondary">未注册</Typography.Text>;
              }
              return (
                <Space direction="vertical" size={2}>
                  {row.workstations.map((device) => (
                    <Tooltip
                      key={device.deviceId}
                      title={`最近心跳：${formatTime(device.lastHeartbeatAt)}${device.collabEnabled ? "" : " · 协作未开启"}`}
                    >
                      <Space size={6}>
                        <Badge status={device.online ? "success" : "default"} />
                        <span>{device.name || device.deviceId.slice(0, 8)}</span>
                        {!device.collabEnabled && <Tag>协作关</Tag>}
                      </Space>
                    </Tooltip>
                  ))}
                </Space>
              );
            },
          },
          {
            title: "App",
            dataIndex: "appOnline",
            render: (online: boolean, row) => (
              <Tooltip title={`最近心跳：${formatTime(row.appLastHeartbeatAt)}`}>
                <OnlineDot online={online} />
              </Tooltip>
            ),
          },
        ]}
      />
    </div>
  );
}