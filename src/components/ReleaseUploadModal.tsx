import { useEffect, useState } from "react";
import { Alert, Button, Form, Input, Modal, Progress, Select, Upload, message } from "antd";
import { UploadOutlined } from "@ant-design/icons";
import type { UploadFile } from "antd";
import { api, getErrorMessage } from "../api";
import {
  ARCH_OPTIONS,
  PLATFORM_EXTENSIONS,
  PLATFORM_OPTIONS,
  fileExtension,
  semverToCode,
  sha256OfFile,
  uploadToOss,
} from "../utils/clientReleaseUpload";

interface Props {
  open: boolean;
  appId?: string;
  appName?: string;
  platform?: string;
  arch?: string;
  onClose: () => void;
  onSaved: () => void;
}

type Stage = "idle" | "hashing" | "uploading" | "saving";

const STAGE_TEXT: Record<Stage, string> = {
  idle: "",
  hashing: "正在计算校验值…",
  uploading: "正在上传到 OSS…",
  saving: "正在登记版本…",
};

export function ReleaseUploadModal({
  open,
  appId,
  appName,
  platform,
  arch,
  onClose,
  onSaved,
}: Props) {
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [stage, setStage] = useState<Stage>("idle");
  const [percent, setPercent] = useState(0);
  const [latestCode, setLatestCode] = useState<number | null>(null);

  const busy = stage !== "idle";
  const selectedPlatform = Form.useWatch("platform", form) || platform || "android";

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      platform: platform || "android",
      arch: platform === "android" || !arch ? "any" : arch,
      version_name: "",
      version_code: undefined,
      release_notes: "",
    });
    setLatestCode(null);
    setFileList([]);
    setStage("idle");
    setPercent(0);
  }, [open, platform, arch, form]);

  const submit = async () => {
    const values = await form.validateFields();
    const file = fileList[0]?.originFileObj as File | undefined;
    if (!file) {
      message.error("请先选择安装包文件");
      return;
    }
    const ext = fileExtension(file.name);
    const allowed = PLATFORM_EXTENSIONS[values.platform] || [];
    if (!allowed.includes(ext)) {
      message.error(`该平台只接受 ${allowed.join(" / ")} 安装包`);
      return;
    }

    try {
      setStage("hashing");
      const sha256 = await sha256OfFile(file);

      const base = {
        platform: values.platform,
        arch: values.arch,
        version_code: Number(values.version_code),
        version_name: values.version_name.trim(),
        release_notes: values.release_notes || "",
        file_name: file.name,
        file_ext: ext,
        size_bytes: file.size,
        sha256,
        ...(appId ? { app_id: appId } : {}),
      };

      const policy = await api.clientReleases.uploadPolicy(base);
      setLatestCode(policy.latest_version_code);

      setStage("uploading");
      setPercent(0);
      await uploadToOss(policy.host, policy.fields, file, (ratio) =>
        setPercent(Math.round(ratio * 100)),
      );

      setStage("saving");
      await api.clientReleases.publish(base);
      message.success("版本已发布");
      onSaved();
      onClose();
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setStage("idle");
    }
  };

  return (
    <Modal
      open={open}
      title="发布新版本"
      confirmLoading={busy}
      okText={busy ? "处理中…" : "发布"}
      cancelText="取消"
      onCancel={() => (busy ? undefined : onClose())}
      onOk={() => void submit()}
      destroyOnHidden
      width={560}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="安装包由浏览器直接上传到 OSS，不经过服务器"
        description="版本号必须与安装包一致：Android 填 build.gradle 里的 versionCode；工作站填 x.y.z，系统会自动换算。"
      />

      <Form form={form} layout="vertical">
        {appName ? (
          <Form.Item label="所属应用">
            <Input value={appName} disabled />
          </Form.Item>
        ) : null}
        <Form.Item name="platform" label="运行系统" rules={[{ required: true }]}>
          <Select options={PLATFORM_OPTIONS} disabled={busy} />
        </Form.Item>

        <Form.Item name="arch" label="架构" rules={[{ required: true }]}>
          <Select
            options={ARCH_OPTIONS}
            disabled={busy || selectedPlatform === "android"}
          />
        </Form.Item>

        <Form.Item
          name="version_name"
          label="版本号（展示用）"
          rules={[{ required: true, message: "请填写版本号" }]}
        >
          <Input
            placeholder="如 1.3.2 或 0.1.0"
            disabled={busy}
            onChange={(event) => {
              const code = semverToCode(event.target.value);
              if (code !== null) form.setFieldValue("version_code", code);
            }}
          />
        </Form.Item>

        <Form.Item
          name="version_code"
          label="整数版本号（比较依据）"
          extra={
            latestCode !== null
              ? `当前最新版本号：${latestCode}，不能低于它`
              : "Android 直接填 versionCode；工作站由版本号自动换算"
          }
          rules={[{ required: true, message: "请填写整数版本号" }]}
        >
          <Input type="number" disabled={busy} />
        </Form.Item>

        <Form.Item name="release_notes" label="更新内容">
          <Input.TextArea rows={4} disabled={busy} placeholder="本次更新内容，支持多行" />
        </Form.Item>

        <Form.Item label="安装包" required>
          <Upload
            accept={(PLATFORM_EXTENSIONS[selectedPlatform] || []).map((ext) => `.${ext}`).join(",")}
            maxCount={1}
            fileList={fileList}
            disabled={busy}
            beforeUpload={() => false}
            onChange={({ fileList: next }) => setFileList(next.slice(-1))}
          >
            <Button icon={<UploadOutlined />} disabled={busy}>
              选择安装包
            </Button>
          </Upload>
        </Form.Item>
      </Form>

      {busy ? (
        <Progress percent={stage === "uploading" ? percent : undefined} status="active" />
      ) : null}
      {busy ? <div className="toolbar-note">{STAGE_TEXT[stage]}</div> : null}
    </Modal>
  );
}
