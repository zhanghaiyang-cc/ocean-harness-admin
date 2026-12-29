import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Button, Card, Empty, Skeleton, Space, Spin, Tag, Typography } from "antd";
import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  ClockCircleOutlined,
  MessageOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { Message, SessionTurns, TurnTrace } from "../api/types";
import { ChatMessageList } from "../components/ChatMessageList";
import { CopyableId } from "../components/CopyableId";
import { TraceExecutionChain } from "../components/TraceExecutionChain";
import { formatDuration, statusColor, statusLabel } from "../utils/trace";

const TURN_HEAD_LIMIT = 500;

export function SessionTracePage() {
  const { sessionId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<SessionTurns | null>(null);
  const [turnsLoading, setTurnsLoading] = useState(true);
  const [turnsError, setTurnsError] = useState("");
  const [trace, setTrace] = useState<TurnTrace | null>(null);
  const [traceLoading, setTraceLoading] = useState(false);
  const [traceError, setTraceError] = useState("");
  const [activeMessages, setActiveMessages] = useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [turnsVersion, setTurnsVersion] = useState(0);

  const turns = useMemo(() => data?.turns || [], [data]);
  const totalTurns = data?.total ?? turns.length;
  const fromChat = searchParams.get("from") === "chat";
  const fromScores = searchParams.get("from") === "scores";
  const requestedTraceId = searchParams.get("trace_id") || "";
  const matchedTraceIndex = requestedTraceId
    ? turns.find((turn) => turn.trace_id === requestedTraceId)?.index
    : undefined;
  const requested = Number(searchParams.get("turn") || "");
  const fallbackIndex = turns.length ? turns[turns.length - 1].index : 0;
  const activeIndex =
    matchedTraceIndex !== undefined
      ? matchedTraceIndex
      : turns.some((turn) => turn.index === requested)
        ? requested
        : fallbackIndex;
  const backPath = fromChat ? "/chat" : fromScores ? "/trace-scores" : `/sessions/${sessionId}`;
  const backLabel = fromChat ? "返回对话调试" : fromScores ? "返回评分" : "返回会话";
  const sessionPath = fromChat
    ? "/chat"
    : `/sessions/${sessionId}${fromScores ? "?from=scores" : ""}`;
  const activeTurn = turns.find((turn) => turn.index === activeIndex) || null;
  const activeTraceId = activeTurn?.trace_id || "";
  const activeRunning = activeTurn?.run_status === "running";

  const loadTurns = useCallback(async () => {
    if (!sessionId) return;
    setTurnsLoading(true);
    setTurnsError("");
    try {
      setData(
        await api.sessions.turns(sessionId, {
          limit: TURN_HEAD_LIMIT,
          with_messages: false,
        }),
      );
      setTurnsVersion((prev) => prev + 1);
    } catch (error) {
      setTurnsError(getErrorMessage(error));
    } finally {
      setTurnsLoading(false);
    }
  }, [sessionId]);

  const loadTrace = useCallback(
    async (index: number) => {
      if (!sessionId || !index) return;
      setTraceLoading(true);
      setTraceError("");
      try {
        setTrace(await api.sessions.turnTrace(sessionId, index));
      } catch (error) {
        setTrace(null);
        setTraceError(getErrorMessage(error));
      } finally {
        setTraceLoading(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    void loadTurns();
  }, [loadTurns]);

  useEffect(() => {
    if (!activeIndex) {
      setActiveMessages([]);
      return;
    }
    let cancelled = false;
    setMessagesLoading(true);
    api.sessions
      .turns(sessionId, { limit: 1, before: activeIndex + 1 })
      .then((page) => {
        if (cancelled) return;
        const turn = page.turns.find((item) => item.index === activeIndex);
        setActiveMessages(turn?.messages || []);
      })
      .catch(() => {
        if (!cancelled) setActiveMessages([]);
      })
      .finally(() => {
        if (!cancelled) setMessagesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, activeIndex, turnsVersion]);

  useEffect(() => {
    if (!activeTurn) return;
    if (activeRunning || !activeTraceId) {
      setTrace(null);
      setTraceError("");
      return;
    }
    void loadTrace(activeTurn.index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, activeTraceId, activeRunning]);

  const refresh = () => {
    void loadTurns();
    if (activeTurn && activeTraceId) void loadTrace(activeTurn.index);
  };

  const selectTurn = (index: number) => {
    const next = new URLSearchParams(searchParams);
    next.delete("trace_id");
    next.set("turn", String(index));
    setSearchParams(next, { replace: true });
  };

  const session = data?.session;
  const observationCount = trace?.observations.length || 0;

  return (
    <div className="trace-page">
      <div className="trace-head">
        <Space size={12} wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(backPath)}>
            {backLabel}
          </Button>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {session?.title || "会话 Trace"}
          </Typography.Title>
        </Space>
        <Space wrap size={8}>
          {session?.agent_name ? <Tag>Agent · {session.agent_name}</Tag> : null}
          {session?.scenario_name ? <Tag>场景 · {session.scenario_name}</Tag> : null}
          <CopyableId value={sessionId} prefix="session" />
          {trace?.trace_id ? (
            <CopyableId value={trace.trace_id} prefix="trace" />
          ) : null}
          <Button
            icon={<MessageOutlined />}
            onClick={() => navigate(sessionPath)}
          >
            对话视图
          </Button>
          <Button icon={<ReloadOutlined />} onClick={refresh}>
            刷新
          </Button>
        </Space>
      </div>

      {turnsLoading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : turnsError ? (
        <Alert
          type="error"
          showIcon
          message="加载会话轮次失败"
          description={turnsError}
          action={
            <Button size="small" onClick={() => void loadTurns()}>
              重试
            </Button>
          }
        />
      ) : turns.length === 0 ? (
        <Empty description="该会话暂无轮次" />
      ) : (
        <>
          <div className="trace-turn-tabs">
            {data?.has_more ? (
              <span className="trace-turn-note" title="轮次较多，仅展示最近的部分">
                更早 {totalTurns - turns.length} 轮未展示
              </span>
            ) : null}
            {turns.map((turn) => {
              const active = turn.index === activeIndex;
              return (
                <button
                  key={turn.index}
                  type="button"
                  className={`trace-turn-tab ${active ? "active" : ""}`}
                  onClick={() => selectTurn(turn.index)}
                  title={`${statusLabel(turn.status)} · ${formatDuration(turn.duration_ms)}`}
                >
                  #{turn.index}
                  <span className={`trace-turn-dot ${turn.trace_id ? "has-trace" : ""}`} />
                </button>
              );
            })}
          </div>

          <div className="trace-layout">
            <Card
              className="trace-panel"
              title={
                <Space size={8}>
                  <ApartmentOutlined />
                  运行过程与评价
                </Space>
              }
              extra={
                activeTurn ? (
                  <Tag color={statusColor(activeTurn.status)}>
                    {statusLabel(activeTurn.status)}
                  </Tag>
                ) : null
              }
            >
              {activeRunning ? (
                <Alert
                  type="info"
                  showIcon
                  message="该轮次仍在运行"
                  description="运行结束后再查看 trace；页面可稍后刷新。"
                />
              ) : !activeTraceId ? (
                <Alert
                  type="warning"
                  showIcon
                  message="该轮次没有 Langfuse trace"
                  description="这条问答发生在接入 Langfuse 之前，或当时上报失败。后续新产生的轮次会自动关联 trace。"
                />
              ) : traceLoading ? (
                <Skeleton active paragraph={{ rows: 10 }} />
              ) : traceError ? (
                <Alert
                  type="error"
                  showIcon
                  message="获取 Langfuse trace 失败"
                  description={traceError}
                  action={
                    <Button size="small" onClick={() => void loadTrace(activeIndex)}>
                      重试
                    </Button>
                  }
                />
              ) : trace ? (
                <>
                  <div className="trace-metrics">
                    <Metric
                      label="执行状态"
                      value={
                        <span className={`trace-status-text ${statusColor(trace.summary.status)}`}>
                          {statusLabel(trace.summary.status)}
                        </span>
                      }
                      hint={activeTurn?.pipeline || "-"}
                    />
                    <Metric
                      label="总耗时"
                      value={formatDuration(trace.summary.duration_ms)}
                      hint={`服务端 ${formatDuration(activeTurn?.duration_ms)}`}
                    />
                    <Metric
                      label="执行节点"
                      value={String(trace.summary.node_count)}
                      hint={`LLM 调用 ${trace.summary.llm_calls}`}
                    />
                    <Metric
                      label="MCP 调用"
                      value={String(trace.summary.tool_calls)}
                      hint="工具节点"
                    />
                  </div>
                  <div className="trace-submetrics">
                    <Space size={20} wrap>
                      <span>
                        <ThunderboltOutlined /> LLM 调用 {trace.summary.llm_calls}
                      </span>
                      <span>
                        Tokens ↑{trace.summary.input_tokens} ↓{trace.summary.output_tokens}
                      </span>
                      <span>
                        <ClockCircleOutlined /> {trace.name}
                      </span>
                      <span>
                        费用 ¥{trace.summary.total_cost.toFixed(6)}
                      </span>
                      <span>上报 {observationCount} 条 observation</span>
                    </Space>
                  </div>

                  <div className="trace-chain">
                    <TraceExecutionChain
                      key={trace.trace_id}
                      observations={trace.observations}
                      traceName={trace.name}
                    />
                  </div>
                </>
              ) : (
                <Empty description="暂无 trace 数据" />
              )}
            </Card>

            <Card
              className="trace-panel trace-messages-panel"
              title={
                <Space size={8}>
                  <MessageOutlined />
                  会话内容
                </Space>
              }
              extra={<Tag>轮次 #{activeIndex}</Tag>}
            >
              {messagesLoading ? (
                <div className="trace-messages-loading">
                  <Spin size="small" />
                </div>
              ) : (
                <ChatMessageList
                  messages={activeMessages}
                  emptyText="该轮次没有消息"
                />
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="trace-metric">
      <div className="trace-metric-label">{label}</div>
      <div className="trace-metric-value">{value}</div>
      {hint ? <div className="trace-metric-hint">{hint}</div> : null}
    </div>
  );
}
