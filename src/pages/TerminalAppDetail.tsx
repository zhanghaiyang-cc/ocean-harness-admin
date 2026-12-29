import { useCallback, useEffect, useState } from "react";
import {
  Avatar,
  Button,
  Card,
  Descriptions,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { ArrowLeftOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { ClientRelease, TerminalApp, TerminalAppPlatform } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { Can } from "../components/Can";
import { ReleaseUploadModal } from "../components/ReleaseUploadModal";
import { TerminalAppFormModal } from "../components/TerminalAppFormModal";
import { P } from "../auth/permissions";
import { formatTime } from "../utils/format";
import { formatBytes } from "../utils/clientReleaseUpload";

const PLATFORM_LABELS: Record<string, string> = {
  android: "Android 系统",
  mac: "macOS 系统",
  win: "Windows 系统",
};

const ARCHES_BY_PLATFORM: Record<string, string[]> = {
  android: ["any"],
  mac: ["arm64", "x64", "any"],
  win: ["arm64", "x64", "any"],
};

export function TerminalAppDetailPage() {
  const navigate = useNavigate();
  const { appId = "" } = useParams();
  const [app, setApp] = useState<TerminalApp | null>(null);
  const [releases, setReleases] = useState<ClientRelease[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadPlatform, setUploadPlatform] = useState("android");
  const [uploadArch, setUploadArch] = useState("any");
  const [editOpen, setEditOpen] = useState(false);

  const load = useCallback(async () => {
    if (!appId) return;
    setLoading(true);
    try {
      const [detail, list] = await Promise.all([
        api.terminalApps.get(appId),
        api.clientReleases.list({ app_id: appId, offset: 0, limit: 100 }),
      ]);
      setApp(detail);
      setReleases(list.items);
    } catch (error) {
      message.error(getErrorMessage(error));
      setApp(null);
    } finally {
      setLoading(false);
    }
  }, [appId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleActive = async () => {
    if (!app) return;
    try {
      await api.terminalApps.update(app.id, { is_active: !app.is_active });
      message.success(app.is_active ? "应用已下架" : "应用已上架");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const cleanup = async () => {
    if (!app) return;
    try {
      const result = await api.terminalApps.cleanup(app.id);
      message.success(
        `已清理应用：删除 ${result.deleted_releases} 条版本记录与 ${result.deleted_objects} 个 OSS 文件`,
      );
      navigate("/terminals");
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const confirmCleanup = () => {
    if (!app) return;
    if (app.is_active) {
      Modal.warning({
        title: "无法清理应用",
        okText: "知道了",
        content:
          '当前应用状态为 "在架"，如果需要清理当前应用，请先下架应用。',
      });
      return;
    }
    Modal.confirm({
      title: `清理应用「${app.name}」？`,
      okText: "确认清理",
      okButtonProps: { danger: true },
      cancelText: "取消",
      content:
        "此操作会永久清空该应用的全部版本记录与 OSS 上保存的安装包，清理后下载地址将失效且不可恢复。",
      onOk: cleanup,
    });
  };

  const unpublish = async (release: ClientRelease) => {
    try {
      await api.clientReleases.unpublish(release.id);
      message.success("版本已下架");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const republish = async (release: ClientRelease) => {
    try {
      await api.clientReleases.republish(release.id);
      message.success("版本已重新上架");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openUpload = (platform = "android", arch = "any") => {
    setUploadPlatform(platform);
    setUploadArch(arch);
    setUploadOpen(true);
  };

  const platformRows = (): TerminalAppPlatform[] => app?.platforms || [];

  const latestFor = (platform: string, arch: string): ClientRelease | undefined =>
    platformRows().find((item) => item.platform === platform && item.arch === arch)?.latest;

  const downloadUrlFor = (platform: string, arch: string): string =>
    app?.download_urls?.[platform]?.[arch] ||
    `/open/v1/download/apps/${app?.slug || ""}/${platform}/${arch}/latest`;

  const copyDownloadUrl = async (path: string) => {
    const fullUrl = `${window.location.origin}${path}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      } else {
        const area = document.createElement("textarea");
        area.value = fullUrl;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (!ok) throw new Error("copy failed");
      }
      message.success("下载地址已复制");
    } catch {
      message.error("复制失败，请手动复制：" + fullUrl);
    }
  };

  return (
    <>
      <PageHeader
        title={app ? app.name : "应用详情"}
        subtitle={app ? `应用标识 ${app.slug} · ${app.is_active ? "在架" : "已下架"}` : ""}
        extra={
          <Space size={16}>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/terminals")}>
              返回
            </Button>
            <Can anyOf={[P.TERMINAL_MANAGE]}>
              {app ? (
                <>
                  <Button onClick={() => setEditOpen(true)}>编辑应用</Button>
                  <Button onClick={() => void toggleActive()}>
                    {app.is_active ? "下架" : "上架"}
                  </Button>
                  <Button danger onClick={confirmCleanup}>
                    清理
                  </Button>
                </>
              ) : null}
            </Can>
          </Space>
        }
      />

      {app ? (
        <Card className="section-card" style={{ marginBottom: 16 }}>
          <Space align="start" size={16} style={{ width: "100%" }}>
            <Avatar shape="square" size={64} src={app.icon_display_url || undefined}>
              {app.name.slice(0, 1)}
            </Avatar>
            <Descriptions column={2} size="small" style={{ flex: 1 }}>
              <Descriptions.Item label="应用名">{app.name}</Descriptions.Item>
              <Descriptions.Item label="应用标识">{app.slug}</Descriptions.Item>
              <Descriptions.Item label="应用状态">
                {app.is_active ? <Tag color="green">在架</Tag> : <Tag>已下架</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="支持的操作系统">
                {app.supported_platforms
                  .map((platform) => PLATFORM_LABELS[platform] || platform)
                  .join(" / ") || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="包名 / bundle id">
                {app.package_name || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="版本号来源说明">
                {app.version_source_notes || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="简介" span={2}>
                {app.description || "-"}
              </Descriptions.Item>
              <Descriptions.Item label="长描述 / 应用介绍" span={2}>
                <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                  {app.long_description || "-"}
                </Typography.Paragraph>
              </Descriptions.Item>
            </Descriptions>
          </Space>
        </Card>
      ) : null}

      {(["android", "mac", "win"] as const)
        .filter((platform) => !app || app.supported_platforms.includes(platform))
        .map((platform) => {
        const platformReleases = releases.filter((item) => item.platform === platform);
        return (
          <Card
            key={platform}
            className="section-card"
            style={{ marginBottom: 16 }}
            title={PLATFORM_LABELS[platform] || platform}
            extra={
              <Can anyOf={[P.TERMINAL_MANAGE]}>
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => openUpload(platform, platform === "android" ? "any" : "arm64")}
                  disabled={!app}
                >
                  发布新版本
                </Button>
              </Can>
            }
          >
            <Space direction="vertical" size={8} style={{ width: "100%" }}>
              <Space wrap>
                {ARCHES_BY_PLATFORM[platform].map((arch) => {
                  const latest = latestFor(platform, arch);
                  const url = downloadUrlFor(platform, arch);
                  return (
                    <Space key={arch} size={8}>
                      <Tag>{arch === "any" ? "通用" : arch}</Tag>
                      {latest ? (
                        <Button
                          type="link"
                          size="small"
                          style={{ padding: 0 }}
                          onClick={() => void copyDownloadUrl(url)}
                        >
                          下载最新版 {latest.version_name}
                        </Button>
                      ) : (
                        <span className="dim small">尚未发布</span>
                      )}
                    </Space>
                  );
                })}
              </Space>

              <Table<ClientRelease>
                rowKey="id"
                size="small"
                loading={loading}
                dataSource={platformReleases}
                pagination={false}
                locale={{ emptyText: "还没有发布过版本" }}
                columns={[
                  {
                    title: "版本",
                    width: 200,
                    render: (_value, row) => (
                      <Space>
                        <strong>{row.version_name}</strong>
                        <span className="dim small">({row.version_code})</span>
                        {row.is_published ? <Tag color="green">已发布</Tag> : <Tag>已下架</Tag>}
                      </Space>
                    ),
                  },
                  { title: "架构", dataIndex: "arch", width: 90 },
                  {
                    title: "更新内容",
                    dataIndex: "release_notes",
                    render: (value: string) => (
                      <Typography.Paragraph
                        style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}
                        ellipsis={{ rows: 2, expandable: true, symbol: "展开" }}
                      >
                        {value || "-"}
                      </Typography.Paragraph>
                    ),
                  },
                  {
                    title: "安装包",
                    width: 200,
                    render: (_value, row) => (
                      <span>
                        {formatBytes(row.size_bytes)} · {row.file_ext}
                        <br />
                        <span className="dim small mono">{row.sha256.slice(0, 16)}…</span>
                      </span>
                    ),
                  },
                  {
                    title: "发布时间",
                    width: 170,
                    render: (_value, row) => formatTime(row.updated_at),
                  },
                  {
                    title: "操作",
                    width: 180,
                    render: (_value, row) => (
                      <Space split="·">
                        {row.is_published ? (
                          <a href={row.download_url} target="_blank" rel="noreferrer">
                            下载
                          </a>
                        ) : (
                          <span className="dim">不可下载</span>
                        )}
                        <Can anyOf={[P.TERMINAL_MANAGE]}>
                          {row.is_published ? (
                            <Popconfirm
                              title="下架这个版本？"
                              description="下架后不会再作为最新版本，OSS 上的文件保留。"
                              onConfirm={() => void unpublish(row)}
                            >
                              <Button type="link" size="small" danger>
                                下架
                              </Button>
                            </Popconfirm>
                          ) : (
                            <Popconfirm
                              title="重新上架这个版本？"
                              description="重新上架后该版本可再次作为最新版本对外提供下载。"
                              onConfirm={() => void republish(row)}
                            >
                              <Button type="link" size="small">
                                重新上架
                              </Button>
                            </Popconfirm>
                          )}
                        </Can>
                      </Space>
                    ),
                  },
                ]}
              />
            </Space>
          </Card>
        );
      })}

      <ReleaseUploadModal
        open={uploadOpen}
        appId={app?.id}
        appName={app?.name}
        platform={uploadPlatform}
        arch={uploadArch}
        onClose={() => setUploadOpen(false)}
        onSaved={() => void load()}
      />

      <TerminalAppFormModal
        open={editOpen}
        editing={app}
        onClose={() => setEditOpen(false)}
        onSaved={() => void load()}
      />
    </>
  );
}
