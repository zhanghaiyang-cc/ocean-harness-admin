import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Drawer, Input, Space, Table, Tag, Typography, message } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { Binding, ToolInfo } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { CopyableId } from "./CopyableId";
import { ToolDetailDrawer } from "./ToolDetailDrawer";
import { matchTool, resultModeLabel } from "./toolMeta";

/**
 * 内置 MCP 工具（origin=code）详情面板。与外部 / Hub / 工具包抽屉并列，
 * 在场景上下文中逐工具绑定 / 解绑；非场景上下文只读浏览。
 */
export function BuiltinToolsDrawer({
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
  const canManage = can(P.MCP_MANAGE);
  const bindMode = Boolean(scenarioId);
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [bindingBusy, setBindingBusy] = useState("");
  const [detail, setDetail] = useState<ToolInfo | null>(null);

  const bindingByToolId = useMemo(
    () => new Map(bindings.filter((row) => !row.slot).map((row) => [row.tool_id, row])),
    [bindings],
  );

  const loadTools = useCallback(async () => {
    setLoading(true);
    try {
      const catalog = await api.tools.catalog();
      setTools(
        catalog.items.filter(
          (tool) => tool.capability_type === "mcp_tool" && (tool.origin || "code") === "code",
        ),
      );
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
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
    void loadTools();
    void loadBindings();
  }, [open, loadTools, loadBindings]);

  const filtered = useMemo(
    () => tools.filter((tool) => matchTool(tool, keyword)),
    [tools, keyword],
  );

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

  return (
    <Drawer
      open={open}
      width={1000}
      title="内置 MCP 工具"
      onClose={onClose}
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void loadTools()}>
            刷新
          </Button>
        </Space>
      }
    >
      <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Input.Search
          allowClear
          placeholder="搜索名称 / 标识 / 用途"
          style={{ width: 280 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <Typography.Text type="secondary">
          {bindMode
            ? `正在为场景绑定内置工具，已绑定 ${bindings.filter((row) => !row.slot).length} 个`
            : "平台代码内置、由主进程直接执行的工具"}
        </Typography.Text>
      </div>

      <Table<ToolInfo>
        rowKey="id"
        size="middle"
        loading={loading}
        dataSource={filtered}
        tableLayout="fixed"
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: "没有匹配的内置工具" }}
        onRow={(row) => ({ onClick: () => setDetail(row), style: { cursor: "pointer" } })}
        columns={[
          {
            title: "工具",
            width: 260,
            render: (_, row) => (
              <div>
                <div>{row.name}</div>
                <div className="cell-sub">
                  <CopyableId value={row.id} head={12} tail={8} />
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
          {
            title: "结果模式",
            dataIndex: "result_mode",
            width: 110,
            render: (value: string) => <Tag color="geekblue">{resultModeLabel(value)}</Tag>,
          },
          {
            title: "操作",
            width: bindMode ? 100 : 80,
            render: (_, row) => {
              if (!bindMode) {
                return (
                  <Button
                    type="link"
                    size="small"
                    onClick={(event) => {
                      event.stopPropagation();
                      setDetail(row);
                    }}
                  >
                    详情
                  </Button>
                );
              }
              const binding = bindingByToolId.get(row.id);
              return (
                <Button
                  type="link"
                  size="small"
                  danger={Boolean(binding)}
                  loading={bindingBusy === row.id}
                  disabled={!canBind}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (binding) void unbindTool(row.id, binding.id);
                    else void bindTool(row.id);
                  }}
                >
                  {binding ? "解绑" : "绑定"}
                </Button>
              );
            },
          },
        ]}
      />

      <ToolDetailDrawer
        tool={detail}
        canEdit={canManage}
        onClose={() => setDetail(null)}
        onSaved={(toolId, resultMode) => {
          setTools((prev) =>
            prev.map((item) => (item.id === toolId ? { ...item, result_mode: resultMode } : item)),
          );
          setDetail((prev) =>
            prev && prev.id === toolId ? { ...prev, result_mode: resultMode } : prev,
          );
        }}
      />
    </Drawer>
  );
}