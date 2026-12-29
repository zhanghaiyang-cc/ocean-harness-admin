import { useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import { Tooltip, Typography, message } from "antd";

const COPIED_RESET_MS = 1500;

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  if (!ok) throw new Error("copy failed");
}

function shorten(value: string, head: number, tail: number): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

type CopyableIdProps = {
  value?: string | null;
  /** Characters kept from the start / end; the middle is replaced by "...". */
  head?: number;
  tail?: number;
  /** Optional label rendered before the id, e.g. "session". */
  prefix?: string;
  className?: string;
  style?: CSSProperties;
};

/** Truncated id that copies the full value on click; no separate copy button. */
export function CopyableId({
  value,
  head = 8,
  tail = 6,
  prefix,
  className,
  style,
}: CopyableIdProps) {
  const text = (value || "").trim();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  if (!text) {
    return <span className={`copyable-id-empty ${className || ""}`.trim()}>-</span>;
  }

  const copy = async () => {
    try {
      await writeClipboard(text);
      setCopied(true);
      message.success("复制成功");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_RESET_MS);
    } catch {
      message.error("复制失败，请手动选择复制");
    }
  };

  const onClick = (event: MouseEvent<HTMLSpanElement>) => {
    event.stopPropagation();
    void copy();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    void copy();
  };

  return (
    <Tooltip title={copied ? "已复制" : "点击复制"}>
      <span
        role="button"
        tabIndex={0}
        className={`copyable-id ${className || ""}`.trim()}
        style={style}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        {prefix ? <span className="copyable-id-prefix">{prefix}</span> : null}
        <Typography.Text code className="copyable-id-text">
          {shorten(text, head, tail)}
        </Typography.Text>
      </span>
    </Tooltip>
  );
}