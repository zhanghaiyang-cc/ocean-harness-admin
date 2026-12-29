import { useState } from "react";
import { Alert, Form, Input, Modal, Upload, message, type UploadFile } from "antd";
import { InboxOutlined } from "@ant-design/icons";
import { api, getErrorMessage } from "../api";
import { sha256OfFile, uploadToOss } from "../utils/clientReleaseUpload";

interface Props {
  open: boolean;
  onClose: () => void;
  onUploaded: () => void;
  /** 更新已有技能包：传入需要更新的技能 */
  editing?: { id: string; slug?: string | null; displayName?: string | null; version?: string } | null;
}

function randomUploadId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function SkillUploadModal({ open, onClose, onUploaded, editing = null }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [form] = Form.useForm<{ version: string }>();
  const isUpdate = Boolean(editing);

  const reset = () => {
    setFile(null);
    setFileList([]);
    form.resetFields();
  };

  const submit = async () => {
    if (!file) {
      message.warning("请选择技能包 zip 文件");
      return;
    }
    if (!/\.zip$/i.test(file.name)) {
      message.error("技能包只接受 .zip 压缩包");
      return;
    }
    setUploading(true);
    try {
      const uploadId = randomUploadId();
      const sha256 = await sha256OfFile(file);
      const policy = await api.skills.uploadPolicy({
        upload_id: uploadId,
        file_name: file.name,
        sha256,
      });
      await uploadToOss(policy.host, policy.fields, file);
      if (editing) {
        await api.skills.updatePackage(editing.id, {
          upload_id: uploadId,
          sha256,
          size_bytes: file.size,
          file_name: file.name,
        });
        message.success("已提交更新校验，稍后在列表中查看状态");
      } else {
        const { version } = await form.validateFields();
        await api.skills.register({
          upload_id: uploadId,
          version: version.trim(),
          sha256,
          size_bytes: file.size,
          file_name: file.name,
        });
        message.success("已提交校验，稍后在列表中查看状态");
      }
      reset();
      onUploaded();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      title={isUpdate ? "更新技能包" : "上传技能包"}
      onCancel={() => {
        if (uploading) return;
        reset();
        onClose();
      }}
      onOk={() => void submit()}
      okText="上传"
      confirmLoading={uploading}
      width={560}
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={
          isUpdate
            ? "只接受 .zip；会校验压缩结构、SKILL.md、技能标识是否一致、版本号是否高于当前版本。"
            : "zip 内含根目录或一层目录的 SKILL.md；技能标识取自 SKILL.md 的 name。"
        }
      />
      {isUpdate && editing ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`正在更新：${editing.displayName || editing.slug || editing.id}（当前版本 ${editing.version || "-"}）`}
          description="新包内 SKILL.md 的 name 必须与当前技能标识一致，version 必须高于当前版本。"
        />
      ) : null}
      <Form form={form} layout="vertical">
        <Form.Item label="技能包（.zip）" required>
          <Upload.Dragger
            accept=".zip"
            maxCount={1}
            fileList={fileList}
            beforeUpload={(next) => {
              setFile(next);
              setFileList([{ uid: next.name, name: next.name, status: "done" }]);
              return false;
            }}
            onRemove={() => {
              setFile(null);
              setFileList([]);
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽 zip 到此处</p>
          </Upload.Dragger>
        </Form.Item>
        {!isUpdate ? (
          <Form.Item
            name="version"
            label="版本号"
            rules={[{ required: true, message: "请填写版本号，如 1.0.0" }]}
            extra="同一技能重传新版本会覆盖；工作站按版本判断是否可更新。"
          >
            <Input placeholder="1.0.0" maxLength={32} />
          </Form.Item>
        ) : null}
      </Form>
    </Modal>
  );
}
