import { Avatar, Empty, Tag } from "antd";
import { ClockCircleOutlined, CustomerServiceOutlined, RobotOutlined, UserOutlined } from "@ant-design/icons";
import type { Message } from "../api/types";
import { formatMoney, formatTime, formatTokens } from "../utils/format";
import { AttachmentList } from "./AttachmentList";
import { MessageContent } from "./MessageContent";

function OriginBadge({ origin }: { origin?: string }) {
  if (origin === "pending") {
    return (
      <Tag className="chat-origin-tag" color="orange" icon={<ClockCircleOutlined />}>
        待消费
      </Tag>
    );
  }
  if (origin === "human") {
    return (
      <Tag className="chat-origin-tag" color="blue" icon={<CustomerServiceOutlined />}>
        人工
      </Tag>
    );
  }
  return null;
}

function TerminalNotice({
  message,
  trace,
}: {
  message: string;
  trace?: Record<string, unknown> | null;
}) {
  const terminal = (trace?.terminal ?? {}) as {
    kind?: string;
    reason?: string;
    ticket_id?: string;
    status?: string;
  };
  const kind = terminal.kind || (message === "terminal_handoff" ? "handoff" : "refuse");
  const reason = terminal.reason || "";
  if (kind === "handoff") {
    return (
      <div>
        <Tag color="orange">已转人工处理</Tag>
        {reason ? <div>{reason}</div> : null}
        {terminal.ticket_id ? <div>处理单号：{terminal.ticket_id}</div> : null}
      </div>
    );
  }
  return (
    <div>
      <Tag>无法回答该问题</Tag>
      {reason ? <div>{reason}</div> : null}
    </div>
  );
}

export function ChatMessageList({
  messages,
  emptyText = "暂无消息",
  size = 28,
}: {
  messages: Message[];
  emptyText?: string;
  size?: number;
}) {
  if (!messages.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />;
  }

  return (
    <div className="chat-message-list">
      {messages.map((item) => {
        const assistant = item.role === "assistant";
        const isTerminal =
          item.content_type === "terminal_refuse" || item.content_type === "terminal_handoff";
        return (
          <div key={item.id} className={`chat-message ${assistant ? "assistant" : "user"}`}>
            <Avatar
              className="chat-avatar"
              size={size}
              icon={assistant ? <RobotOutlined /> : <UserOutlined />}
            />
            <div className="chat-bubble-wrap">
              <OriginBadge origin={item.origin} />
              <div className="chat-bubble">
                {isTerminal ? (
                  <TerminalNotice message={item.content_type} trace={item.trace} />
                ) : (
                  <MessageContent content={item.content} markdown={assistant} />
                )}
                <AttachmentList items={item.attachments} />
              </div>
              <div className="chat-meta">
                {assistant ? "Assistant" : "You"} · {formatTime(item.created_at)}
                {item.usage ? (
                  <Tag style={{ marginLeft: 8 }}>
                    ↑{formatTokens(item.usage.input_tokens)} ↓
                    {formatTokens(item.usage.output_tokens)} · {formatMoney(item.usage.amount)}
                  </Tag>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}