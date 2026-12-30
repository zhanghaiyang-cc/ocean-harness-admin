import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Divider, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Typography, message } from "antd";
import {
  ApiOutlined,
  AppstoreOutlined,
  ArrowLeftOutlined,
  CloudServerOutlined,
  DeploymentUnitOutlined,
  EditOutlined,
  PlusOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { Binding, McpGroup, Scenario, ToolInfo } from "../api/types";
import { McpServersDrawer } from "../components/McpServersDrawer";
import { BuiltinToolsDrawer } from "../components/BuiltinToolsDrawer";
import { ZipkitPackagesDrawer } from "../components/ZipkitPackagesDrawer";
import { CopyableId } from "../components/CopyableId";
import { PageHeader } from "../components/PageHeader";
import { ToolConfigModal } from "../components/ToolConfigModal";
import { ToolDetailDrawer } from "../components/ToolDetailDrawer";
import { matchTool, originLabel, resultModeLabel, sortTags } from "../components/toolMeta";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const ORIGIN_COLOR: Record<string, string> = {
  code: "blue",
  knowledge_base: "cyan",
  builtin_mcp: "geekblue",
  external_mcp: "purple",
  agent_scenario: "gold",
};

const MAX_TAG_LENGTH = 20;
const MAX_TAGS_PER_TOOL = 20;

const hasConfig = (tool: ToolInfo) =>
  Object.keys(tool.config_schema?.properties || {}).length > 0;

export function McpToolsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { can, isSuperuser } = useAuth();
  const scenarioId = searchParams.get("scenario_id") || "";
  const groupIdParam = searchParams.get("group_id") || "";
  const effectiveScenarioId = can(P.AGENT_VIEW) ? scenarioId : "";
  const canBind = can(P.AGENT_MANAGE) && can(P.MCP_VIEW);
  const canManage = can(P.MCP_MANAGE);
  const canSeeToolkit = can(P.TOOLKIT_VIEW);
  // 发布组暂只对超级管理员开放，与后端 require_superuser 保持一致。
  const groupId = isSuperuser ? groupIdParam : "";
  const groupMode = Boolean(groupId);
  const returnToGroups = useRef(false);
  const [items, setItems] = useState<ToolInfo[]>([]);
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [activeGroup, setActiveGroup] = useState<McpGroup | null>(null);
  const [groupToolSaving, setGroupToolSaving] = useState("");
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<ToolInfo | null>(null);
  const [configTool, setConfigTool] = useState<ToolInfo | null>(null);
  const [savingToolId, setSavingToolId] = useState("");
  const [serversScope, setServersScope] = useState<"external" | "builtin" | null>(null);
  const [builtinOpen, setBuiltinOpen] = useState(false);
  const [toolkitOpen, setToolkitOpen] = useState(false);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [tagEditor, setTagEditor] = useState<ToolInfo | null>(null);
  const [tagDraft, setTagDraft] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [savingTags, setSavingTags] = useState(false);
  const [renamingTag, setRenamingTag] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const renamingRef = useRef(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [groups, setGroups] = useState<import("../api/types").McpGroup[]>([]);
  const [publishableIds, setPublishableIds] = useState<Set<string>>(new Set());
  const [groupEditor, setGroupEditor] = useState<import("../api/types").McpGroup | null>(null);
  const [groupEditorOpen, setGroupEditorOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupEnabled, setGroupEnabled] = useState(false);
  const [groupSaving, setGroupSaving] = useState(false);

  const loadGroups = async () => {
    setGroupsLoading(true);
    try {
      const result = await api.mcpGroups.list();
      setGroups(result.items);
      setPublishableIds(new Set(result.tools.map((tool) => tool.id)));
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setGroupsLoading(false);
    }
  };

  const loadActiveGroup = useCallback(async () => {
    if (!groupId) {
      setActiveGroup(null);
      return;
    }
    try {
      const result = await api.mcpGroups.list();
      setPublishableIds(new Set(result.tools.map((tool) => tool.id)));
      const found = result.items.find((item) => item.id === groupId) || null;
      if (!found) {
        message.error("发布组不存在或已被删除");
        navigate("/tools", { replace: true });
        return;
      }
      setActiveGroup(found);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  }, [groupId, navigate]);

  const saveGroupTools = async (nextToolIds: string[]) => {
    if (!activeGroup) return;
    await api.mcpGroups.update(activeGroup.id, {
      name: activeGroup.name,
      enabled: activeGroup.enabled,
      tool_ids: nextToolIds,
    });
    setActiveGroup({ ...activeGroup, tool_ids: nextToolIds });
  };

  const bindGroupTool = async (tool: ToolInfo) => {
    if (!activeGroup) return;
    setGroupToolSaving(tool.id);
    try {
      await saveGroupTools(Array.from(new Set([...activeGroup.tool_ids, tool.id])));
      message.success(`已绑定「${tool.name}」`);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setGroupToolSaving("");
    }
  };

  const unbindGroupTool = async (tool: ToolInfo) => {
    if (!activeGroup) return;
    if (activeGroup.enabled && activeGroup.tool_ids.length === 1) {
      message.warning("启用中的发布组至少保留一个工具，请先在发布管理里停用该组");
      return;
    }
    setGroupToolSaving(tool.id);
    try {
      await saveGroupTools(activeGroup.tool_ids.filter((id) => id !== tool.id));
      message.success(`已解绑「${tool.name}」`);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setGroupToolSaving("");
    }
  };

  const openGroups = () => {
    setGroupsOpen(true);
    void loadGroups();
  };

  const openGroupEditor = (group?: import("../api/types").McpGroup) => {
    setGroupEditor(group || null);
    setGroupEditorOpen(true);
    setGroupName(group?.name || "");
    setGroupEnabled(group?.enabled ?? false);
  };

  const openGroupTools = (group: import("../api/types").McpGroup) => {
    setGroupsOpen(false);
    navigate(`/tools?group_id=${encodeURIComponent(group.id)}`);
  };

  const backToGroups = () => {
    returnToGroups.current = true;
    navigate("/tools", { replace: true });
  };

  const saveGroup = async () => {
    const name = groupName.trim();
    if (!name) {
      message.warning("请输入发布组名称");
      return;
    }
    if (groupEnabled && !(groupEditor?.tool_ids || []).length) {
      message.warning("请先在发布组中绑定至少一个工具，再启用该组");
      return;
    }
    setGroupSaving(true);
    try {
      const payload = {
        name,
        enabled: groupEnabled,
        tool_ids: groupEditor?.tool_ids || [],
      };
      if (groupEditor) await api.mcpGroups.update(groupEditor.id, payload);
      else await api.mcpGroups.create(payload);
      message.success(groupEditor ? "发布组已保存" : "发布组已创建");
      setGroupEditor(null);
      setGroupEditorOpen(false);
      await loadGroups();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setGroupSaving(false);
    }
  };

  const removeGroup = async (group: import("../api/types").McpGroup) => {
    try {
      await api.mcpGroups.remove(group.id);
      message.success("发布组已删除");
      await loadGroups();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const toggleGroup = async (group: import("../api/types").McpGroup, enabled: boolean) => {
    if (enabled && !group.tool_ids.length) {
      message.warning("请先为该发布组绑定工具，再启用");
      return;
    }
    try {
      await api.mcpGroups.update(group.id, { name: group.name, enabled, tool_ids: group.tool_ids });
      setGroups((prev) => prev.map((item) => item.id === group.id ? { ...item, enabled } : item));
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const groupConfig = (group: import("../api/types").McpGroup) => JSON.stringify({
    mcpServers: {
      [`ocean_${group.id.replace(/-/g, '').slice(0, 16)}`]: {
        url: `${new URL(import.meta.env.VITE_API_BASE || '/api', window.location.href).origin}/v1/mcp/${group.id}`,
        headers: { Authorization: "Bearer <YOUR_API_KEY>" },
      },
    },
  }, null, 2);

  const copyGroupConfig = async (group: import("../api/types").McpGroup) => {
    try {
      await navigator.clipboard.writeText(groupConfig(group));
      message.success("MCP 配置已复制");
    } catch {
      message.error("复制失败，请手动复制");
    }
  };
  const loadBindings = useCallback(async () => {
    if (!effectiveScenarioId) return;
    const bindingData = await api.tools.listBindings(effectiveScenarioId);
    setBindings(bindingData.items);
  }, [effectiveScenarioId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [catalog, bindingData, scenarioData] = await Promise.all([
        api.tools.catalog(),
        effectiveScenarioId
          ? api.tools.listBindings(effectiveScenarioId)
          : Promise.resolve({ items: [] }),
        effectiveScenarioId ? api.scenarios.get(effectiveScenarioId) : Promise.resolve(null),
      ]);
      setItems(catalog.items.filter((tool) => tool.capability_type === "mcp_tool"));
      setAllTags(sortTags(catalog.all_tags || []));
      setBindings(bindingData.items);
      setScenario(scenarioData);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [effectiveScenarioId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadActiveGroup();
  }, [loadActiveGroup]);

  useEffect(() => {
    if (groupMode || !returnToGroups.current) return;
    returnToGroups.current = false;
    openGroups();
  }, [groupMode]);

  const filtered = useMemo(() => {
    // 发布组绑定视图只列可发布池里的工具；已在组内但已下线/关闭暴露的保留展示，便于解绑。
    const source = groupMode
      ? items.filter(
          (tool) =>
            publishableIds.has(tool.id) || (activeGroup?.tool_ids.includes(tool.id) ?? false),
        )
      : items;
    const matched = source.filter((tool) => matchTool(tool, keyword));
    if (!tagFilter.length) return matched;
    return matched.filter((tool) => {
      const tags = tool.tags || [];
      return tagFilter.every((tag) => tags.includes(tag));
    });
  }, [items, keyword, tagFilter, groupMode, publishableIds, activeGroup]);

  const tagDirty = useMemo(() => {
    if (!tagEditor) return false;
    const before = sortTags(tagEditor.tags || []);
    const after = sortTags(tagDraft);
    return before.length !== after.length || before.some((tag, index) => tag !== after[index]);
  }, [tagEditor, tagDraft]);

  const suggestedTags = useMemo(
    () => allTags.filter((tag) => !tagDraft.some((item) => item.toLowerCase() === tag.toLowerCase())),
    [allTags, tagDraft],
  );

  const filterTagOptions = useMemo(() => {
    const visible = new Set(items.flatMap((tool) => tool.tags || []));
    return allTags.filter((tag) => visible.has(tag));
  }, [allTags, items]);

  const bindingByToolId = useMemo(
    () =>
      new Map(
        bindings.filter((binding) => !binding.slot).map((binding) => [binding.tool_id, binding]),
      ),
    [bindings],
  );

  const bindTool = async (tool: ToolInfo) => {
    if (!effectiveScenarioId || !canBind) return;
    setSavingToolId(tool.id);
    try {
      await api.tools.bind(effectiveScenarioId, { tool_id: tool.id });
      message.success(`已绑定「${tool.name}」`);
      await loadBindings();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingToolId("");
    }
  };

  const unbindTool = async (binding: Binding) => {
    if (!effectiveScenarioId || !canBind) return;
    setSavingToolId(binding.tool_id);
    try {
      await api.tools.unbind(effectiveScenarioId, binding.id);
      message.success(`已解绑「${binding.title}」`);
      await loadBindings();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingToolId("");
    }
  };

  const openTagEditor = (tool: ToolInfo) => {
    setTagEditor(tool);
    setTagDraft(sortTags(tool.tags || []));
    setTagInput("");
    setRenamingTag(null);
    setRenameDraft("");
  };

  const addTags = (raw: string) => {
    const incoming = raw
      .split(/[,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (!incoming.length) return;
    const next = [...tagDraft];
    incoming.forEach((tag) => {
      if (tag.length > MAX_TAG_LENGTH) {
        message.warning(`标签最多 ${MAX_TAG_LENGTH} 个字符`);
        return;
      }
      if (next.some((item) => item.toLowerCase() === tag.toLowerCase())) return;
      if (next.length >= MAX_TAGS_PER_TOOL) {
        message.warning(`每个工具最多 ${MAX_TAGS_PER_TOOL} 个标签`);
        return;
      }
      next.push(tag);
    });
    setTagDraft(sortTags(next));
    setTagInput("");
  };

  const removeTag = (target: string) => {
    setTagDraft((prev) => prev.filter((tag) => tag !== target));
  };

  const startRename = (tag: string) => {
    setRenamingTag(tag);
    setRenameDraft(tag);
  };

  const cancelRename = () => {
    setRenamingTag(null);
    setRenameDraft("");
  };

  const commitRename = async () => {
    if (!renamingTag || renamingRef.current) return;
    const oldTag = renamingTag;
    const target = renameDraft.trim();
    if (!target) {
      message.warning("标签名不能为空");
      return;
    }
    if (target.length > MAX_TAG_LENGTH) {
      message.warning(`标签最多 ${MAX_TAG_LENGTH} 个字符`);
      return;
    }
    if (target === oldTag) {
      cancelRename();
      return;
    }
    renamingRef.current = true;
    setRenaming(true);
    try {
      const result = await api.tools.renameTag(oldTag, target);
      const replaceTag = (tags: string[]) =>
        sortTags(Array.from(new Set(tags.map((tag) => (tag === result.old_tag ? result.new_tag : tag)))));
      setItems((prev) =>
        prev.map((item) =>
          (item.tags || []).includes(result.old_tag)
            ? { ...item, tags: replaceTag(item.tags || []) }
            : item,
        ),
      );
      setTagEditor((prev) =>
        prev && (prev.tags || []).includes(result.old_tag)
          ? { ...prev, tags: replaceTag(prev.tags || []) }
          : prev,
      );
      setAllTags((prev) =>
        sortTags(Array.from(new Set(prev.map((tag) => (tag === result.old_tag ? result.new_tag : tag))))),
      );
      setTagDraft((prev) => replaceTag(prev));
      setTagFilter((prev) => replaceTag(prev));
      message.success(
        `已将「${result.old_tag}」重命名为「${result.new_tag}」，同步 ${result.affected_tools.length} 个工具`,
      );
      cancelRename();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      renamingRef.current = false;
      setRenaming(false);
    }
  };

  const saveTags = async () => {
    if (!tagEditor) return;
    setSavingTags(true);
    try {
      const result = await api.tools.setTags(tagEditor.id, tagDraft);
      setItems((prev) =>
        prev.map((item) => (item.id === result.tool_id ? { ...item, tags: sortTags(result.tags) } : item)),
      );
      setAllTags(sortTags(Array.from(new Set([...allTags, ...result.tags]))));
      message.success("标签已保存");
      setTagEditor(null);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSavingTags(false);
    }
  };

  const renameField = (key: string) => (
    <Input
      key={key}
      size="small"
      autoFocus
      className="tag-rename-input"
      value={renameDraft}
      maxLength={MAX_TAG_LENGTH}
      disabled={renaming}
      onChange={(event) => setRenameDraft(event.target.value)}
      onPressEnter={() => void commitRename()}
      onBlur={() => void commitRename()}
      onKeyDown={(event) => {
        if (event.key === "Escape") cancelRename();
      }}
    />
  );

  return (
    <div>
      {effectiveScenarioId ? (
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          style={{ paddingLeft: 0, marginBottom: 6 }}
          onClick={() => navigate(`/scenarios/${effectiveScenarioId}?tab=tools`)}
        >
          返回场景详情
        </Button>
      ) : null}

      {groupMode ? null : (
        <PageHeader
          title="MCP 工具"
          subtitle={
            effectiveScenarioId
              ? `正在为场景「${scenario?.name || effectiveScenarioId}」选择工具，已绑定 ${bindingByToolId.size} 个；绑定后由计划器编排执行`
              : `共 ${items.length} 个工具可被场景绑定，绑定后由计划器编排执行`
          }
          extra={
            <div className="tool-source-grid">
              <Button icon={<ApiOutlined />} onClick={() => setBuiltinOpen(true)}>
                内置 MCP 工具
              </Button>
              <Button icon={<DeploymentUnitOutlined />} onClick={() => setServersScope("builtin")}>
                MCP Hub
              </Button>
              <Button icon={<CloudServerOutlined />} onClick={() => setServersScope("external")}>
                外部 MCP 工具
              </Button>
              {canSeeToolkit ? (
                <Button icon={<AppstoreOutlined />} onClick={() => setToolkitOpen(true)}>
                  MCP 工具包
                </Button>
              ) : (
                <span />
              )}
            </div>
          }
        />
      )}

      {groupMode ? (
        <PageHeader
          title="MCP 工具"
          subtitle={`正在编辑发布组「${activeGroup?.name || groupId}」，已绑定 ${activeGroup?.tool_ids.length ?? 0} 个工具；对外地址 /v1/mcp/${groupId}`}
          extra={
            <Button icon={<ArrowLeftOutlined />} onClick={backToGroups}>
              返回
            </Button>
          }
        />
      ) : null}

      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索名称 / 标识 / 用途 / 标签"
          style={{ width: 300 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        {filterTagOptions.length ? (
          <Select
            mode="multiple"
            allowClear
            placeholder="按标签筛选"
            style={{ minWidth: 190, maxWidth: 320 }}
            value={tagFilter}
            onChange={setTagFilter}
            options={filterTagOptions.map((tag) => ({ label: tag, value: tag }))}
            maxTagCount="responsive"
          />
        ) : null}
        {isSuperuser && !groupMode && (
          <Button icon={<SettingOutlined />} onClick={openGroups}>发布管理</Button>
        )}
        <Typography.Text className="toolbar-note">当前 {filtered.length} 项</Typography.Text>
      </div>

      <Table<ToolInfo>
        rowKey="id"
        loading={loading}
        dataSource={filtered}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        scroll={{ x: groupMode ? 1380 : effectiveScenarioId ? 1350 : 1260 }}
        tableLayout="fixed"
        onRow={(row) => ({ onClick: () => setSelected(row), style: { cursor: "pointer" } })}
        columns={[
          {
            title: "名称",
            dataIndex: "name",
            width: 200,
            render: (value: string, row) => (
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span
                  className="stat-icon"
                  style={{
                    flex: "0 0 auto",
                    width: 32,
                    height: 32,
                    fontSize: 14,
                    color: "#1677ff",
                    background: "#e8f2ff",
                  }}
                >
                  <ApiOutlined />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                    <Typography.Text
                      ellipsis={{ tooltip: value }}
                      style={{ display: "block", flex: 1, minWidth: 0 }}
                    >
                      {value}
                    </Typography.Text>
                    {hasConfig(row) && canManage ? (
                      <Tooltip title={row.config_configured ? "修改配置" : "填写 API Key"}>
                        <Button
                          type="text"
                          size="small"
                          aria-label={`配置 ${value}`}
                          icon={<SettingOutlined />}
                          onClick={(event) => {
                            event.stopPropagation();
                            setConfigTool(row);
                          }}
                          style={{
                            flex: "0 0 auto",
                            width: 22,
                            height: 22,
                            padding: 0,
                            color: "#1677ff",
                          }}
                        />
                      </Tooltip>
                    ) : null}
                  </div>
                  <div className="cell-sub">
                    {row.hidden_from_search ? "内部工具" : "模型可调用"}
                    {hasConfig(row) && !row.config_configured ? " · 待配置" : ""}
                  </div>
                </div>
              </div>
            ),
          },
          {
            title: "标识",
            dataIndex: "id",
            width: 200,
            render: (value: string) => <CopyableId value={value} head={12} tail={8} />,
          },
          {
            title: "说明",
            dataIndex: "description",
            width: 350,
            render: (value: string) => (
              <Typography.Paragraph
                type="secondary"
                ellipsis={{ rows: 2, tooltip: value }}
                style={{ marginBottom: 0 }}
              >
                {value}
              </Typography.Paragraph>
            ),
          },
          {
            title: "来源",
            dataIndex: "origin",
            width: 130,
            render: (value: string, row) => (
              <Tooltip title={row.origin_name || undefined}>
                <Tag color={ORIGIN_COLOR[value] || "default"}>{originLabel(value)}</Tag>
              </Tooltip>
            ),
          },
          {
            title: "结果模式",
            dataIndex: "result_mode",
            width: 120,
            render: (value: string) => <Tag color="geekblue">{resultModeLabel(value)}</Tag>,
          },
          {
            title: "标签",
            width: 200,
            render: (_, row) => {
              const tags = sortTags(row.tags || []);
              if (!canManage) {
                return tags.length ? (
                  <Space size={[4, 4]} wrap>
                    {tags.map((tag) => (
                      <Tag key={tag} color="blue" style={{ margin: 0 }}>
                        {tag}
                      </Tag>
                    ))}
                  </Space>
                ) : (
                  <Typography.Text type="secondary">-</Typography.Text>
                );
              }
              return (
                <button
                  type="button"
                  className="tag-cell"
                  title={tags.length ? "编辑标签" : "添加标签"}
                  onClick={(event) => {
                    event.stopPropagation();
                    openTagEditor(row);
                  }}
                >
                  {tags.length ? (
                    tags.map((tag) => (
                      <Tag key={tag} color="blue" style={{ margin: 0 }}>
                        {tag}
                      </Tag>
                    ))
                  ) : (
                    <span className="tag-empty">
                      <PlusOutlined /> 添加标签
                    </span>
                  )}
                  {tags.length ? <EditOutlined className="tag-edit-icon" /> : null}
                </button>
              );
            },
          },
          ...(groupMode
            ? [
                {
                  title: "发布组绑定",
                  width: 120,
                  render: (_: unknown, row: ToolInfo) => {
                    const bound = activeGroup?.tool_ids.includes(row.id) ?? false;
                    return (
                      <Space
                        size={0}
                        onClick={(event) => event.stopPropagation()}
                      >
                        {bound ? (
                          <Button
                            type="link"
                            size="small"
                            danger
                            loading={groupToolSaving === row.id}
                            onClick={() => void unbindGroupTool(row)}
                          >
                            解绑
                          </Button>
                        ) : (
                          <Button
                            type="link"
                            size="small"
                            loading={groupToolSaving === row.id}
                            onClick={() => void bindGroupTool(row)}
                          >
                            绑定
                          </Button>
                        )}
                      </Space>
                    );
                  },
                },
              ]
            : []),
          {
            title: "操作",
            width: effectiveScenarioId ? 180 : 90,
            render: (_, row) => {
              const binding = bindingByToolId.get(row.id);
              return (
                <Space
                  split={<Divider type="vertical" />}
                  size={0}
                  onClick={(event) => event.stopPropagation()}
                >
                  <Button type="link" size="small" onClick={() => setSelected(row)}>
                    详情
                  </Button>
                  {effectiveScenarioId && canBind ? (
                    binding ? (
                      <Button
                        type="link"
                        size="small"
                        danger
                        loading={savingToolId === row.id}
                        onClick={() => void unbindTool(binding)}
                      >
                        解绑
                      </Button>
                    ) : (
                      <Button
                        type="link"
                        size="small"
                        loading={savingToolId === row.id}
                        onClick={() => void bindTool(row)}
                      >
                        绑定
                      </Button>
                    )
                  ) : null}
                </Space>
              );
            },
          },
        ]}
      />

      <Modal
        open={tagEditor !== null}
        title={
          <div className="tag-modal-title">
            <span>编辑标签</span>
            {tagEditor ? <span className="tag-modal-subject">{tagEditor.name}</span> : null}
          </div>
        }
        okText="保存"
        cancelText="取消"
        confirmLoading={savingTags}
        okButtonProps={{ disabled: !tagDirty }}
        onCancel={() => setTagEditor(null)}
        onOk={() => void saveTags()}
        destroyOnHidden
      >
        <div className="tag-editor">
          <div className="tag-editor-label">
            已选标签
            <span className="tag-editor-count">
              {tagDraft.length} / {MAX_TAGS_PER_TOOL}
            </span>
          </div>
          <div className="tag-editor-selected">
            {tagDraft.length ? (
              tagDraft.map((tag) =>
                renamingTag === tag ? (
                  renameField(`rename-selected-${tag}`)
                ) : (
                  <Tag key={tag} color="blue" closable onClose={() => removeTag(tag)}>
                    {tag}
                    <button
                      type="button"
                      className="tag-rename-btn"
                      title="重命名标签（同步所有工具）"
                      onClick={() => startRename(tag)}
                    >
                      <EditOutlined />
                    </button>
                  </Tag>
                ),
              )
            ) : (
              <span className="tag-editor-empty">暂无标签，在下方输入或直接选择已有标签</span>
            )}
          </div>
          <div className="tag-add-row">
            <Input
              value={tagInput}
              maxLength={MAX_TAG_LENGTH}
              placeholder="输入新标签名称"
              onChange={(event) => setTagInput(event.target.value)}
              onPressEnter={(event) => {
                if (event.nativeEvent.isComposing) return;
                addTags(tagInput);
              }}
              allowClear
            />
            <Button icon={<PlusOutlined />} disabled={!tagInput.trim()} onClick={() => addTags(tagInput)}>
              添加
            </Button>
          </div>
          <div className="tag-editor-hint">按回车或逗号可连续添加，单个标签最多 {MAX_TAG_LENGTH} 个字符。</div>
          {suggestedTags.length ? (
            <>
              <div className="tag-editor-label" style={{ marginTop: 16 }}>
                已有标签
              </div>
              <div className="tag-suggestions">
                {suggestedTags.map((tag) =>
                  renamingTag === tag ? (
                    renameField(`rename-suggested-${tag}`)
                  ) : (
                    <Tag key={tag} className="tag-suggestion" onClick={() => addTags(tag)}>
                      {tag}
                      <button
                        type="button"
                        className="tag-rename-btn"
                        title="重命名标签（同步所有工具）"
                        onClick={(event) => {
                          event.stopPropagation();
                          startRename(tag);
                        }}
                      >
                        <EditOutlined />
                      </button>
                    </Tag>
                  ),
                )}
              </div>
            </>
          ) : null}
          <div className="tag-modal-note">
            标签仅用于后台筛选，不会进入模型可见的工具说明；点击铅笔可重命名，改名会同步所有使用该标签的工具。
          </div>
        </div>
      </Modal>

      <ToolDetailDrawer
        tool={selected}
        canEdit={canManage}
        onClose={() => setSelected(null)}
        onSaved={(toolId, resultMode) => {
          setItems((prev) =>
            prev.map((item) => (item.id === toolId ? { ...item, result_mode: resultMode } : item)),
          );
          setSelected((prev) =>
            prev && prev.id === toolId ? { ...prev, result_mode: resultMode } : prev,
          );
        }}
      />

      <Modal
        open={groupsOpen}
        title="MCP 分组发布管理"
        width={900}
        footer={null}
        onCancel={() => setGroupsOpen(false)}
        destroyOnHidden
      >
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openGroupEditor()}>
              新建发布组
            </Button>
            <Typography.Text type="secondary">对外地址为 /v1/mcp/组 ID</Typography.Text>
          </Space>
          <Table
            rowKey="id"
            loading={groupsLoading}
            dataSource={groups}
            pagination={false}
            locale={{ emptyText: "暂无发布组" }}
            onRow={(group) => ({
              onClick: () => openGroupTools(group),
              style: { cursor: "pointer" },
            })}
            columns={[
              { title: "名称", dataIndex: "name", render: (value: string) => <Typography.Text strong>{value}</Typography.Text> },
              { title: "工具", render: (_, group) => <Tag color="blue">{group.tool_ids.length} 个</Tag> },
              {
                title: "状态",
                render: (_, group) => (
                  <span onClick={(event) => event.stopPropagation()}>
                    <Switch size="small" checked={group.enabled} onChange={(checked) => void toggleGroup(group, checked)} />
                  </span>
                ),
              },
              { title: "地址", render: (_, group) => <Typography.Text code>/v1/mcp/{group.id}</Typography.Text> },
              {
                title: "操作",
                render: (_, group) => (
                  <Space
                    split={<Divider type="vertical" />}
                    size={0}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Button type="link" size="small" onClick={() => openGroupTools(group)}>工具绑定</Button>
                    <Button type="link" size="small" onClick={() => void copyGroupConfig(group)}>复制配置</Button>
                    <Button type="link" size="small" onClick={() => openGroupEditor(group)}>编辑</Button>
                    <Popconfirm title={`确定删除发布组「${group.name}」？`} onConfirm={() => removeGroup(group)}>
                      <Button type="link" size="small" danger>删除</Button>
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </Space>
      </Modal>

      <Modal
        open={groupEditorOpen}
        title={groupEditor ? `编辑发布组 · ${groupEditor.name}` : "新建发布组"}
        okText="保存"
        cancelText="取消"
        confirmLoading={groupSaving}
        onCancel={() => { setGroupEditor(null); setGroupEditorOpen(false); }}
        onOk={() => void saveGroup()}
        destroyOnHidden
      >
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="例如：客服只读工具" maxLength={80} />
          <Space size={12}>
            <Switch
              checked={groupEnabled}
              onChange={setGroupEnabled}
              checkedChildren="启用"
              unCheckedChildren="停用"
            />
            <Typography.Text type="secondary">
              {groupEditor
                ? `已绑定 ${groupEditor.tool_ids.length} 个工具，可点击「工具绑定」进入列表调整`
                : "创建后点击该发布组进入工具列表，逐工具绑定"}
            </Typography.Text>
          </Space>
        </Space>
      </Modal>


      <ToolConfigModal
        tool={configTool}
        onClose={() => setConfigTool(null)}
        onSaved={() => void load()}
      />

      <McpServersDrawer
        open={serversScope !== null}
        scope={serversScope ?? "external"}
        scenarioId={effectiveScenarioId || undefined}
        canBind={canBind}
        onClose={() => setServersScope(null)}
        onChanged={() => void load()}
      />

      <BuiltinToolsDrawer
        open={builtinOpen}
        scenarioId={effectiveScenarioId || undefined}
        canBind={canBind}
        onClose={() => {
          setBuiltinOpen(false);
          void load();
        }}
      />

      <ZipkitPackagesDrawer
        open={toolkitOpen}
        scenarioId={effectiveScenarioId || undefined}
        canBind={canBind}
        onClose={() => {
          setToolkitOpen(false);
          void load();
        }}
      />
    </div>
  );
}
