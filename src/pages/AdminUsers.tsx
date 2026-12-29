import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
  type TableColumnsType,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { formatTime } from "../utils/format";
import { api, getErrorMessage } from "../api";
import type {
  AdminUser,
  AdminUserPayload,
  Agent,
  PermissionCatalog,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PageHeader } from "../components/PageHeader";

const PAGE_SIZE = 20;

export function AdminUsersPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [isSuperuser, setIsSuperuser] = useState(false);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [form] = Form.useForm();
  const [resetForm] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, catalogData, agentData] = await Promise.all([
        api.adminUsers.list({
          keyword,
          offset: (page - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        }),
        api.adminUsers.permissions(),
        api.agents.list(),
      ]);
      setItems(list.items);
      setTotal(list.total);
      setCatalog(catalogData);
      setAgents(agentData.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [keyword, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const permissionGroups = useMemo(() => catalog?.items ?? [], [catalog]);
  const scopeRequired = useMemo(
    () => new Set(catalog?.scope_required ?? []),
    [catalog],
  );
  const impliesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    permissionGroups.forEach((group) =>
      group.items.forEach((item) => map.set(item.key, item.implies)),
    );
    return map;
  }, [permissionGroups]);
  const dependentsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    permissionGroups.forEach((group) =>
      group.items.forEach((item) =>
        item.implies.forEach((implied) => {
          const list = map.get(implied) ?? [];
          list.push(item.key);
          map.set(implied, list);
        }),
      ),
    );
    return map;
  }, [permissionGroups]);

  const needsScope = selectedPermissions.some((key) => scopeRequired.has(key));

  const togglePermission = (key: string, checked: boolean) => {
    setSelectedPermissions((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(key);
        (impliesMap.get(key) ?? []).forEach((implied) => next.add(implied));
      } else {
        next.delete(key);
        const stack = [key];
        while (stack.length) {
          const currentKey = stack.pop() as string;
          (dependentsMap.get(currentKey) ?? []).forEach((dependent) => {
            if (next.delete(dependent)) stack.push(dependent);
          });
        }
      }
      return Array.from(next);
    });
  };

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ is_active: true, is_superuser: false });
    setIsSuperuser(false);
    setSelectedPermissions([]);
    setSelectedAgentIds([]);
    setModalOpen(true);
  };

  const openEdit = (row: AdminUser) => {
    setEditing(row);
    form.setFieldsValue({
      username: row.username,
      display_name: row.display_name,
      is_active: row.is_active,
      is_superuser: row.is_superuser,
    });
    setIsSuperuser(row.is_superuser);
    setSelectedPermissions(row.permissions);
    setSelectedAgentIds(row.agent_ids);
    setModalOpen(true);
  };

  const submit = async () => {
    let values: Record<string, unknown>;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!isSuperuser && needsScope && selectedAgentIds.length === 0) {
      message.error("请至少选择一个可访问的 Agent");
      return;
    }
    setSaving(true);
    try {
      const payload: AdminUserPayload = {
        display_name: String(values.display_name || ""),
        is_active: Boolean(values.is_active),
        is_superuser: isSuperuser,
        permissions: isSuperuser ? [] : selectedPermissions,
        agent_ids: isSuperuser || !needsScope ? [] : selectedAgentIds,
      };
      if (editing) {
        await api.adminUsers.update(editing.id, payload);
      } else {
        await api.adminUsers.create({
          ...payload,
          username: String(values.username || ""),
          password: String(values.password || ""),
        });
      }
      message.success("已保存");
      setModalOpen(false);
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const submitReset = async () => {
    if (!resetTarget) return;
    let values: { new_password: string };
    try {
      values = await resetForm.validateFields();
    } catch {
      return;
    }
    try {
      await api.adminUsers.resetPassword(resetTarget.id, values.new_password);
      message.success("密码已重置");
      setResetTarget(null);
      resetForm.resetFields();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const remove = async (row: AdminUser) => {
    try {
      await api.adminUsers.remove(row.id);
      message.success("已删除");
      await load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const columns: TableColumnsType<AdminUser> = [
    {
      title: "用户名",
      dataIndex: "username",
      width: 180,
      render: (value: string, row) => (
        <Space size={6}>
          <span>{value}</span>
          {row.is_superuser ? <Tag color="gold">超管</Tag> : null}
        </Space>
      ),
    },
    {
      title: "显示名",
      dataIndex: "display_name",
      width: 140,
      render: (value: string) => value || "-",
    },
    {
      title: "状态",
      dataIndex: "is_active",
      width: 90,
      render: (value: boolean) =>
        value ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>,
    },
    {
      title: "权限",
      dataIndex: "permissions",
      width: 180,
      render: (_value: unknown, row) =>
        row.is_superuser ? (
          <Tag color="gold">全部权限</Tag>
        ) : row.permissions.length ? (
          <Typography.Text>{row.permissions.length} 项</Typography.Text>
        ) : (
          <Typography.Text type="secondary">未分配</Typography.Text>
        ),
    },
    {
      title: "可访问 Agent",
      dataIndex: "agent_ids",
      width: 130,
      render: (_value: unknown, row) =>
        row.is_superuser ? "全部" : `${row.agent_ids.length} 个`,
    },
    {
      title: "更新时间",
      dataIndex: "updated_at",
      width: 170,
      render: (value: string) => formatTime(value, "YYYY-MM-DD HH:mm"),
    },
    {
      title: "操作",
      width: 240,
      render: (_value: unknown, row) => (
        <Space split={<Divider type="vertical" />} size={0}>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEdit(row)}
          >
            编辑
          </Button>
          <Button
            type="link"
            size="small"
            icon={<KeyOutlined />}
            onClick={() => {
              setResetTarget(row);
              resetForm.resetFields();
            }}
          >
            重置密码
          </Button>
          <Popconfirm
            title="删除该管理员？"
            onConfirm={() => void remove(row)}
            disabled={row.id === user?.id}
          >
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              disabled={row.id === user?.id}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const isSelf = editing?.id === user?.id;

  return (
    <div>
      <PageHeader
        title="管理员账号"
        subtitle="为每个账号单独勾选权限；场景权限跟随所分配的 Agent。"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void load()}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建管理员
            </Button>
          </Space>
        }
      />

      <Card className="section-card">
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Input.Search
            allowClear
            placeholder="搜索用户名或显示名"
            style={{ maxWidth: 360 }}
            onSearch={(value) => {
              setKeyword(value.trim());
              setPage(1);
            }}
          />
          <Table<AdminUser>
            rowKey="id"
            columns={columns}
            dataSource={items}
            loading={loading}
            scroll={{ x: 1120 }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total,
              showSizeChanger: false,
              onChange: setPage,
            }}
          />
        </Space>
      </Card>

      <Modal
        open={modalOpen}
        title={editing ? `编辑管理员 - ${editing.username}` : "新建管理员"}
        width={760}
        destroyOnHidden
        confirmLoading={saving}
        onOk={() => void submit()}
        onCancel={() => setModalOpen(false)}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ is_active: true, is_superuser: false }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="username"
                label="用户名"
                rules={[{ required: true, message: "请输入用户名" }]}
              >
                <Input disabled={Boolean(editing)} autoComplete="off" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="display_name" label="显示名">
                <Input autoComplete="off" />
              </Form.Item>
            </Col>
          </Row>
          {!editing ? (
            <Form.Item
              name="password"
              label="初始密码"
              rules={[
                { required: true, message: "请输入初始密码" },
                { min: 6, message: "密码至少 6 位" },
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
          ) : null}
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="is_active" label="启用账号" valuePropName="checked">
                <Switch disabled={Boolean(isSelf)} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="is_superuser"
                label="超级管理员"
                valuePropName="checked"
                tooltip="超级管理员拥有全部权限和全部 Agent 范围"
              >
                <Switch
                  disabled={Boolean(isSelf && editing?.is_superuser)}
                  onChange={(checked) => setIsSuperuser(checked)}
                />
              </Form.Item>
            </Col>
          </Row>

          {isSuperuser ? (
            <Alert
              type="info"
              showIcon
              message="超级管理员拥有全部权限，无需单独勾选权限和 Agent 范围。"
            />
          ) : (
            <>
              <Divider orientation="left">权限</Divider>
              <div style={{ display: "grid", gap: 12 }}>
                {permissionGroups.map((group) => (
                  <div key={group.key} style={{ display: "grid", gap: 6 }}>
                    <Typography.Text strong>{group.label}</Typography.Text>
                    <Space wrap>
                      {group.items.map((item) => (
                        <Checkbox
                          key={item.key}
                          checked={selectedPermissions.includes(item.key)}
                          onChange={(event) =>
                            togglePermission(item.key, event.target.checked)
                          }
                        >
                          {item.label}
                        </Checkbox>
                      ))}
                    </Space>
                  </div>
                ))}
              </div>

              {needsScope ? (
                <>
                  <Divider orientation="left">可访问 Agent</Divider>
                  <Select
                    mode="multiple"
                    style={{ width: "100%" }}
                    placeholder="至少选择一个 Agent；该 Agent 下所有场景默认跟随权限"
                    value={selectedAgentIds}
                    onChange={(values) => setSelectedAgentIds(values)}
                    options={agents.map((agent) => ({
                      value: agent.id,
                      label: agent.name,
                    }))}
                    showSearch
                    optionFilterProp="label"
                  />
                  {agents.length === 0 ? (
                    <Typography.Text type="warning">
                      当前还没有 Agent，请先在 Agents 页面创建后再授予 Agent 范围权限。
                    </Typography.Text>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </Form>
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        title={`重置密码 - ${resetTarget?.username ?? ""}`}
        destroyOnHidden
        onOk={() => void submitReset()}
        onCancel={() => setResetTarget(null)}
      >
        <Form form={resetForm} layout="vertical">
          <Form.Item
            name="new_password"
            label="新密码"
            rules={[
              { required: true, message: "请输入新密码" },
              { min: 6, message: "密码至少 6 位" },
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}