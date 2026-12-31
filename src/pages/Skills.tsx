import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Avatar,
  Button,
  Descriptions,
  Drawer,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { BookOutlined, UploadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { Skill } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { SkillUploadModal } from "../components/SkillUploadModal";
import { Can } from "../components/Can";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { formatBytes } from "../utils/clientReleaseUpload";
import { formatTime } from "../utils/format";

const STATUS_TAG: Record<string, { color: string; label: string }> = {
  ready: { color: "success", label: "可用" },
  pending: { color: "processing", label: "校验中" },
  failed: { color: "error", label: "校验失败" },
};

export function SkillsPage() {
  const { can } = useAuth();
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [updating, setUpdating] = useState<Skill | null>(null);
  const [detail, setDetail] = useState<Skill | null>(null);
  const pollTimer = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.skills.list("");
      setSkills(result.items);
      return result.items;
    } catch (error) {
      message.error(getErrorMessage(error));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll pending rows until they reach a terminal status.
  useEffect(() => {
    const pending = skills.filter((item) => item.status === "pending");
    if (!pending.length) {
      if (pollTimer.current) {
        window.clearInterval(pollTimer.current);
        pollTimer.current = null;
      }
      return;
    }
    if (pollTimer.current) return;
    pollTimer.current = window.setInterval(() => {
      void (async () => {
        const updates = await Promise.all(
          pending.map(async (item) => {
            try {
              const status = await api.skills.status(item.id);
              return { id: item.id, status: status.status, status_error: status.status_error };
            } catch {
              return null;
            }
          }),
        );
        const settled = updates.filter(
          (row): row is { id: string; status: string; status_error: string } =>
            row !== null && row.status !== "pending",
        );
        if (settled.length) void load();
      })();
    }, 2000);
    return () => {
      if (pollTimer.current) {
        window.clearInterval(pollTimer.current);
        pollTimer.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skills]);

  const deactivate = async (row: Skill) => {
    try {
      await api.skills.update(row.id, { is_active: false });
      message.success("已下架");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const remove = async (row: Skill) => {
    try {
      const result = await api.skills.remove(row.id);
      message.success(
        result.removed_key_grants || result.deleted_objects
          ? `已删除技能包（清理 ${result.deleted_objects} 个 OSS 文件、${result.removed_key_grants} 个 Key 授权）`
          : "已删除技能包",
      );
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const canDelete = (row: Skill) =>
    row.status === "failed" || (!row.is_active && row.status !== "pending");

  const download = async (row: Skill) => {
    try {
      const result = await api.skills.download(row.id);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const activate = async (row: Skill) => {
    try {
      await api.skills.update(row.id, { is_active: true });
      message.success("已上架");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const rows = useMemo(
    () => skills.map((row) => ({ ...row, key: row.id })),
    [skills],
  );

  return (
    <div>
      <PageHeader
        title="技能"
        subtitle="上传 SKILL.md 技能包（zip）并授权给 API Key，供工作站下载安装"
        extra={
          <Can anyOf={[P.SKILL_MANAGE]}>
            <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>
              上传技能包
            </Button>
          </Can>
        }
      />

      <Table<Skill>
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 1000 }}
        locale={{ emptyText: "还没有技能包，点击右上角上传" }}
        columns={[
          {
            title: "技能",
            dataIndex: "slug",
            width: 320,
            render: (slug: string | null, row) => (
              <Space size={10}>
                <Avatar shape="square" size={32} className="agent-avatar" icon={<BookOutlined />} />
                <div style={{ minWidth: 0 }}>
                  <div>
                    <strong>{row.display_name || slug || row.name}</strong>
                  </div>
                  <div className="cell-sub mono small">{slug || row.name}</div>
                  <Typography.Paragraph
                    className="cell-sub"
                    style={{ marginBottom: 0, maxWidth: 260 }}
                    ellipsis={{ rows: 1 }}
                  >
                    {row.description || "未填写描述"}
                  </Typography.Paragraph>
                </div>
              </Space>
            ),
          },
          {
            title: "版本",
            dataIndex: "version",
            width: 90,
            render: (value: string) => value || "-",
          },
          {
            title: "大小",
            dataIndex: "size_bytes",
            width: 100,
            render: (value: number) => (value ? formatBytes(value) : "-"),
          },
          {
            title: "校验状态",
            dataIndex: "status",
            width: 200,
            render: (value: string, row) => {
              const tag = STATUS_TAG[value] || { color: "default", label: value || "-" };
              return (
                <Space direction="vertical" size={0}>
                  <Tag color={tag.color}>{tag.label}</Tag>
                  {value === "failed" && row.status_error ? (
                    <Typography.Text type="danger" className="cell-sub">
                      {row.status_error}
                    </Typography.Text>
                  ) : null}
                </Space>
              );
            },
          },
          {
            title: "启用",
            dataIndex: "is_active",
            width: 90,
            render: (value: boolean) =>
              value ? <Tag color="success">启用</Tag> : <Tag color="default">已下架</Tag>,
          },
          {
            title: "操作",
            width: 320,
            render: (_, row) => (
              <Space size={0} wrap>
                <Button type="link" size="small" onClick={() => setDetail(row)}>
                  详情
                </Button>
                <Button
                  type="link"
                  size="small"
                  disabled={row.status !== "ready" || !row.oss_key}
                  onClick={() => void download(row)}
                >
                  下载
                </Button>
                {can(P.SKILL_MANAGE) ? (
                  <Button
                    type="link"
                    size="small"
                    disabled={row.status === "pending"}
                    onClick={() => setUpdating(row)}
                  >
                    更新
                  </Button>
                ) : null}
                {can(P.SKILL_MANAGE) ? (
                  row.is_active ? (
                    <Popconfirm
                      title="下架该技能包？工作站将不再显示"
                      onConfirm={() => void deactivate(row)}
                    >
                      <Button type="link" size="small" danger>
                        下架
                      </Button>
                    </Popconfirm>
                  ) : (
                    <Popconfirm
                      title="上架该技能包？"
                      description="上架后已授权该技能的 Key 可在工作站重新看到并下载"
                      onConfirm={() => void activate(row)}
                    >
                      <Button type="link" size="small">
                        上架
                      </Button>
                    </Popconfirm>
                  )
                ) : null}
                {can(P.SKILL_MANAGE) && canDelete(row) ? (
                  <Popconfirm
                    title="删除该技能包？"
                    description="删除后不可恢复，将同步清理各 API Key 的该技能授权与 OSS 上的 zip 文件"
                    okText="删除"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => void remove(row)}
                  >
                    <Button type="link" size="small" danger>
                      删除
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]}
      />

      <Drawer
        open={detail !== null}
        title={detail ? detail.slug || detail.name : "技能详情"}
        width={720}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="技能名">
                {detail.display_name || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="标识">
                {detail.slug || detail.name}
              </Descriptions.Item>
              <Descriptions.Item label="版本">{detail.version || "-"}</Descriptions.Item>
              <Descriptions.Item label="大小">
                {detail.size_bytes ? formatBytes(detail.size_bytes) : "-"}
              </Descriptions.Item>
              <Descriptions.Item label="校验状态">
                <Tag
                  color={STATUS_TAG[detail.status || ""]?.color}
                >
                  {STATUS_TAG[detail.status || ""]?.label || detail.status || "-"}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="启用状态">
                {detail.is_active ? <Tag color="success">启用</Tag> : <Tag color="default">已下架</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="文件名" span={2}>
                {detail.file_name || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="SHA-256" span={2}>
                <Typography.Text copyable className="mono">
                  {detail.sha256 || "-"}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="上传时间">{formatTime(detail.created_at)}</Descriptions.Item>
              <Descriptions.Item label="更新时间">{formatTime(detail.updated_at)}</Descriptions.Item>
              <Descriptions.Item label="描述" span={2}>
                <div style={{ whiteSpace: "pre-wrap" }}>{detail.description || "-"}</div>
              </Descriptions.Item>
              {detail.status === "failed" && detail.status_error ? (
                <Descriptions.Item label="校验错误" span={2}>
                  <Typography.Text type="danger">{detail.status_error}</Typography.Text>
                </Descriptions.Item>
              ) : null}
            </Descriptions>
            <div>
              <Typography.Text strong>SKILL.md 内容</Typography.Text>
              <pre
                style={{
                  marginTop: 8,
                  padding: 12,
                  borderRadius: 8,
                  background: "#f6f8fa",
                  maxHeight: 480,
                  overflow: "auto",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  fontSize: 12,
                }}
              >
                {detail.content || "（无内容）"}
              </pre>
            </div>
          </Space>
        ) : null}
      </Drawer>

      <SkillUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => {
          setUploadOpen(false);
          void load();
        }}
      />

      <SkillUploadModal
        open={updating !== null}
        editing={
          updating
            ? {
                id: updating.id,
                slug: updating.slug,
                displayName: updating.display_name,
                version: updating.version,
              }
            : null
        }
        onClose={() => setUpdating(null)}
        onUploaded={() => {
          setUpdating(null);
          void load();
        }}
      />
    </div>
  );
}
