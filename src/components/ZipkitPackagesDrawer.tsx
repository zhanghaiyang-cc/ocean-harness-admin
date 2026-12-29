import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
  message,
} from "antd";
import {
  DownloadOutlined,
  ReloadOutlined,
  SettingOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import type { UploadFile } from "antd";
import { api, getErrorMessage } from "../api";
import type { Binding, ToolInfo, ZipkitLog, ZipkitPackage } from "../api/types";
import { ToolConfigModal } from "./ToolConfigModal";
import { CopyableId } from "./CopyableId";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { formatTime } from "../utils/format";

const STATUS_COLOR: Record<string, string> = {
  installed: "green",
  installing: "blue",
  failed: "red",
  stopped: "default",
  draining: "orange",
};

export function ZipkitPackagesDrawer({
  open,
  scenarioId,
  canBind = false,
  onClose,
}: {
  open: boolean;
  scenarioId?: string;
  canBind?: boolean;
  onClose: () => void;
}) {
  const { can } = useAuth();
  const canManage = can(P.TOOLKIT_MANAGE);
  const bindMode = Boolean(scenarioId);
  const [items, setItems] = useState<ZipkitPackage[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [bindingBusy, setBindingBusy] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [remark, setRemark] = useState("");
  const [logsPkg, setLogsPkg] = useState<ZipkitPackage | null>(null);
  const [logs, setLogs] = useState<ZipkitLog[]>([]);
  const [configTarget, setConfigTarget] = useState<ToolInfo | null>(null);
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [form] = Form.useForm();

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const result = await api.zipkitPackages.list();
      setItems(result.items);
      setEnabled(result.enabled);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadTools = useCallback(async () => {
    try {
      const catalog = await api.tools.catalog();
      setTools(catalog.items.filter((tool) => tool.capability_type === "mcp_tool"));
    } catch {
      // 配置入口依赖目录；失败时静默，主列表仍可用。
    }
  }, []);

  const loadBindings = useCallback(async () => {
    if (!scenarioId) return;
    try {
      const result = await api.tools.listBindings(scenarioId);
      setBindings(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  }, [scenarioId]);

  useEffect(() => {
    if (!open) return;
    void load();
    void loadTools();
    void loadBindings();
  }, [open, load, loadTools, loadBindings]);

  const toolBySlug = useMemo(() => {
    const map = new Map<string, ToolInfo>();
    tools.forEach((tool) => {
      const prefix = tool.id.split("_");
      if (prefix[0] === "ext" && prefix[1]) {
        if (!map.has(prefix[1])) map.set(prefix[1], tool);
      }
    });
    return map;
  }, [tools]);

  const toolsBySlug = useMemo(() => {
    const map = new Map<string, ToolInfo[]>();
    tools.forEach((tool) => {
      const prefix = tool.id.split("_");
      if (prefix[0] === "ext" && prefix[1]) {
        const list = map.get(prefix[1]) ?? [];
        list.push(tool);
        map.set(prefix[1], list);
      }
    });
    return map;
  }, [tools]);

  const bindingByToolId = useMemo(
    () => new Map(bindings.filter((row) => !row.slot).map((row) => [row.tool_id, row])),
    [bindings],
  );

  const pollTask = useCallback(
    async (taskId: string) => {
      for (let attempt = 0; attempt < 300; attempt += 1) {
        const task = await api.zipkitPackages.task(taskId);
        if (task.status === "failed") {
          throw new Error(task.error || "安装失败");
        }
        if (task.status === "installed") {
          return task;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      throw new Error("安装超时，请稍后在列表中刷新查看");
    },
    [],
  );

  const submitUpload = async () => {
    if (!fileList.length) {
      message.warning("请选择工具包 zip");
      return;
    }
    const raw = fileList[0]?.originFileObj as File | undefined;
    if (!raw) return;
    setUploading(true);
    try {
      const { task_id } = await api.zipkitPackages.upload(raw, remark.trim());
      message.info("已开始安装，正在创建运行环境…");
      await pollTask(task_id);
      message.success("工具包安装完成");
      setUploadOpen(false);
      setFileList([]);
      setRemark("");
      form.resetFields();
      await load();
      await loadTools();
    } catch (error) {
      message.error(getErrorMessage(error), 8);
    } finally {
      setUploading(false);
    }
  };

  const activate = async (pkg: ZipkitPackage, version: string) => {
    setBusy(pkg.pkg_id);
    try {
      await api.zipkitPackages.activate(pkg.pkg_id, version);
      message.success(`已切换到 ${version}`);
      await load(true);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusy("");
    }
  };

  const toggle = async (pkg: ZipkitPackage, next: boolean) => {
    setBusy(pkg.pkg_id);
    try {
      await api.zipkitPackages.toggle(pkg.pkg_id, next);
      await load(true);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusy("");
    }
  };

  const restart = async (pkg: ZipkitPackage) => {
    setBusy(pkg.pkg_id);
    try {
      await api.zipkitPackages.restart(pkg.pkg_id);
      message.success("已重启");
      await load(true);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusy("");
    }
  };

  const remove = async (pkg: ZipkitPackage) => {
    setBusy(pkg.pkg_id);
    try {
      await api.zipkitPackages.remove(pkg.pkg_id, false);
      message.success("已卸载（绑定与配置保留）");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBusy("");
    }
  };

  const purge = async (pkg: ZipkitPackage) => {
    setBusy(pkg.pkg_id);
    try {
      await api.zipkitPackages.remove(pkg.pkg_id, true);
      message.success("已清除");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error), 8);
    } finally {
      setBusy("");
    }
  };

  const exportPkg = async (pkg: ZipkitPackage) => {
    try {
      const blob = await api.zipkitPackages.exportBlob(pkg.pkg_id, pkg.active_version);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${pkg.pkg_id}-${pkg.active_version || "active"}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openLogs = async (pkg: ZipkitPackage) => {
    setLogsPkg(pkg);
    setLogs([]);
    try {
      const result = await api.zipkitPackages.logs(pkg.pkg_id);
      setLogs(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openConfig = (pkg: ZipkitPackage) => {
    const tool = toolBySlug.get(pkg.slug);
    if (!tool) {
      message.warning("尚未探测到该工具包的工具，请稍后重试或检查安装状态");
      return;
    }
    setConfigTarget(tool);
  };

  const pkgTools = (pkg: ZipkitPackage) => toolsBySlug.get(pkg.slug) ?? [];

  const bindTool = async (toolId: string) => {
    if (!scenarioId) return;
    setBindingBusy(toolId);
    try {
      const row = await api.tools.bind(scenarioId, { tool_id: toolId });
      setBindings((prev) => [...prev, row]);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBindingBusy("");
    }
  };

  const unbindTool = async (toolId: string, bindingId: number) => {
    if (!scenarioId) return;
    setBindingBusy(toolId);
    try {
      await api.tools.unbind(scenarioId, bindingId);
      setBindings((prev) => prev.filter((row) => row.id !== bindingId));
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setBindingBusy("");
    }
  };

  const bindPackage = async (pkg: ZipkitPackage, bind: boolean) => {
    if (!scenarioId) return;
    const list = pkgTools(pkg);
    const targets = list.filter((tool) =>
      bind ? !bindingByToolId.has(tool.id) : bindingByToolId.has(tool.id),
    );
    if (!targets.length) return;
    setBindingBusy(pkg.pkg_id);
    try {
      for (const tool of targets) {
        if (bind) {
          const created = await api.tools.bind(scenarioId, { tool_id: tool.id });
          setBindings((prev) => [...prev, created]);
        } else {
          const binding = bindingByToolId.get(tool.id);
          if (!binding) continue;
          await api.tools.unbind(scenarioId, binding.id);
          setBindings((prev) => prev.filter((item) => item.id !== binding.id));
        }
      }
    } catch (error) {
      message.error(getErrorMessage(error));
      await loadBindings();
    } finally {
      setBindingBusy("");
    }
  };

  const pkgBindState = (pkg: ZipkitPackage): "all" | "none" | "mixed" => {
    const list = pkgTools(pkg);
    if (!list.length) return "none";
    const bound = list.filter((tool) => bindingByToolId.has(tool.id)).length;
    if (bound === 0) return "none";
    if (bound === list.length) return "all";
    return "mixed";
  };

  return (
    <Drawer
      open={open}
      width={1080}
      title="MCP 工具包"
      onClose={onClose}
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
          {canManage ? (
            <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>
              上传工具包
            </Button>
          ) : null}
        </Space>
      }
    >
      {!enabled ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="工具包服务未启用"
          description="服务端未配置 OH_ZIPKIT_TOKEN，工具包功能不可用。"
        />
      ) : null}

      <Table<ZipkitPackage>
        rowKey="pkg_id"
        size="middle"
        loading={loading}
        dataSource={items}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: "还没有上传工具包" }}
        expandable={{
          expandedRowRender: (pkg) => (
            <Table<ToolInfo>
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={pkgTools(pkg)}
              locale={{ emptyText: "尚未探测到该工具包的工具" }}
              columns={[
                {
                  title: "工具",
                  width: 260,
                  render: (_, tool) => (
                    <div>
                      <div>{tool.name}</div>
                      <div className="cell-sub">
                        <CopyableId value={tool.id} head={12} tail={8} />
                      </div>
                    </div>
                  ),
                },
                {
                  title: "说明",
                  dataIndex: "description",
                  ellipsis: true,
                  render: (value: string) => (
                    <Typography.Text type="secondary">{value || "—"}</Typography.Text>
                  ),
                },
                ...(bindMode
                  ? [
                      {
                        title: "操作",
                        width: 100,
                        render: (_: unknown, tool: ToolInfo) => {
                          const binding = bindingByToolId.get(tool.id);
                          return (
                            <Button
                              type="link"
                              size="small"
                              danger={Boolean(binding)}
                              loading={bindingBusy === tool.id}
                              disabled={!canBind}
                              onClick={() =>
                                binding
                                  ? void unbindTool(tool.id, binding.id)
                                  : void bindTool(tool.id)
                              }
                            >
                              {binding ? "解绑" : "绑定"}
                            </Button>
                          );
                        },
                      },
                    ]
                  : []),
              ]}
            />
          ),
        }}
        columns={[
          {
            title: "名称",
            width: 200,
            render: (_, row) => (
              <div>
                <Typography.Text strong>{row.name || row.pkg_id}</Typography.Text>
                <div className="cell-sub mono">
                  {row.pkg_id} · slug {row.slug}
                </div>
              </div>
            ),
          },
          {
            title: "版本",
            width: 150,
            render: (_, row) =>
              row.versions.length ? (
                <Select
                  size="small"
                  value={row.active_version}
                  disabled={!canManage || busy === row.pkg_id}
                  style={{ width: 120 }}
                  onChange={(version) => void activate(row, version)}
                  options={row.versions.map((item) => ({
                    value: item.version,
                    label: `${item.version}${item.installed_at ? ` · ${formatTime(item.installed_at, "MM-DD HH:mm")}` : ""}`,
                  }))}
                />
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              ),
          },
          {
            title: "状态",
            width: 130,
            render: (_, row) => (
              <Space size={4} wrap>
                <Tag color={STATUS_COLOR[row.status] || "default"}>{row.status || "unknown"}</Tag>
                {row.last_error ? (
                  <Tooltip title={row.last_error}>
                    <Tag color="red">异常</Tag>
                  </Tooltip>
                ) : null}
              </Space>
            ),
          },
          {
            title: "端口",
            width: 80,
            render: (_, row) => (row.port ? <span className="mono">{row.port}</span> : "—"),
          },
          {
            title: bindMode ? "工具" : "工具数",
            width: bindMode ? 90 : 80,
            render: (_, row) =>
              bindMode
                ? `${pkgTools(row).filter((tool) => bindingByToolId.has(tool.id)).length} / ${pkgTools(row).length}`
                : row.tool_count,
          },
          {
            title: "绑定场景",
            width: 90,
            render: (_, row) => row.bound_scenario_ids.length || "—",
          },
          {
            title: "启用",
            width: 80,
            render: (_, row) =>
              canManage ? (
                <Switch
                  size="small"
                  checked={row.enabled}
                  loading={busy === row.pkg_id}
                  onChange={(checked) => void toggle(row, checked)}
                />
              ) : (
                <Tag color={row.enabled ? "green" : "default"}>
                  {row.enabled ? "已启用" : "已停用"}
                </Tag>
              ),
          },
          {
            title: "操作",
            width: bindMode ? 110 : 300,
            render: (_, row) => {
              if (bindMode) {
                const state = pkgBindState(row);
                if (state === "none") {
                  return (
                    <Button
                      type="link"
                      size="small"
                      loading={bindingBusy === row.pkg_id}
                      disabled={!canBind || !pkgTools(row).length}
                      onClick={() => void bindPackage(row, true)}
                    >
                      绑定
                    </Button>
                  );
                }
                return (
                  <Button
                    type="link"
                    size="small"
                    danger
                    loading={bindingBusy === row.pkg_id}
                    disabled={!canBind}
                    onClick={() => void bindPackage(row, false)}
                  >
                    解绑
                  </Button>
                );
              }
              return canManage ? (
                <Space split={<Divider type="vertical" />} size={0}>
                  {toolBySlug.has(row.slug) ? (
                    <Tooltip title="录入 API Key 等配置（复用 MCP 工具配置）">
                      <Button
                        type="link"
                        size="small"
                        icon={<SettingOutlined />}
                        onClick={() => openConfig(row)}
                      />
                    </Tooltip>
                  ) : null}
                  <Button type="link" size="small" onClick={() => void restart(row)}>
                    重启
                  </Button>
                  <Button type="link" size="small" onClick={() => void openLogs(row)}>
                    日志
                  </Button>
                  <Button type="link" size="small" onClick={() => void exportPkg(row)}>
                    <DownloadOutlined /> 导出
                  </Button>
                  <Popconfirm
                    title="卸载后运行进程停止，但绑定、密钥与版本目录保留，可重新上传恢复"
                    onConfirm={() => void remove(row)}
                  >
                    <Button type="link" size="small" danger>
                      卸载
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title="清除将删除该工具包的服务行、工具行与配置，且不可恢复"
                    description={
                      row.bound_scenario_ids.length
                        ? `仍被场景绑定：${row.bound_scenario_ids.join(", ")}，请先改绑`
                        : undefined
                    }
                    okButtonProps={{ danger: true }}
                    onConfirm={() => void purge(row)}
                  >
                    <Button type="link" size="small" danger>
                      清除
                    </Button>
                  </Popconfirm>
                </Space>
              ) : null;
            },
          },
        ]}
      />

      <Modal
        open={uploadOpen}
        title="上传工具包"
        confirmLoading={uploading}
        okText={uploading ? "安装中…" : "上传并安装"}
        cancelText="取消"
        onCancel={() => (uploading ? undefined : setUploadOpen(false))}
        onOk={() => void submitUpload()}
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="工具包代码将在独立进程中执行"
          description="请仅上传可信代码。工具包以独立进程与独立依赖环境运行，但其代码与主服务属于同一系统用户，并非安全沙箱。"
        />
        <Form form={form} layout="vertical">
          <Form.Item label="工具包 zip" required>
            <Upload
              accept=".zip"
              maxCount={1}
              fileList={fileList}
              beforeUpload={() => false}
              onChange={({ fileList: next }) => setFileList(next.slice(-1))}
            >
              <Button icon={<UploadOutlined />}>选择 zip 文件</Button>
            </Upload>
          </Form.Item>
          <Form.Item label="备注（可选）">
            <Input
              value={remark}
              maxLength={80}
              placeholder="本次上传说明"
              onChange={(event) => setRemark(event.target.value)}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        open={logsPkg !== null}
        width={720}
        title={logsPkg ? `执行日志：${logsPkg.name || logsPkg.pkg_id}` : "执行日志"}
        onClose={() => setLogsPkg(null)}
      >
        <Table<ZipkitLog>
          rowKey={(row) => `${row.ts}-${row.tool}-${row.duration_ms}`}
          size="small"
          dataSource={logs}
          pagination={{ pageSize: 30 }}
          locale={{ emptyText: "暂无调用记录" }}
          columns={[
            { title: "时间", dataIndex: "ts", width: 160 },
            { title: "工具", dataIndex: "tool", width: 160 },
            {
              title: "状态",
              dataIndex: "status",
              width: 90,
              render: (value: string) => (
                <Tag color={value === "ok" ? "green" : "red"}>{value || "—"}</Tag>
              ),
            },
            { title: "耗时", dataIndex: "duration_ms", width: 80, render: (v: number) => `${v}ms` },
            {
              title: "错误",
              dataIndex: "error",
              render: (value: string) => (
                <Typography.Text type={value ? "danger" : "secondary"} ellipsis={{ tooltip: value }}>
                  {value || "—"}
                </Typography.Text>
              ),
            },
          ]}
        />
      </Drawer>

      <ToolConfigModal
        tool={configTarget}
        onClose={() => setConfigTarget(null)}
        onSaved={() => void loadTools()}
      />
    </Drawer>
  );
}