import { useEffect, useRef, useState } from "react";
import { Alert, Empty, Image, Modal, Spin, Table, Tag, Typography } from "antd";
import { api, getErrorMessage } from "../api";
import type { KbFile, KbFilePreview, KbPreviewBlock } from "../api/types";

/** 只读展示知识库原文件：表格按表头渲染、文档按标题/段落/代码渲染、图片直接显示。 */
export function KbFilePreviewModal({
  kbId,
  file,
  onClose,
}: {
  kbId: string;
  file: KbFile | null;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<KbFilePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const objectUrlRef = useRef<string>("");

  useEffect(() => {
    let alive = true;
    if (!file) {
      setPreview(null);
      setError("");
      setImageUrl("");
      return;
    }
    setLoading(true);
    setPreview(null);
    setError("");
    setImageUrl("");
    api.knowledge.files
      .preview(kbId, file.id)
      .then(async (data) => {
        if (!alive) return;
        setPreview(data);
        if (data.kind === "image") {
          try {
            const response = await api.knowledge.files.raw(kbId, file.id);
            if (!alive) return;
            const blob = response.data as Blob;
            const objectUrl = URL.createObjectURL(blob);
            objectUrlRef.current = objectUrl;
            setImageUrl(objectUrl);
          } catch (err) {
            if (alive) setError(getErrorMessage(err));
          }
        }
      })
      .catch((err) => {
        if (alive) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = "";
      }
    };
  }, [kbId, file]);

  const renderTable = (block: KbPreviewBlock, key: string) => {
    const columns = (block.header.length ? block.header : []).map((title, index) => ({
      title: title || `列 ${index + 1}`,
      dataIndex: index,
      key: index,
      ellipsis: true,
      width: 160,
    }));
    const dataSource = block.rows.map((row, rowIndex) => {
      const record: Record<string, string> = { key: String(rowIndex) };
      row.forEach((cell, cellIndex) => {
        record[String(cellIndex)] = cell ?? "";
      });
      return record;
    });
    return (
      <div key={key} style={{ marginBottom: 16 }}>
        {block.sheet || block.title ? (
          <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 6 }}>
            {block.sheet ? `工作表：${block.sheet}` : block.title}
            {block.sheet && block.title ? ` · ${block.title}` : ""}
            {` · ${block.rows.length} 行`}
          </Typography.Text>
        ) : null}
        {columns.length ? (
          <Table
            size="small"
            bordered
            columns={columns}
            dataSource={dataSource}
            pagination={dataSource.length > 100 ? { pageSize: 100, showSizeChanger: false } : false}
            scroll={{ x: Math.max(480, columns.length * 160) }}
          />
        ) : null}
      </div>
    );
  };

  const renderBlock = (block: KbPreviewBlock, index: number) => {
    const key = `block-${index}`;
    if (block.kind === "heading") {
      const level = Math.min(5, Math.max(1, block.level || 1)) as 1 | 2 | 3 | 4 | 5;
      const fontSize = [22, 19, 17, 15, 15][level - 1] || 15;
      return (
        <Typography.Title key={key} level={level} style={{ fontSize, marginTop: 16, marginBottom: 8 }}>
          {block.page ? <Tag style={{ marginRight: 8 }}>第{block.page}页</Tag> : null}
          {block.text}
        </Typography.Title>
      );
    }
    if (block.kind === "code") {
      return (
        <pre key={key} className="code-block" style={{ marginBottom: 12 }}>
          {block.text}
        </pre>
      );
    }
    if (block.kind === "table") {
      return renderTable(block, key);
    }
    return (
      <Typography.Paragraph
        key={key}
        style={{ whiteSpace: "pre-wrap", marginBottom: 12, fontSize: 13, lineHeight: 1.75 }}
      >
        {block.page ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            [第{block.page}页]{" "}
          </Typography.Text>
        ) : null}
        {block.text}
      </Typography.Paragraph>
    );
  };

  return (
    <Modal
      open={file !== null}
      width={960}
      footer={null}
      title={file ? `文件预览：${file.file_name}` : "文件预览"}
      onCancel={onClose}
      destroyOnHidden
    >
      {loading ? (
        <div style={{ textAlign: "center", padding: 48 }}>
          <Spin />
        </div>
      ) : error ? (
        <Alert type="error" showIcon message={error} />
      ) : preview ? (
        <div style={{ maxHeight: "70vh", overflowY: "auto", paddingRight: 6 }}>
          {preview.notice ? (
            <Alert type="warning" showIcon message={preview.notice} style={{ marginBottom: 12 }} />
          ) : null}
          {preview.truncated ? (
            <Alert
              type="info"
              showIcon
              message="内容较多，预览仅展示前一部分"
              style={{ marginBottom: 12 }}
            />
          ) : null}
          {preview.kind === "image" ? (
            imageUrl ? (
              <div style={{ textAlign: "center" }}>
                <Image src={imageUrl} style={{ maxWidth: "100%" }} />
              </div>
            ) : (
              <Empty description="图片加载中" />
            )
          ) : preview.blocks.length ? (
            preview.blocks.map(renderBlock)
          ) : (
            <Empty description="该文件没有可预览的内容" />
          )}
        </div>
      ) : (
        <Empty description="暂无内容" />
      )}
    </Modal>
  );
}
