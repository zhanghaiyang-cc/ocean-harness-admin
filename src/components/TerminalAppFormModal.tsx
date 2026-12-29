import { useEffect, useState } from "react";
import { Button, Checkbox, Form, Input, Modal, Switch, Upload, message } from "antd";
import { UploadOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import type { TerminalApp } from "../api/types";

interface Props {
  open: boolean;
  editing: TerminalApp | null;
  onClose: () => void;
  onSaved: (app: TerminalApp) => void;
}

interface FormValues {
  name: string;
  slug: string;
  description?: string;
  long_description?: string;
  icon_url?: string;
  package_name?: string;
  version_source_notes?: string;
  supported_platforms: string[];
  is_active?: boolean;
}

const PLATFORM_OPTIONS = [
  { label: "Android 系统", value: "android" },
  { label: "macOS 系统", value: "mac" },
  { label: "Windows 系统", value: "win" },
];

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

export function TerminalAppFormModal({ open, editing, onClose, onSaved }: Props) {
  const [form] = Form.useForm<FormValues>();
  const [saving, setSaving] = useState(false);
  const [iconFile, setIconFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      name: editing?.name || "",
      slug: editing?.slug || "",
      description: editing?.description || "",
      long_description: editing?.long_description || "",
      icon_url: editing?.icon_url || "",
      package_name: editing?.package_name || "",
      version_source_notes: editing?.version_source_notes || "",
      supported_platforms: editing?.supported_platforms?.length
        ? editing.supported_platforms
        : ["android", "mac", "win"],
      is_active: editing ? editing.is_active : true,
    });
    setIconFile(null);
  }, [open, editing, form]);

  const submit = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      let app: TerminalApp;
      if (editing) {
        app = await api.terminalApps.update(editing.id, {
          name: values.name.trim(),
          description: values.description || "",
          long_description: values.long_description || "",
          icon_url: values.icon_url || "",
          package_name: values.package_name || "",
          version_source_notes: values.version_source_notes || "",
          supported_platforms: values.supported_platforms || [],
          is_active: values.is_active,
        });
      } else {
        app = await api.terminalApps.create({
          name: values.name.trim(),
          slug: values.slug.trim(),
          description: values.description || "",
          long_description: values.long_description || "",
          icon_url: values.icon_url || "",
          package_name: values.package_name || "",
          version_source_notes: values.version_source_notes || "",
          supported_platforms: values.supported_platforms || [],
          is_active: values.is_active ?? true,
        });
      }
      if (iconFile) {
        app = await api.terminalApps.uploadIcon(app.id, iconFile);
      }
      message.success(editing ? "应用已更新" : "应用已创建");
      onSaved(app);
      onClose();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={editing ? "编辑应用" : "新建应用"}
      confirmLoading={saving}
      okText={editing ? "保存" : "创建"}
      cancelText="取消"
      onCancel={() => (saving ? undefined : onClose())}
      onOk={() => void submit()}
      destroyOnHidden
      width={620}
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label="应用名"
          rules={[
            { required: true, whitespace: true, message: "请填写应用名" },
            { max: 128, message: "最多 128 个字符" },
          ]}
        >
          <Input placeholder="如 海驭" disabled={saving} />
        </Form.Item>
        <Form.Item
          name="slug"
          label="应用唯一标识（slug）"
          extra="用于下载 URL，只能包含小写字母、数字和连字符，创建后不可修改"
          rules={[
            { required: true, message: "请填写应用标识" },
            {
              pattern: SLUG_RE,
              message: "需以小写字母或数字开头，仅含小写字母、数字和连字符，长度 2-63",
            },
          ]}
        >
          <Input placeholder="如 haiyu" disabled={saving || Boolean(editing)} />
        </Form.Item>
        <Form.Item
          name="supported_platforms"
          label="支持的操作系统"
          extra="只显示所选系统，且只能在这些系统下发布安装包"
          rules={[
            {
              required: true,
              message: "至少选择一个支持的操作系统",
            },
          ]}
        >
          <Checkbox.Group options={PLATFORM_OPTIONS} disabled={saving} />
        </Form.Item>
        <Form.Item name="description" label="简介" rules={[{ max: 500 }]}>
          <Input placeholder="一句话介绍" disabled={saving} maxLength={500} />
        </Form.Item>
        <Form.Item name="long_description" label="长描述 / 应用介绍">
          <Input.TextArea rows={4} placeholder="详细的应用介绍，支持多行" disabled={saving} />
        </Form.Item>
        <Form.Item name="package_name" label="包名 / bundle id">
          <Input placeholder="如 com.oceanharness.app" disabled={saving} />
        </Form.Item>
        <Form.Item name="version_source_notes" label="版本号来源说明">
          <Input
            placeholder="如 Android versionCode 与 build.gradle.kts 保持一致"
            disabled={saving}
          />
        </Form.Item>
        <Form.Item
          name="icon_url"
          label="图标（外链 URL）"
          extra="填写外链地址，或在下方上传图标文件（上传会覆盖外链）"
        >
          <Input placeholder="https://.../icon.png" disabled={saving} />
        </Form.Item>
        <Form.Item label="上传图标">
          <Upload
            accept=".png,.jpg,.jpeg,.webp,.svg"
            maxCount={1}
            fileList={
              iconFile
                ? [{ uid: "-1", name: iconFile.name, status: "done" as const }]
                : []
            }
            disabled={saving}
            beforeUpload={(file) => {
              setIconFile(file);
              return false;
            }}
            onRemove={() => {
              setIconFile(null);
            }}
          >
            <Button icon={<UploadOutlined />} disabled={saving}>
              选择图标文件
            </Button>
          </Upload>
        </Form.Item>
        <Form.Item name="is_active" label="启用" valuePropName="checked">
          <Switch disabled={saving} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
