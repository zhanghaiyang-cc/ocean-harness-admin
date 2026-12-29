import { useState } from "react";
import { Collapse, Space, Tag, Typography } from "antd";
import { LoadingOutlined } from "@ant-design/icons";
import type { ChatTraceState } from "../api/types";
import { VaultText } from "./VaultText";

const CALL_POINT_LABELS: Record<string, string> = {
  gatekeeper: "准入判断",
  planner: "规划",
  planner_replan: "重新规划",
  planner_checkpoint: "计划检查",
  argument_builder: "参数生成",
  react_task: "子任务",
  reviewer: "审查",
  reply_finalizer: "回复生成",
};

const STATUS_LABELS: Record<string, string> = {
  ok: "成功",
  failed: "失败",
  skipped: "跳过",
};

export function ChatProcessPanel({
  trace,
  live = false,
}: {
  trace: ChatTraceState;
  live?: boolean;
}) {
  const [active, setActive] = useState<string[]>(live ? ["process"] : []);
  const count = trace.steps.length;
  if (!count && !trace.thinking.length && !trace.suppressed) {
    return null;
  }
  return (
    <Collapse
      ghost
      size="small"
      className="chat-process"
      activeKey={active}
      onChange={(keys) => setActive(Array.isArray(keys) ? keys : [keys])}
      items={[
        {
          key: "process",
          label: (
            <Space size={6} wrap>
              {live ? <LoadingOutlined /> : null}
              <span className="chat-process-title">执行过程</span>
              <Tag bordered={false}>{count} 步</Tag>
              {trace.suppressed ? (
                <Tag bordered={false} color="warning">
                  思考已隐藏
                </Tag>
              ) : null}
            </Space>
          ),
          children: (
            <div className="chat-process-body">
              {count ? (
                <div className="chat-process-steps">
                  {trace.steps.map((step) => (
                    <div className="chat-process-step" key={step.key}>
                      <span className={`chat-process-dot ${step.status || ""}`} />
                      <div className="chat-process-step-body">
                        <div className="chat-process-step-head">
                          <span className="chat-process-step-title">
                            {step.title || step.stage}
                          </span>
                          {step.tool ? <Tag bordered={false}>{step.tool}</Tag> : null}
                          {step.status && STATUS_LABELS[step.status] ? (
                            <span className={`chat-process-status ${step.status}`}>
                              {STATUS_LABELS[step.status]}
                            </span>
                          ) : null}
                          {step.durationMs ? (
                            <span className="chat-process-step-time">
                              {step.durationMs} ms
                            </span>
                          ) : null}
                        </div>
                        {step.summary ? (
                          <div className="chat-process-step-summary">{step.summary}</div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {trace.thinking.length ? (
                <div className="chat-process-thinking">
                  {trace.thinking.map((block) => (
                    <div className="chat-process-thinking-block" key={block.key}>
                      <div className="chat-process-thinking-label">
                        {CALL_POINT_LABELS[block.callPoint] || block.callPoint || "思考"}
                      </div>
                      <div className="chat-process-thinking-text">
                        <VaultText text={block.text} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {trace.suppressed ? (
                <Typography.Text type="secondary" className="chat-process-suppressed">
                  本轮调用了工具或沿用了上一轮检索证据，原始思考内容不展示。
                </Typography.Text>
              ) : null}
            </div>
          ),
        },
      ]}
    />
  );
}