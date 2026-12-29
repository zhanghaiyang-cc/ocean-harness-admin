import { useCallback, useEffect, useState } from "react";
import { Button, Input, Select, Space, Table, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { ReloadOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { HandoffCase } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { setHandoffPendingCount } from "../utils/handoffEvents";

const KIND_LABEL: Record<string, string> = { refuse: "拒答", handoff: "转人工" };
const KIND_COLOR: Record<string, string> = { refuse: "default", handoff: "orange" };
const STATUS_LABEL: Record<string, string> = {
  pending_human: "待处理",
  in_progress: "处理中",
  completed: "已完成",
  closed: "已关闭",
};
const STATUS_COLOR: Record<string, string> = {
  pending_human: "orange",
  in_progress: "processing",
  completed: "success",
  closed: "default",
};
const STATUS_OPTIONS = [
  { value: "pending_human", label: "待处理" },
  { value: "in_progress", label: "处理中" },
  { value: "completed", label: "已完成" },
  { value: "closed", label: "已关闭" },
];
const OPEN_STATUSES = new Set(["pending_human", "in_progress"]);

export function HandoffCasesPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HandoffCase[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [status, setStatus] = useState("pending_human");
  const [kind, setKind] = useState("");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);

  const syncPendingCount = useCallback(async () => {
    try {
      const result = await api.handoffCases.pendingCount();
      setHandoffPendingCount(result.count);
    } catch {
      /* non-critical */
    }
  }, []);

  const load = useCallback(
    async (nextPage = page, nextPageSize = pageSize) => {
      setLoading(true);
      try {
        const res = await api.handoffCases.list({
          offset: (nextPage - 1) * nextPageSize,
          limit: nextPageSize,
          status,
          kind,
          keyword,
        });
        setItems(res.items);
        setTotal(res.total);
        void syncPendingCount();
      } catch (error) {
        message.error(getErrorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize, status, kind, keyword, syncPendingCount],
  );

  useEffect(() => {
    void load(page, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, status, kind]);

  const columns: ColumnsType<HandoffCase> = [
    {
      title: "单号",
      dataIndex: "case_public_id",
      render: (value: string) => <Typography.Text copyable>{value}</Typography.Text>,
    },
    {
      title: "类型",
      dataIndex: "kind",
      width: 90,
      render: (value: string) => (
        <Tag color={KIND_COLOR[value] ?? "blue"}>{KIND_LABEL[value] ?? value}</Tag>
      ),
    },
    { title: "原因码", dataIndex: "code", width: 140 },
    {
      title: "原因",
      dataIndex: "reason",
      ellipsis: true,
    },
    { title: "场景", dataIndex: "scenario_id", width: 140, ellipsis: true },
    { title: "会话", dataIndex: "session_id", width: 140, ellipsis: true },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (value: string) => (
        <Tag color={STATUS_COLOR[value] ?? "default"}>
          {STATUS_LABEL[value] ?? value}
        </Tag>
      ),
    },
    { title: "创建时间", dataIndex: "created_at", width: 180 },
    {
      title: "操作",
      key: "action",
      width: 100,
      render: (_, row) => {
        const open = OPEN_STATUSES.has(row.status);
        return (
          <Button
            type="link"
            size="small"
            disabled={!open}
            onClick={() => navigate(`/handoff-cases/${row.case_public_id}/process`)}
          >
            去处理
          </Button>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader title="人工干预" subtitle="拒答与转人工终止记录" />
      <Space style={{ marginBottom: 12 }} wrap>
        <Select
          allowClear
          placeholder="类型"
          style={{ width: 120 }}
          value={kind || undefined}
          onChange={(value) => {
            setKind(value ?? "");
            setPage(1);
          }}
          options={[
            { value: "refuse", label: "拒答" },
            { value: "handoff", label: "转人工" },
          ]}
        />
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
          placeholder="单号 / 原因关键词"
          style={{ width: 240 }}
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
      <Table<HandoffCase>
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
        scroll={{ x: 1100 }}
      />
    </div>
  );
}
