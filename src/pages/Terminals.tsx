import { useCallback, useEffect, useState } from "react";
import { Avatar, Button, Modal, Space, Table, Tag, Typography, message } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { TerminalApp } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { Can } from "../components/Can";
import { TerminalAppFormModal } from "../components/TerminalAppFormModal";
import { P } from "../auth/permissions";

const PLATFORM_LABELS: Record<string, string> = {
  android: "Android 系统",
  mac: "macOS 系统",
  win: "Windows 系统",
};

const PLATFORM_ORDER = ["android", "mac", "win"];

export function TerminalsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<TerminalApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TerminalApp | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.terminalApps.list();
      setItems(result.items);
    } catch (error) {
      setItems([]);
      console.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleActive = async (row: TerminalApp) => {
    try {
      await api.terminalApps.update(row.id, { is_active: !row.is_active });
      message.success(row.is_active ? "应用已下架" : "应用已上架");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const cleanup = async (row: TerminalApp) => {
    try {
      const result = await api.terminalApps.cleanup(row.id);
      message.success(
        `已清理应用：删除 ${result.deleted_releases} 条版本记录与 ${result.deleted_objects} 个 OSS 文件`,
      );
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const confirmCleanup = (row: TerminalApp) => {
    if (row.is_active) {
      Modal.warning({
        title: "无法清理应用",
        okText: "知道了",
        content:
          '当前应用状态为 "在架"，如果需要清理当前应用，请先下架应用。',
      });
      return;
    }
    Modal.confirm({
      title: `清理应用「${row.name}」？`,
      okText: "确认清理",
      okButtonProps: { danger: true },
      cancelText: "取消",
      content:
        "此操作会永久清空该应用的全部版本记录与 OSS 上保存的安装包，清理后下载地址将失效且不可恢复。",
      onOk: () => cleanup(row),
    });
  };

  return (
    <>
      <PageHeader
        title="终端应用"
        subtitle="可分发安装包的应用，按运行系统管理版本与下载地址"
        extra={
          <Can anyOf={[P.TERMINAL_MANAGE]}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              新建应用
            </Button>
          </Can>
        }
      />

      <Table<TerminalApp>
        rowKey="id"
        loading={loading}
        dataSource={items}
        pagination={false}
        locale={{ emptyText: "还没有应用，点击右上角新建" }}
        columns={[
          {
            title: "应用",
            width: 260,
            render: (_value, row) => (
              <a
                className="terminal-app-cell"
                onClick={() => navigate(`/terminals/${row.id}`)}
              >
                <Avatar shape="square" size={40} src={row.icon_display_url || undefined}>
                  {row.name.slice(0, 1)}
                </Avatar>
                <span>
                  <strong>{row.name}</strong>
                  <br />
                  <span className="dim small mono">{row.slug}</span>
                </span>
              </a>
            ),
          },
          {
            title: "应用描述",
            dataIndex: "description",
            render: (value: string) => (
              <Typography.Paragraph
                style={{ marginBottom: 0 }}
                ellipsis={{ rows: 2, expandable: true, symbol: "展开" }}
              >
                {value || "-"}
              </Typography.Paragraph>
            ),
          },
          {
            title: "运行系统",
            render: (_value, row) => {
              const supported = row.supported_platforms?.length
                ? row.supported_platforms
                : PLATFORM_ORDER;
              const platforms = PLATFORM_ORDER.filter(
                (platform) => supported.includes(platform),
              );
              return (
                <Space wrap>
                  {platforms.map((platform) => {
                    const entries = Object.entries(row.latest_by_platform || {}).filter(
                      ([key]) => key.startsWith(`${platform}:`),
                    );
                    return (
                      <Tag key={platform} color={entries.length ? "blue" : "default"}>
                        {PLATFORM_LABELS[platform] || platform}
                        {entries.length
                          ? ` · ${entries.map(([, release]) => release.version_name).join(" / ")}`
                          : " · 未发布"}
                      </Tag>
                    );
                  })}
                </Space>
              );
            },
          },
          {
            title: "版本数",
            dataIndex: "release_count",
            width: 90,
          },
          {
            title: "状态",
            width: 100,
            render: (_value, row) =>
              row.is_active ? <Tag color="green">在架</Tag> : <Tag>已下架</Tag>,
          },
          {
            title: "操作",
            width: 300,
            render: (_value, row) => (
              <Space wrap split="·">
                <Button
                  type="link"
                  size="small"
                  onClick={() => navigate(`/terminals/${row.id}`)}
                >
                  版本记录
                </Button>
                <Can anyOf={[P.TERMINAL_MANAGE]}>
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setEditing(row);
                      setFormOpen(true);
                    }}
                  >
                    编辑
                  </Button>
                  <Button type="link" size="small" onClick={() => void toggleActive(row)}>
                    {row.is_active ? "下架" : "上架"}
                  </Button>
                  <Button
                    type="link"
                    size="small"
                    danger
                    onClick={() => confirmCleanup(row)}
                  >
                    清理
                  </Button>
                </Can>
              </Space>
            ),
          },
        ]}
      />

      <TerminalAppFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => void load()}
      />
    </>
  );
}
