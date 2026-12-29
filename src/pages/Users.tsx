import { useEffect, useState } from "react";
import {
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import { formatTime } from "../utils/format";
import type { ChatSession, EndUser, Enterprise, EnterpriseBinding } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { EndUserFormModal } from "../components/EndUserFormModal";
import { Can } from "../components/Can";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

function renderBasicInfo(value: Record<string, unknown> | null) {
  if (!value || Object.keys(value).length === 0) return "-";
  const text = JSON.stringify(value);
  return (
    <Typography.Text className="mono" ellipsis={{ tooltip: text }} style={{ maxWidth: "100%" }}>
      {text}
    </Typography.Text>
  );
}

export function UsersPage() {
  const [users, setUsers] = useState<EndUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<EndUser | null>(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState<EndUser | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sessionsPage, setSessionsPage] = useState(1);
  const [sessionsPageSize, setSessionsPageSize] = useState(20);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [enterprisesOpen, setEnterprisesOpen] = useState(false);
  const [enterpriseUser, setEnterpriseUser] = useState<EndUser | null>(null);
  const [userBindings, setUserBindings] = useState<EnterpriseBinding[]>([]);
  const [bindingsLoading, setBindingsLoading] = useState(false);
  const [enterpriseOptions, setEnterpriseOptions] = useState<Enterprise[]>([]);
  const [addingBinding, setAddingBinding] = useState(false);
  const [bindingForm] = Form.useForm();
  const navigate = useNavigate();
  const { can } = useAuth();

  const load = async (search = keyword, nextPage = page, nextSize = pageSize) => {
    setLoading(true);
    try {
      const result = await api.users.list({
        keyword: search,
        user_ref: search,
        offset: (nextPage - 1) * nextSize,
        limit: nextSize,
      });
      setUsers(result.items);
      setTotal(result.total);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = async (user: EndUser) => {
    try {
      await api.users.remove(user.id);
      message.success("已删除");
      const nextPage = users.length === 1 && page > 1 ? page - 1 : page;
      setPage(nextPage);
      void load(keyword, nextPage, pageSize);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const toggleBan = async (user: EndUser) => {
    const banned = user.account?.status === "disabled";
    try {
      if (banned) {
        await api.users.unban(user.id);
      } else {
        await api.users.ban(user.id);
      }
      message.success(banned ? "已解封" : "已封禁");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const loadSessions = async (
    user: EndUser,
    nextPage = 1,
    nextSize = sessionsPageSize,
  ) => {
    setSessionsLoading(true);
    try {
      const result = await api.users.sessions(user.id, {
        offset: (nextPage - 1) * nextSize,
        limit: nextSize,
      });
      setSessions(result.items);
      setSessionsTotal(result.total);
      setSessionsPage(nextPage);
    } catch (error) {
      message.error(getErrorMessage(error));
      setSessions([]);
      setSessionsTotal(0);
    } finally {
      setSessionsLoading(false);
    }
  };

  const openSessions = (user: EndUser) => {
    setSessionUser(user);
    setSessionsOpen(true);
    void loadSessions(user, 1, sessionsPageSize);
  };

  const loadUserBindings = async (user: EndUser) => {
    setBindingsLoading(true);
    try {
      const result = await api.users.enterprises(user.id);
      setUserBindings(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
      setUserBindings([]);
    } finally {
      setBindingsLoading(false);
    }
  };

  const openEnterprises = async (user: EndUser) => {
    setEnterpriseUser(user);
    setEnterprisesOpen(true);
    setAddingBinding(false);
    bindingForm.resetFields();
    void loadUserBindings(user);
    try {
      const result = await api.enterprises.list({ limit: 100 });
      setEnterpriseOptions(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const addBinding = async () => {
    if (!enterpriseUser) return;
    const values = await bindingForm.validateFields();
    try {
      await api.users.bindEnterprise(enterpriseUser.id, {
        enterprise_id: values.enterprise_id,
        role: String(values.role ?? "").trim(),
        department: String(values.department ?? "").trim(),
        is_primary: !!values.is_primary,
      });
      message.success("已绑定企业");
      bindingForm.resetFields();
      setAddingBinding(false);
      void loadUserBindings(enterpriseUser);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div>
      <PageHeader
        title="用户管理"
        subtitle="会话用户（非后台管理员）；普通管理员只能看到使用过其范围内 Agent 的用户"
        extra={
          <Can anyOf={[P.ENDUSER_MANAGE]}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              新建用户
            </Button>
          </Can>
        }
      />

      <div className="toolbar-row">
        <Input.Search
          allowClear
          placeholder="搜索用户 ID（内部 u_/x_ 或业务 ID）/ 画像"
          style={{ width: 340 }}
          value={keyword}
          onChange={(event) => {
            const value = event.target.value;
            setKeyword(value);
            if (!value) {
              setPage(1);
              void load("", 1, pageSize);
            }
          }}
          onSearch={(value) => {
            setPage(1);
            void load(value, 1, pageSize);
          }}
        />
        <Typography.Text className="toolbar-note">共 {total} 个用户</Typography.Text>
      </div>

      <Table<EndUser>
        rowKey="id"
        loading={loading}
        dataSource={users}
        tableLayout="fixed"
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          showTotal: (value) => `共 ${value} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
            void load(keyword, nextPage, nextSize);
          },
        }}
        scroll={{ x: 1730 }}
        locale={{ emptyText: "还没有用户；对话时会自动创建" }}
        columns={[
          {
            title: "用户 ID",
            dataIndex: "id",
            width: 200,
            render: (value: string) => (
              <Space size={4}>
                <Tag color={value.startsWith("u_") ? "blue" : "cyan"}>
                  {value.startsWith("u_") ? "内部" : "外部"}
                </Tag>
                <CopyableId value={value} />
              </Space>
            ),
          },
          {
            title: "业务用户 ID",
            dataIndex: "external_ref",
            width: 200,
            render: (value: string | null | undefined, row) =>
              value ? (
                <Space direction="vertical" size={2}>
                  <CopyableId value={value} head={10} tail={8} />
                  <Tag color="geekblue">{row.api_key_name || "未知作用域"}</Tag>
                </Space>
              ) : row.account ? (
                <Tag color="green">账号用户</Tag>
              ) : (
                <Tag>内部用户</Tag>
              ),
          },
          {
            title: "账号信息",
            dataIndex: "account",
            width: 220,
            render: (_value, row) => {
              const account = row.account;
              if (!account) {
                return <Typography.Text type="secondary">-</Typography.Text>;
              }
              return (
                <Space direction="vertical" size={2}>
                  <Typography.Text strong>
                    {account.nickname || (account.status === "cancelled" ? "已注销用户" : "-")}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {account.status === "cancelled"
                      ? account.original_email || "原邮箱已清除"
                      : account.email || account.phone || "未绑定"}
                  </Typography.Text>
                  {account.status === "cancelled" ? (
                    <Space size={4} wrap>
                      <Tag color="red">已注销</Tag>
                      {account.cancelled_at ? (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {formatTime(account.cancelled_at)}
                        </Typography.Text>
                      ) : null}
                    </Space>
                  ) : account.status === "disabled" ? (
                    <Tag color="red">已封禁</Tag>
                  ) : null}
                </Space>
              );
            },
          },
          {
            title: "基本信息",
            dataIndex: "basic_info",
            width: 180,
            render: renderBasicInfo,
          },
          {
            title: "用户画像",
            dataIndex: "profile",
            width: 220,
            render: (value: string) =>
              value ? (
                <Typography.Paragraph
                  ellipsis={{ rows: 2, tooltip: value }}
                  style={{ marginBottom: 0 }}
                >
                  {value}
                </Typography.Paragraph>
              ) : (
                "-"
              ),
          },
          {
            title: "使用过的 Agent",
            dataIndex: "agent_names",
            width: 200,
            render: (_value: string[] | undefined, row) => {
              const names = row.agent_names ?? [];
              if (!names.length) {
                return <Typography.Text type="secondary">-</Typography.Text>;
              }
              return (
                <Space size={4} wrap>
                  {names.map((name, index) => (
                    <Tag key={row.agent_ids?.[index] || name} color="geekblue">
                      {name}
                    </Tag>
                  ))}
                </Space>
              );
            },
          },
          {
            title: "访问范围",
            dataIndex: "account",
            width: 220,
            render: (_value, row) => {
              const account = row.account;
              if (!account) {
                return <Typography.Text type="secondary">-</Typography.Text>;
              }
              const items = [
                { label: "Agent", value: account.allowed_agent_ids },
                { label: "场景", value: account.allowed_scenario_ids },
                { label: "模型", value: account.allowed_provider_keys },
              ];
              const custom = items.filter(
                (item): item is { label: string; value: string[] } => item.value != null,
              );
              if (!custom.length) {
                return <Tag>跟随所属 Key</Tag>;
              }
              return (
                <Space size={4} wrap>
                  {custom.map((item) => (
                    <Tag key={item.label} color={item.value.length ? "blue" : "red"}>
                      {item.label}：{item.value.length ? item.value.length : "全拒"}
                    </Tag>
                  ))}
                  {custom.length < items.length ? <Tag>其余跟随 Key</Tag> : null}
                </Space>
              );
            },
          },
          {
            title: "会话数",
            dataIndex: "session_count",
            width: 80,
            render: (value: number) => <Tag color="blue">{value || 0}</Tag>,
          },
          {
            title: "创建时间",
            dataIndex: "created_at",
            width: 190,
            render: (value: string) => formatTime(value),
          },
          {
            title: "操作",
            width: 230,
            render: (_, row) => {
              const sessionCount = row.session_count || 0;
              const banned = row.account?.status === "disabled";
              const cancelled = row.account?.status === "cancelled";
              return (
                <Space split={<Divider type="vertical" />} size={0}>
                  {!cancelled ? (
                    <Can anyOf={[P.ENDUSER_MANAGE]}>
                      <Button
                        type="link"
                        size="small"
                        onClick={() => {
                          setEditing(row);
                          setOpen(true);
                        }}
                      >
                        编辑
                      </Button>
                    </Can>
                  ) : null}
                  {row.account && !cancelled ? (
                    <Can anyOf={[P.ENDUSER_MANAGE]}>
                      <Popconfirm
                        title={banned ? "解除封禁该账号？" : "封禁该账号？"}
                        description={
                          banned
                            ? undefined
                            : "封禁后该账号将无法使用所有 Agent、场景与转发模型。"
                        }
                        onConfirm={() => void toggleBan(row)}
                      >
                        <Button type="link" size="small" danger={!banned}>
                          {banned ? "解封" : "封禁"}
                        </Button>
                      </Popconfirm>
                    </Can>
                  ) : null}
                  <Button type="link" size="small" onClick={() => void openEnterprises(row)}>
                    企业
                  </Button>
                  <Button type="link" size="small" onClick={() => void openSessions(row)}>
                    会话
                  </Button>
                  <Can anyOf={[P.ENDUSER_MANAGE]}>
                    {sessionCount > 0 ? (
                      <Tooltip title="请先在「对话记录」删除关联会话">
                        <span>
                          <Button type="link" size="small" danger disabled>
                            删除
                          </Button>
                        </span>
                      </Tooltip>
                    ) : (
                      <Popconfirm title="删除该用户？" onConfirm={() => void remove(row)}>
                        <Button type="link" size="small" danger>
                          删除
                        </Button>
                      </Popconfirm>
                    )}
                  </Can>
                </Space>
              );
            },
          },
        ]}
      />

      <Drawer
        open={sessionsOpen}
        width={900}
        title={sessionUser ? `用户会话 · ${sessionUser.id}` : "用户会话"}
        onClose={() => setSessionsOpen(false)}
        loading={sessionsLoading}
      >
        <Table<ChatSession>
          rowKey="id"
          dataSource={sessions}
          pagination={{
            current: sessionsPage,
            pageSize: sessionsPageSize,
            total: sessionsTotal,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            onChange: (nextPage, nextSize) => {
              setSessionsPageSize(nextSize);
              if (sessionUser) void loadSessions(sessionUser, nextPage, nextSize);
            },
          }}
          scroll={{ x: 800 }}
          locale={{ emptyText: "该用户暂无会话" }}
          columns={[
            {
              title: "标题",
              dataIndex: "title",
              render: (value: string, row) => value || row.id.slice(0, 8),
            },
            {
              title: "会话 ID",
              dataIndex: "id",
              width: 190,
              render: (value: string) => <CopyableId value={value} />,
            },
            { title: "Agent", dataIndex: "agent_name", width: 160 },
            {
              title: "最近活动",
              dataIndex: "last_message_at",
              width: 180,
              render: (value: string | null) =>
                value ? formatTime(value, "YYYY-MM-DD HH:mm") : "-",
            },
            {
              title: "操作",
              width: 90,
              render: (_, row) =>
                can(P.SESSION_VIEW) ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setSessionsOpen(false);
                      navigate(`/sessions?focus=${row.id}`);
                    }}
                  >
                    打开
                  </Button>
                ) : null,
            },
          ]}
        />
      </Drawer>

      <Drawer
        open={enterprisesOpen}
        width={720}
        title={enterpriseUser ? `用户所属企业 · ${enterpriseUser.id}` : "用户所属企业"}
        onClose={() => setEnterprisesOpen(false)}
      >
        <Can anyOf={[P.ENDUSER_MANAGE]}>
          <Button
            type="primary"
            style={{ marginBottom: 12 }}
            onClick={() => setAddingBinding((value) => !value)}
          >
            绑定企业
          </Button>
        </Can>
        {addingBinding ? (
          <Form form={bindingForm} layout="vertical" style={{ marginBottom: 16 }}>
            <Form.Item
              label="企业"
              name="enterprise_id"
              rules={[{ required: true, message: "请选择企业" }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={enterpriseOptions.map((item) => ({
                  value: item.id,
                  label: `${item.name}（${item.id}）`,
                }))}
              />
            </Form.Item>
            <Form.Item label="角色/职位" name="role">
              <Input placeholder="如 HR、面试官、采购经理" />
            </Form.Item>
            <Form.Item label="部门" name="department">
              <Input />
            </Form.Item>
            <Form.Item label="默认企业" name="is_primary" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Button type="primary" onClick={() => void addBinding()}>
              保存绑定
            </Button>
          </Form>
        ) : null}
        <Table<EnterpriseBinding>
          rowKey="id"
          loading={bindingsLoading}
          dataSource={userBindings}
          pagination={false}
          locale={{ emptyText: "该用户暂未绑定企业" }}
          columns={[
            {
              title: "企业",
              dataIndex: "enterprise_name",
              render: (value: string, row) => value || row.enterprise_id || "-",
            },
            { title: "角色", dataIndex: "role", width: 130, render: (v: string) => v || "-" },
            { title: "部门", dataIndex: "department", width: 110, render: (v: string) => v || "-" },
            {
              title: "默认",
              dataIndex: "is_primary",
              width: 80,
              render: (v: boolean) => (v ? <Tag color="green">主绑定</Tag> : "-"),
            },
          ]}
        />
      </Drawer>

      <EndUserFormModal
        open={open}
        user={editing}
        onClose={() => setOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  );
}