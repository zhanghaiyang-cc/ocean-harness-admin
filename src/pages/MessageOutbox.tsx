import { useCallback, useEffect, useState } from "react";
import { Button, Input, Popconfirm, Select, Space, Table, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { CheckCircleOutlined, CloseCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { MessageOutboxItem } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { formatTime } from "../utils/format";

const STATUS_LABEL: Record<string, string> = {
  pending: "待消费",
  completed: "已完成",
  cancelled: "已取消",
};
const STATUS_COLOR: Record<string, string> = {
  pending: "orange",
  completed: "success",
  cancelled: "default",
};
const STATUS_OPTIONS = [
  { value: "pending", label: "待消费" },
  { value: "completed", label: "已完成" },
  { value: "cancelled", label: "已取消" },
];

export function MessageOutboxPage() {
  const { can } = useAuth();
  const canManage = can(P.SESSION_MANAGE);
  const [items, setItems] = useState<MessageOutboxItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [status, setStatus] = useState("pending");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<number | null>(null);

  const load = useCallback(
    async (nextPage = page, nextPageSize = pageSize) => {
      setLoading(true);
      try {
        const res = await api.messageOutbox.list({
          offset: (nextPage - 1) * nextPageSize,
          limit: nextPageSize,
          status,
          keyword,
        });
        setItems(res.items);
        setTotal(res.total);
      } catch (error) {
        message.error(getErrorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize, status, keyword],
  );

  useEffect(() => {
    void load(page, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, status]);

  const act = async (row: MessageOutboxItem, action: "complete" | "cancel") => {
    setActingId(row.id);
    try {
      if (action === "complete") {
        await api.messageOutbox.complete(row.id);
        message.success("已完成，消息已写入会话");
      } else {
        await api.messageOutbox.cancel(row.id);
        message.success("已取消该消息");
      }
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setActingId(null);
    }
  };

  const columns: ColumnsType<MessageOutboxItem> = [
    {
      title: "ID",
      dataIndex: "id",
      width: 80,
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (value: string) => (
        <Tag color={STATUS_COLOR[value] ?? "default"}>{STATUS_LABEL[value] ?? value}</Tag>
      ),
    },
    {
      title: "消息内容",
      dataIndex: "content",
      ellipsis: true,
      render: (value: string) => <span style={{ whiteSpace: "pre-wrap" }}>{value}</span>,
    },
    {
      title: "处理单",
      dataIndex: "case_id",
      width: 190,
      render: (value: string) => (value ? <CopyableId value={value} /> : "-"),
    },
    {
      title: "会话",
      dataIndex: "session_id",
      width: 170,
      render: (value: string, row) => (
        <Space direction="vertical" size={0}>
          <CopyableId value={value} />
          {row.session_title ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {row.session_title}
            </Typography.Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: "发送人",
      dataIndex: "operator_name",
      width: 110,
      render: (value: string, row) => value || row.operator_id || "-",
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      width: 170,
      render: (value: string) => formatTime(value),
    },
    {
      title: "操作",
      key: "action",
      width: 160,
      fixed: "right",
      render: (_, row) => {
        if (row.status !== "pending") {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {row.status === "completed" && row.consumed_at
                ? `完成于 ${formatTime(row.consumed_at, "MM-DD HH:mm")}`
                : row.cancelled_at
                  ? `取消于 ${formatTime(row.cancelled_at, "MM-DD HH:mm")}`
                  : "-"}
            </Typography.Text>
          );
        }
        if (!canManage) return "-";
        return (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              icon={<CheckCircleOutlined />}
              loading={actingId === row.id}
              onClick={() => void act(row, "complete")}
            >
              完成
            </Button>
            <Popconfirm
              title="确认取消该消息？"
              description="取消后不会再进入会话消息"
              onConfirm={() => void act(row, "cancel")}
              disabled={actingId === row.id}
            >
              <Button
                type="link"
                size="small"
                danger
                icon={<CloseCircleOutlined />}
                disabled={actingId === row.id}
              >
                取消
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="消息消费"
        subtitle="运营以 Agent 身份发送给用户的消息；完成才会写入会话，取消则不发送"
      />
      <Space style={{ marginBottom: 12 }} wrap>
        <Select
          allowClear
          placeholder="状态"
          style={{ width: 130 }}
          value={status || undefined}
          onChange={(value) => {
            setStatus(value ?? "");
            setPage(1);
          }}
          options={STATUS_OPTIONS}
        />
        <Input.Search
          allowClear
          placeholder="消息内容 / 处理单号 / 发送人"
          style={{ width: 260 }}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(1);
            void load(1, pageSize);
          }}
        />
        <Button icon={<ReloadOutlined />} onClick={() => void load()}>
          刷新
        </Button>
      </Space>
      <Table<MessageOutboxItem>
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={items}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (value) => `共 ${value} 条`,
          onChange: (nextPage, nextPageSize) => {
            setPage(nextPage);
            setPageSize(nextPageSize);
          },
        }}
        scroll={{ x: 1200 }}
      />
    </div>
  );
}
