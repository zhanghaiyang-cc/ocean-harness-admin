import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Alert,
  Button,
  Card,
  Collapse,
  Empty,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { ArrowLeftOutlined, BranchesOutlined, ReloadOutlined } from "@ant-design/icons";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api";
import type { SessionTaskState, SessionTurn, SessionTurns } from "../api/types";
import { ChatMessageList } from "../components/ChatMessageList";
import { CopyableId } from "../components/CopyableId";
import { formatTime } from "../utils/format";
import { formatDuration, statusColor, statusLabel } from "../utils/trace";
import { useAuth } from "../auth/AuthContext";
import { P } from "../auth/permissions";

const TURN_PAGE_SIZE = 20;

const GOAL_STATUS: Record<string, { label: string; color: string }> = {
  active: { label: "进行中", color: "processing" },
  done: { label: "已完成", color: "success" },
  paused: { label: "已暂停", color: "warning" },
};

const STEP_STATUS: Record<string, { label: string; color: string }> = {
  todo: { label: "待办", color: "default" },
  doing: { label: "进行中", color: "processing" },
  done: { label: "完成", color: "success" },
  blocked: { label: "阻塞", color: "error" },
};

function mergeTurns(base: SessionTurn[], incoming: SessionTurn[]): SessionTurn[] {
  const byIndex = new Map<number, SessionTurn>();
  [...base, ...incoming].forEach((turn) => byIndex.set(turn.index, turn));
  return [...byIndex.values()].sort((a, b) => a.index - b.index);
}

