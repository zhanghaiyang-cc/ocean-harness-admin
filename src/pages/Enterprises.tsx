import { useEffect, useState } from "react";
import {
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  message,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { Enterprise, EnterpriseBinding } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { CopyableId } from "../components/CopyableId";
import { Can } from "../components/Can";
import { P } from "../auth/permissions";

export function EnterprisesPage() {
  const [items, setItems] = useState<Enterprise[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Enterprise | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [usersOpen, setUsersOpen] = useState(false);
  const [enterprise, setEnterprise] = useState<Enterprise | null>(null);
  const [bindings, setBindings] = useState<EnterpriseBinding[]>([]);
  const [bindingsLoading, setBindingsLoading] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = async (search = keyword, nextPage = page, nextSize = pageSize) => {
    setLoading(true);
    try {
      const result = await api.enterprises.list({
        keyword: search,
        offset: (nextPage - 1) * nextSize,
        limit: nextSize,
      });
      setItems(result.items);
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

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (row: Enterprise) => {
    setEditing(row);
    form.setFieldsValue(row);
    setModalOpen(true);
  };

  const submit = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editing) {
        await api.enterprises.update(editing.id, values);
        message.success("已保存");
      } else {
        await api.enterprises.create(values);
        message.success("已创建");
      }
      setModalOpen(false);
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: Enterprise) => {
    try {
      await api.enterprises.remove(row.id);
      message.success("已删除");
      void load();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const openUsers = async (row: Enterprise) => {
    setEnterprise(row);
    setUsersOpen(true);
    setAdding(false);
    await loadBindings(row);
  };

  const loadBindings = async (row: Enterprise) => {
    setBindingsLoading(true);
    try {
      const result = await api.enterprises.users(row.id);
      setBindings(result.items);
    } catch (error) {
      message.error(getErrorMessage(error));
      setBindings([]);
    } finally {
      setBindingsLoading(false);
    }
  };

  const removeBinding = async (binding: EnterpriseBinding) => {
    if (!enterprise) return;
    try {
      await api.enterprises.removeBinding(enterprise.id, binding.id);
      message.success("已解绑");
      await loadBindings(enterprise);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div>
      <PageHeader
        title="企业管理"
        subtitle="企业客户档案与联系人绑定关系；场景启用企业客户时可选择此处已建好的企业"
        extra={
          <Can anyOf={[P.ENDUSER_MANAGE]}>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建企业
            </Button>
          </Can>
        }
      />

      <Space style={{ marginBottom: 12 }}>
        <Input.Search
          placeholder="搜索企业名称"
          allowClear
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => {
            setPage(1);
            void load(value, 1, pageSize);
          }}
          style={{ width: 260 }}
        />
      </Space>

      <Table<Enterprise>
        rowKey="id"
        loading={loading}
        dataSource={items}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
            void load(keyword, nextPage, nextSize);
          },
        }}
        scroll={{ x: 960 }}
        columns={[
          { title: "企业名称", dataIndex: "name", width: 200 },
          {
            title: "企业 ID",
            dataIndex: "id",
            width: 190,
            render: (value: string) => <CopyableId value={value} />,
          },
          { title: "行业", dataIndex: "industry", width: 120, render: (v: string) => v || "-" },
          {
            title: "联系人",
            dataIndex: "binding_count",
            width: 90,
            render: (value: number) => <Tag color="blue">{value || 0}</Tag>,
          },
          {
            title: "作用域 Key",
            dataIndex: "api_key_name",
            width: 160,
            render: (value: string) => value || "-",
          },
          {
            title: "操作",
            width: 200,
            render: (_, row) => (
              <Space split={<Divider type="vertical" />} size={0}>
                <Button type="link" size="small" onClick={() => void openUsers(row)}>
                  联系人
                </Button>
                <Can anyOf={[P.ENDUSER_MANAGE]}>
                  <Button type="link" size="small" onClick={() => openEdit(row)}>
                    编辑
                  </Button>
                  <Popconfirm title="删除该企业？" onConfirm={() => void remove(row)}>
                    <Button type="link" size="small" danger>
                      删除
                    </Button>
                  </Popconfirm>
                </Can>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        title={editing ? "编辑企业" : "新建企业"}
        onCancel={() => setModalOpen(false)}
        onOk={() => void submit()}
        confirmLoading={saving}
        width={640}
      >
        <Form form={form} layout="vertical">
          <Form.Item label="企业名称" name="name" rules={[{ required: true, message: "请输入企业名称" }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item label="业务方企业 ID" name="external_ref" extra="可选；用于幂等复用企业与外部系统映射">
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item label="行业" name="industry">
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item label="规模" name="scale">
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item label="所在地" name="location">
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label="官网" name="website">
            <Input maxLength={300} />
          </Form.Item>
          <Form.Item label="简介" name="description">
            <Input.TextArea rows={3} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        open={usersOpen}
        width={720}
        title={enterprise ? `企业联系人 · ${enterprise.name}` : "企业联系人"}
        onClose={() => setUsersOpen(false)}
      >
        <Can anyOf={[P.ENDUSER_MANAGE]}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={{ marginBottom: 12 }}
            onClick={() => setAdding((value) => !value)}
          >
            添加联系人绑定
          </Button>
        </Can>
        {adding && enterprise ? (
          <EnterpriseBindingForm
            enterpriseId={enterprise.id}
            onSaved={async () => {
              setAdding(false);
              await loadBindings(enterprise);
            }}
          />
        ) : null}
        <Table<EnterpriseBinding>
          rowKey="id"
          loading={bindingsLoading}
          dataSource={bindings}
          pagination={false}
          locale={{ emptyText: "暂无联系人" }}
          columns={[
            {
              title: "联系人",
              render: (_, row) => row.user_name || row.user_ref || row.user_id,
              width: 180,
            },
            { title: "角色", dataIndex: "role", width: 140, render: (v: string) => v || "-" },
            { title: "部门", dataIndex: "department", width: 120, render: (v: string) => v || "-" },
            {
              title: "默认",
              dataIndex: "is_primary",
              width: 70,
              render: (v: boolean) => (v ? <Tag color="green">主绑定</Tag> : "-"),
            },
            {
              title: "操作",
              width: 90,
              render: (_, row) => (
                <Can anyOf={[P.ENDUSER_MANAGE]}>
                  <Popconfirm title="解绑该联系人？" onConfirm={() => void removeBinding(row)}>
                    <Button type="link" size="small" danger>
                      解绑
                    </Button>
                  </Popconfirm>
                </Can>
              ),
            },
          ]}
        />
      </Drawer>
    </div>
  );
}

function EnterpriseBindingForm({
  enterpriseId,
  onSaved,
}: {
  enterpriseId: string;
  onSaved: () => void | Promise<void>;
}) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      await api.enterprises.addBinding(enterpriseId, {
        user_id: String(values.user_id).trim(),
        role: String(values.role ?? "").trim(),
        department: String(values.department ?? "").trim(),
        is_primary: !!values.is_primary,
      });
      message.success("已绑定");
      form.resetFields();
      await onSaved();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Form form={form} layout="vertical" style={{ marginBottom: 16 }}>
      <Form.Item label="用户 ID" name="user_id" rules={[{ required: true, message: "请输入用户 ID" }]}>
        <Input placeholder="终端用户 ID（u_/x_ 开头）" />
      </Form.Item>
      <Form.Item label="角色/职位" name="role">
        <Input placeholder="如 HR、面试官、技术负责人" />
      </Form.Item>
      <Form.Item label="部门" name="department">
        <Input />
      </Form.Item>
      <Form.Item label="默认企业" name="is_primary" valuePropName="checked">
        <Switch />
      </Form.Item>
      <Button type="primary" loading={saving} onClick={() => void submit()}>
        保存绑定
      </Button>
    </Form>
  );
}
