import { FileOutlined } from "@ant-design/icons";
import { Image, Tag } from "antd";
import type { ChatAttachment } from "../api/types";

function previewOf(url: string) {
  return { src: url };
}

export function AttachmentList({ items }: { items?: ChatAttachment[] }) {
  if (!items?.length) return null;
  return (
    <div className="chat-attachments">
      {items.map((item) =>
        item.kind === "image" && item.url ? (
          <Image
            key={item.key}
            wrapperClassName="attachment-thumb-wrap"
            className="attachment-thumb"
            src={item.url}
            alt={item.name}
            style={{ width: 64, height: 64, objectFit: "cover" }}
            preview={previewOf(item.url)}
          />
        ) : (
          <a
            key={item.key}
            className="attachment-card"
            href={item.url || undefined}
            target="_blank"
            rel="noreferrer"
          >
            <FileOutlined />
            <span className="attachment-name">{item.name || "附件"}</span>
            <Tag>{Math.max(1, Math.round((item.size || 0) / 1024))} KB</Tag>
          </a>
        ),
      )}
    </div>
  );
}