export function SessionDetailPage() {
  const { sessionId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromScores = searchParams.get("from") === "scores";
  const { can } = useAuth();
  const [data, setData] = useState<SessionTurns | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef(0);
  const initialScrolledRef = useRef(false);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError("");
    initialScrolledRef.current = false;
    try {
      setData(await api.sessions.turns(sessionId, { limit: TURN_PAGE_SIZE }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const session = data?.session;
  const turns = data?.turns || [];
  const totalTurns = data?.total ?? turns.length;
  const hasMore = turns.length > 0 && turns[0].index > 1;
  const latestTurn = turns[turns.length - 1];
  const hasRunning = turns.some((turn) => turn.run_status === "running");

  const refreshSilent = useCallback(async () => {
    if (!sessionId) return;
    try {
      const page = await api.sessions.turns(sessionId, { limit: TURN_PAGE_SIZE });
      setData((prev) =>
        prev ? { ...page, turns: mergeTurns(prev.turns, page.turns) } : page,
      );
    } catch {
      /* non-critical */
    }
  }, [sessionId]);

  useEffect(() => {
    if (!hasRunning) return;
    const timer = window.setInterval(() => void refreshSilent(), 1500);
    return () => window.clearInterval(timer);
  }, [hasRunning, refreshSilent]);

  useEffect(() => {
    if (loading || error) return;
    const element = scrollRef.current;
    if (!element) return;
    if (pendingScrollRef.current) {
      element.scrollTop += element.scrollHeight - pendingScrollRef.current;
      pendingScrollRef.current = 0;
      return;
    }
    if (!initialScrolledRef.current) {
      element.scrollTop = element.scrollHeight;
      initialScrolledRef.current = true;
    }
  }, [loading, error, data?.turns]);

  const loadEarlier = async () => {
    if (loadingMore || !turns.length) return;
    const element = scrollRef.current;
    pendingScrollRef.current = element?.scrollHeight || 0;
    setLoadingMore(true);
    try {
      const page = await api.sessions.turns(sessionId, {
        limit: TURN_PAGE_SIZE,
        before: turns[0].index,
      });
      setData((prev) =>
        prev
          ? { ...prev, turns: mergeTurns(prev.turns, page.turns), total: page.total }
          : page,
      );
    } catch (err) {
      pendingScrollRef.current = 0;
      message.error(getErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const remove = async () => {
    try {
      await api.sessions.remove(sessionId);
      message.success("已删除");
      navigate("/sessions");
    } catch (err) {
      message.error(getErrorMessage(err));
    }
  };

  const tracePath = (turnIndex: number) =>
    `/sessions/${sessionId}/trace?turn=${turnIndex}${fromScores ? "&from=scores" : ""}`;

  return (
    <div className="session-detail-page">
      <div className="session-detail-head">
        <Space size={12} wrap>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(fromScores ? "/trace-scores" : "/sessions")}
          >
            {fromScores ? "返回评分" : "返回会话列表"}
          </Button>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {session?.title || "会话详情"}
          </Typography.Title>
        </Space>
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
          {can(P.SESSION_MANAGE) ? (
            <Button danger onClick={() => void remove()}>
              删除会话
            </Button>
          ) : null}
          <Button
            type="primary"
            icon={<BranchesOutlined />}
            disabled={!latestTurn?.trace_id || latestTurn?.run_status === "running"}
            onClick={() => {
              if (latestTurn) navigate(tracePath(latestTurn.index));
            }}
          >
            查看 Trace
          </Button>
        </Space>
      </div>

      {loading ? (
        <div className="session-detail-loading">
          <Spin />
        </div>
      ) : error ? (
        <Alert
          type="error"
          showIcon
          message="加载会话失败"
          description={error}
          action={
            <Button size="small" onClick={() => void load()}>
              重试
            </Button>
          }
        />
      ) : (
        <>
          <Card size="small" className="session-detail-meta">
            <Space size={20} wrap>
              <MetaItem label="Agent" value={session?.agent_name || "-"} />
              <MetaItem label="场景" value={session?.scenario_name || "-"} />
              <MetaItem label="会话" value={sessionId} copyable />
              <MetaItem label="用户" value={session?.user_id || "-"} copyable />
              <MetaItem
                label="最近活动"
                value={
                  session?.last_message_at
                    ? formatTime(session.last_message_at)
                    : "-"
                }
              />
              <MetaItem
                label="消息 / 轮次"
                value={`${session?.message_count ?? 0} / ${totalTurns}`}
              />
            </Space>
          </Card>

          <TaskStateCard state={data?.state} />

          <Card
            size="small"
            className="session-detail-messages"
            title="会话内容"
            extra={<Typography.Text type="secondary">共 {totalTurns} 轮</Typography.Text>}
          >
            {turns.length === 0 ? (
              <div className="session-detail-empty">
                <Empty description="该会话暂无消息" />
              </div>
            ) : (
              <div className="session-detail-scroll" ref={scrollRef}>
                {hasMore ? (
                  <div className="session-turn-more">
                    <Button
                      size="small"
                      type="link"
                      loading={loadingMore}
                      onClick={() => void loadEarlier()}
                    >
                      加载更早的轮次
                    </Button>
                  </div>
                ) : null}
                {turns.map((turn) => (
                  <div key={turn.index} className="session-turn-block">
                    <div className="session-turn-head">
                      <Space size={10} wrap>
                        <span className="session-turn-index">#{turn.index}</span>
                        <Tag color={statusColor(turn.status)}>{statusLabel(turn.status)}</Tag>
                        <Typography.Text type="secondary">
                          {turn.started_at
                            ? formatTime(turn.started_at)
                            : "-"}
                        </Typography.Text>
                        <Typography.Text type="secondary">
                          {formatDuration(turn.duration_ms)}
                        </Typography.Text>
                        {turn.trace_id ? (
                          <CopyableId value={turn.trace_id} prefix="trace" />
                        ) : null}
                      </Space>
                      {turn.trace_id ? (
                        <Link to={tracePath(turn.index)}>
                          <Button
                            size="small"
                            type="link"
                            icon={<BranchesOutlined />}
                            disabled={turn.run_status === "running"}
                          >
                            查看该轮 Trace
                          </Button>
                        </Link>
                      ) : (
                        <Tooltip title="该轮次发生在接入 Langfuse 之前，暂无 trace">
                          <Button size="small" type="link" disabled icon={<BranchesOutlined />}>
                            查看该轮 Trace
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                    <ChatMessageList messages={turn.messages} />
                    {turn.run_status === "running" ? (
                      <Space size={8} className="session-turn-running">
                        <Spin size="small" />
                        <Typography.Text type="secondary">
                          运行中，完成后自动刷新…
                        </Typography.Text>
                      </Space>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function MetaItem({
  label,
  value,
  copyable = false,
}: {
  label: string;
  value: string;
  copyable?: boolean;
}) {
  return (
    <span className="session-meta-item">
      <span className="session-meta-label">{label}</span>
      {copyable && value !== "-" ? (
        <CopyableId value={value} />
      ) : (
        <span className="session-meta-value">{value}</span>
      )}
    </span>
  );
}

function StateRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="state-row">
      <span className="state-label">{label}</span>
      <div className="state-lines">{children}</div>
    </div>
  );
}

function TaskStateCard({ state }: { state?: SessionTaskState | null }) {
  const empty =
    !state ||
    (!state.goal &&
      state.steps.length === 0 &&
      state.artifacts.length === 0 &&
      state.facts.length === 0 &&
      state.entities.length === 0 &&
      state.decisions.length === 0 &&
      state.dead_ends.length === 0 &&
      state.overrides.length === 0);
  if (empty || !state) {
    return (
      <Card size="small" className="session-detail-state" title="任务状态">
        <Typography.Text type="secondary">
          尚未生成任务状态：仅场景管道的成功轮次会在轮末异步抽取。
        </Typography.Text>
      </Card>
    );
  }

  const goalMeta = state.goal
    ? GOAL_STATUS[state.goal.status] || GOAL_STATUS.active
    : null;
  const unfinished = state.steps.filter((step) => step.status !== "done");
  const finished = state.steps.filter((step) => step.status === "done");

  return (
    <Card
      size="small"
      className="session-detail-state"
      title="任务状态"
      extra={
        <Typography.Text type="secondary">
          更新至消息 #{state.updated_turn}
        </Typography.Text>
      }
    >
      <div className="state-grid">
        {state.goal && goalMeta ? (
          <StateRow label="目标">
            <div className="state-line">
              <Tag color={goalMeta.color}>{goalMeta.label}</Tag>
              <span className="state-text">{state.goal.text}</span>
            </div>
          </StateRow>
        ) : null}

        {state.overrides.length ? (
          <StateRow label="本次例外">
            {state.overrides.map((item) => (
              <div key={item.id} className="state-line">
                <Tag color="orange">例外</Tag>
                <span className="state-text">{item.text}</span>
              </div>
            ))}
          </StateRow>
        ) : null}

        {state.steps.length ? (
          <StateRow label="步骤">
            {[...unfinished, ...finished].map((step) => {
              const meta = STEP_STATUS[step.status] || STEP_STATUS.todo;
              return (
                <div key={step.id} className="state-line">
                  <Tag color={meta.color}>{meta.label}</Tag>
                  <span className="state-text">{step.text}</span>
                </div>
              );
            })}
          </StateRow>
        ) : null}

        {state.artifacts.length ? (
          <StateRow label="产物">
            {state.artifacts.map((item) => (
              <div key={item.id} className="state-line">
                <Tag>{item.kind}</Tag>
                <CopyableId value={item.handle} head={28} tail={10} />
                {item.note ? <span className="state-note">{item.note}</span> : null}
              </div>
            ))}
          </StateRow>
        ) : null}

        {state.facts.length ? (
          <StateRow label="已确认事实">
            {state.facts.map((item) => (
              <div key={item.id} className="state-line">
                <span className="state-text">{item.text}</span>
              </div>
            ))}
          </StateRow>
        ) : null}

        {state.entities.length ? (
          <StateRow label="实体绑定">
            {state.entities.map((item) => (
              <div key={item.id} className="state-line">
                <span className="state-text">
                  {item.name} = {item.value}
                </span>
                {item.aliases?.length ? (
                  <span className="state-note">别名：{item.aliases.join("、")}</span>
                ) : null}
              </div>
            ))}
          </StateRow>
        ) : null}

        {state.decisions.length ? (
          <StateRow label="决策">
            {state.decisions.map((item) => (
              <div key={item.id} className="state-line">
                <span className="state-text">{item.text}</span>
                {item.reason ? (
                  <span className="state-note">理由：{item.reason}</span>
                ) : null}
              </div>
            ))}
          </StateRow>
        ) : null}

        {state.dead_ends.length ? (
          <StateRow label="死路">
            {state.dead_ends.map((item) => (
              <div key={item.id} className="state-line">
                <Tag color="red">不要重试</Tag>
                <span className="state-text">{item.text}</span>
                {item.why ? <span className="state-note">原因：{item.why}</span> : null}
              </div>
            ))}
          </StateRow>
        ) : null}
      </div>

      <Collapse
        ghost
        size="small"
        style={{ marginTop: 8 }}
        items={[
          {
            key: "raw",
            label: "原始 JSON",
            children: <pre className="state-json">{JSON.stringify(state, null, 2)}</pre>,
          },
        ]}
      />
    </Card>
  );
}