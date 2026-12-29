import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Card,
  Input,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from "antd";
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ReloadOutlined,
  RobotOutlined,
  SendOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { ChatSessionDetail, HandoffCase } from "../api/types";
import { ChatMessageList } from "../components/ChatMessageList";
import { CopyableId } from "../components/CopyableId";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";
import { setHandoffPendingCount } from "../utils/handoffEvents";

const KIND_LABEL: Record<string, string> = { refuse: "拒答", handoff: "转人工" };
const STATUS_LABEL: Record<string, string> = {
  pending_human: "待处理",
  in_progress: "处理中",
  completed: "已完成",
  closed: "已关闭",
};
const STATUS_COLOR: Record<string, string> = {
  pending_human: "orange",
  in_progress: "processing",
  completed: "success",
  closed: "default",
};
const TERMINAL_STATUSES = new Set(["completed", "closed"]);

export function HandoffProcessPage() {
  const { caseId = "" } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can(P.SESSION_MANAGE);
  const [detail, setDetail] = useState<HandoffCase | null>(null);
  const [sessionDetail, setSessionDetail] = useState<ChatSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const syncPendingCount = useCallback(async () => {
    try {
      const result = await api.handoffCases.pendingCount();
      setHandoffPendingCount(result.count);
    } catch {
      /* non-critical */
    }
  }, []);

  const load = useCallback(async () => {
    if (!caseId) return;
    setLoading(true);
    setError("");
    try {
      const caseRow = await api.handoffCases.get(caseId);
      setDetail(caseRow);
      const session = await api.sessions.detail(caseRow.session_id);
      setSessionDetail(session);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const messages = useMemo(
    () =>
      [...(sessionDetail?.messages || [])].sort((a, b) => {
        const byTime = (a.created_at || "").localeCompare(b.created_at || "");
        return byTime !== 0 ? byTime : a.id - b.id;
      }),
    [sessionDetail],
  );

  useEffect(() => {
    if (loading || error) return;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [loading, error, messages.length]);

  const terminal = Boolean(detail && TERMINAL_STATUSES.has(detail.status));
  const readOnly = !canManage || terminal || detail?.kind !== "handoff";

  const refreshMessages = useCallback(async (sessionId: string) => {
    try {
      const session = await api.sessions.detail(sessionId);
      setSessionDetail(session);
    } catch {
      /* non-critical */
    }
  }, []);

  const sendReply = async () => {
    if (!detail) return;
    const content = replyText.trim();
    if (!content) {
      message.warning("请输入回复内容");
      return;
    }
    setSending(true);
    try {
      await api.handoffCases.reply(detail.case_public_id, content);
      setReplyText("");
      message.success("已发送，等待终端消费");
      await refreshMessages(detail.session_id);
      if (detail.status === "pending_human") {
        const updated = await api.handoffCases.updateStatus(detail.case_public_id, {
          status: "in_progress",
        });
        setDetail(updated);
      }
      void syncPendingCount();
    } catch (err) {
      message.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const finish = async (nextStatus: "completed" | "closed") => {
    if (!detail) return;
    setUpdating(true);
    try {
      await api.handoffCases.updateStatus(detail.case_public_id, { status: nextStatus });
      message.success(nextStatus === "completed" ? "已完成处理" : "已标记为不处理");
      await syncPendingCount();
      navigate("/handoff-cases");
    } catch (err) {
      message.error(getErrorMessage(err));
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="handoff-process-loading">
        <Spin />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <Alert
        type="error"
        showIcon
        message="加载处理单失败"
        description={error || "处理单不存在"}
        action={
          <Button size="small" onClick={() => void load()}>
            重试
          </Button>
        }
      />
    );
  }

  return (
    <div className="handoff-process-page">
      <PageHeader
        title={`处理人工干预 · ${detail.case_public_id}`}
        subtitle="以 Agent 身份给用户回复消息"
        extra={
          <Space wrap>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/handoff-cases")}>
              返回列表
            </Button>
            <Button icon={<ReloadOutlined />} onClick={() => void load()}>
              刷新
            </Button>
            {canManage ? (
              <>
                <Button
                  icon={<CloseCircleOutlined />}
                  loading={updating}
                  disabled={terminal}
                  onClick={() => void finish("closed")}
                >
                  不处理
                </Button>
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={updating}
                  disabled={terminal}
                  onClick={() => void finish("completed")}
                >
                  完成处理
                </Button>
              </>
            ) : null}
          </Space>
        }
      />

      <div className="chat-shell handoff-process-shell">
        <Card className="chat-sidebar" title="任务信息">
          <div className="handoff-case-meta">
            <div className="handoff-meta-row">
              <span className="handoff-meta-label">状态</span>
              <Tag color={STATUS_COLOR[detail.status] ?? "default"}>
                {STATUS_LABEL[detail.status] ?? detail.status}
              </Tag>
            </div>
            <div className="handoff-meta-row">
              <span className="handoff-meta-label">类型</span>
              <span>
                {KIND_LABEL[detail.kind] ?? detail.kind}（{detail.code || "-"}）
              </span>
            </div>
            <div className="handoff-meta-row">
              <span className="handoff-meta-label">原因</span>
              <span className="handoff-meta-text">{detail.reason || "-"}</span>
            </div>
            <div className="handoff-meta-row">
              <span className="handoff-meta-label">会话</span>
              <CopyableId value={detail.session_id} />
            </div>
            <div className="handoff-meta-row">
              <span className="handoff-meta-label">用户</span>
              <CopyableId value={detail.user_id} />
            </div>
          </div>

          {detail.kind === "handoff" ? (
            <>
              <div className="handoff-suggest-block">
                <div className="handoff-suggest-head">
                  <Typography.Text type="secondary">建议回复（仅人工可见）</Typography.Text>
                  {!readOnly && detail.suggested_reply ? (
                    <Button
                      type="link"
                      size="small"
                      style={{ paddingInline: 0 }}
                      onClick={() => setReplyText(detail.suggested_reply)}
                    >
                      填入输入框
                    </Button>
                  ) : null}
                </div>
                <div className="handoff-suggest-body">
                  {detail.suggested_reply || "-"}
                </div>
              </div>
              {detail.suggested_actions?.length ? (
                <div className="handoff-suggest-block">
                  <Typography.Text type="secondary">建议操作（仅人工可见）</Typography.Text>
                  <ul className="handoff-actions-list">
                    {detail.suggested_actions.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}

          {canManage && terminal ? (
            <Alert
              type="info"
              showIcon
              message="该处理单已结束，仅可查看会话上下文"
            />
          ) : null}
        </Card>

        <Card className="chat-panel">
          <div className="chat-panel-head">
            <div>
              <div className="chat-title">会话上下文</div>
              <div className="chat-sub">
                会话 <CopyableId value={detail.session_id} />
                {messages.length ? ` · 共 ${messages.length} 条消息` : ""}
              </div>
            </div>
            <Tag color={STATUS_COLOR[detail.status] ?? "default"}>
              {STATUS_LABEL[detail.status] ?? detail.status}
            </Tag>
          </div>

          <div className="chat-messages" ref={scrollRef}>
            <ChatMessageList messages={messages} emptyText="该会话暂无消息" />
          </div>

          {detail.kind === "refuse" ? (
            <div className="handoff-readonly-hint">
              拒答类型处理单仅支持查看上下文，不支持回复用户
            </div>
          ) : terminal ? (
            <div className="handoff-readonly-hint">该处理单已结束，仅可查看会话上下文</div>
          ) : (
            <div className="chat-composer">
              <Input.TextArea
                value={replyText}
                onChange={(event) => setReplyText(event.target.value)}
                placeholder="以 Agent 身份给用户发送消息，Enter 发送，Shift+Enter 换行"
                autoSize={{ minRows: 2, maxRows: 5 }}
                maxLength={4000}
                showCount
                disabled={sending || !canManage}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey) return;
                  if (event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (!sending && canManage) void sendReply();
                }}
              />
              <div className="chat-composer-actions">
                <Avatar
                  className="chat-avatar"
                  size={26}
                  icon={<RobotOutlined />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  将以 Assistant 身份发送给用户
                </Typography.Text>
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  loading={sending}
                  disabled={!replyText.trim() || !canManage}
                  onClick={() => void sendReply()}
                >
                  发送
                </Button>
                <Typography.Text className="chat-hint">
                  Enter 发送 · Shift+Enter 换行
                </Typography.Text>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
