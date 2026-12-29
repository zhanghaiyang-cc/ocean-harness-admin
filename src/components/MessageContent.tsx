import { Fragment, useState } from "react";
import { Image } from "antd";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useVaultDisplay } from "./VaultText";

const URL_SOURCE = "https?://[^\\s<>\"'`\u3000（）【】]+";
const TRAILING_PUNCTUATION = /[。，,.;；!！?？)）】]+$/;
const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i;
const IMAGE_PATH = /\/(?:images?|img|pic|photo|upload)\//i;
const IMAGE_QUERY_KEYS = new Set(["fm", "f", "format", "type"]);
const IMAGE_QUERY_VALUE = /^(jpe?g|png|gif|webp|bmp|avif|svg)$/i;
// 部分图床（如 gips*.baidu.com）没有 "?"，图片格式参数直接落在 path 里；
// 值可能紧跟 "?w=..."（如 t13.baidu.com），所以遇到 "?" 就截止
const IMAGE_PARAM = /[?&](?:fm|f|format|type)=([^&#?]+)/gi;

type Segment = { type: "text" | "link" | "image"; value: string };

function isImageUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (IMAGE_EXTENSION.test(url.pathname)) return true;
  for (const [key, value] of url.searchParams.entries()) {
    if (IMAGE_QUERY_KEYS.has(key.toLowerCase()) && IMAGE_QUERY_VALUE.test(value)) return true;
  }
  for (const match of raw.matchAll(IMAGE_PARAM)) {
    if (IMAGE_QUERY_VALUE.test(decodeURIComponent(match[1]))) return true;
  }
  return IMAGE_PATH.test(url.pathname);
}

function splitMessageContent(content: string): Segment[] {
  const segments: Segment[] = [];
  const pattern = new RegExp(URL_SOURCE, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: content.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    const trailing = raw.match(TRAILING_PUNCTUATION)?.[0] ?? "";
    const url = trailing ? raw.slice(0, -trailing.length) : raw;
    segments.push({ type: isImageUrl(url) ? "image" : "link", value: url });
    if (trailing) segments.push({ type: "text", value: trailing });
    lastIndex = match.index + raw.length;
  }
  if (lastIndex < content.length) {
    segments.push({ type: "text", value: content.slice(lastIndex) });
  }

  // 图片是块级元素，吞掉紧邻的换行，避免 URL 原本独占一行造成多余空行
  for (let index = 0; index < segments.length; index += 1) {
    if (segments[index].type !== "image") continue;
    const previous = segments[index - 1];
    if (previous?.type === "text" && previous.value.endsWith("\n")) {
      previous.value = previous.value.slice(0, -1);
    }
    const next = segments[index + 1];
    if (next?.type === "text" && next.value.startsWith("\n")) {
      next.value = next.value.slice(1);
    }
  }
  return segments;
}

function ChatImage({ url, alt = "" }: { url: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <Image
      className="chat-inline-image"
      wrapperClassName="chat-image"
      src={url}
      alt={failed ? "图片加载失败" : alt}
      preview={failed ? false : { src: url }}
      onError={() => setFailed(true)}
    />
  );
}

function PlainContent({ content }: { content: string }) {
  const segments = splitMessageContent(content);
  return (
    <>
      {segments.map((segment, index) => {
        if (segment.type === "image") {
          return <ChatImage key={index} url={segment.value} />;
        }
        if (segment.type === "link") {
          return (
            <a key={index} href={segment.value} target="_blank" rel="noreferrer">
              {segment.value}
            </a>
          );
        }
        return <Fragment key={index}>{segment.value}</Fragment>;
      })}
    </>
  );
}

const MARKDOWN_COMPONENTS: Components = {
  // 段落用 div：图片渲染成块级容器，放进 <p> 会造成非法嵌套
  p({ children }) {
    return <div className="md-p">{children}</div>;
  },
  // 纯文本里裸露的图片 URL 会被 GFM 自动链接成 <a>，这里还原成图片
  a({ href, children }) {
    if (!href) return <>{children}</>;
    if (isImageUrl(href)) return <ChatImage url={href} />;
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
  img({ src, alt }) {
    if (!src) return null;
    return <ChatImage url={String(src)} alt={alt} />;
  },
  table({ children }) {
    return (
      <div className="md-table-wrap">
        <table>{children}</table>
      </div>
    );
  },
};

export function MessageContent({
  content,
  markdown = false,
}: {
  content: string;
  markdown?: boolean;
}) {
  const vault = useVaultDisplay(content);
  if (!content) return null;
  const body = vault.display;
  if (!markdown) {
    return (
      <>
        <PlainContent content={body} />
      </>
    );
  }
  return (
    <div className="md-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS} skipHtml>
        {body}
      </ReactMarkdown>
    </div>
  );
}
