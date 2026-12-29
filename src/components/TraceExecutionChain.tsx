import { useMemo, useState } from "react";
import { Button, Empty, Tag } from "antd";
import {
  CheckCircleFilled,
  CloseCircleFilled,
  DownOutlined,
  ExclamationCircleFilled,
} from "@ant-design/icons";
import type { TraceObservation } from "../api/types";
import { formatDuration, outputPreview, pretty } from "../utils/trace";
import { VaultText } from "./VaultText";
import {
  buildLayers,
  groupSiblings,
  nodeLabel,
  startMs,
  type LayerStatus,
  type TraceLayer,
} from "../utils/traceLayers";

export function TraceExecutionChain({
  observations,
  traceName,
}: {
  observations: TraceObservation[];
  traceName: string;
}) {
  const layers = useMemo(() => buildLayers(observations, traceName), [observations, traceName]);
  const mainLayers = useMemo(
    () => layers.filter((layer) => layer.phase !== "memory"),
    [layers],
  );
  const displayLayers = useMemo(
    () => [...mainLayers, ...layers.filter((layer) => layer.phase === "memory")],
    [mainLayers, layers],
  );
  const [openLayers, setOpenLayers] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    layers.forEach((layer) => {
      if (layer.status === "error") initial[layer.key] = true;
    });
    const last = layers.filter((layer) => layer.phase !== "memory").pop();
    if (last) initial[last.key] = true;
    return initial;
  });
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({});

  if (observations.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有 observation" />;
  }

  const nodeCount = layers.reduce((sum, layer) => sum + layer.nodes.length, 0);
  const llmCalls = layers.reduce((sum, layer) => sum + layer.llmCalls, 0);
  const toolCalls = layers.reduce((sum, layer) => sum + layer.toolCalls, 0);
  const errorLayers = layers.filter((layer) => layer.status === "error").length;
  const warnLayers = layers.filter((layer) => layer.status === "warn").length;
  const lastLayer = mainLayers[mainLayers.length - 1] || layers[layers.length - 1];
  const failedEnd = lastLayer?.status === "error";
  const closed = lastLayer?.phase === "finalize" && !failedEnd;
  const summaryTone = closed
    ? "trace-exec-good"
    : failedEnd
      ? "trace-exec-bad"
      : "trace-exec-warn";
  const summaryText = closed ? "已收口" : failedEnd ? "中断于此" : "执行到此";

  const toggleLayer = (key: string) =>
    setOpenLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  const toggleNode = (key: string) =>
    setOpenNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  const openAll = () =>
    setOpenLayers(Object.fromEntries(displayLayers.map((layer) => [layer.key, true])));
  const closeAll = () => setOpenLayers({});

  return (
    <div className="trace-exec">
      <div className="trace-exec-head">
        <div className="trace-exec-title">执行链路</div>
        <div className="trace-exec-actions">
          <Button size="small" type="link" onClick={openAll}>
            展开所有层
          </Button>
          <Button size="small" type="link" onClick={closeAll}>
            收起所有层
          </Button>
        </div>
      </div>
      <div className="trace-exec-summary">
        <span className={summaryTone}>{summaryText}</span>
        <span>{layers.length} 个阶段层</span>
        <span>{nodeCount} 个节点</span>
        <span>{llmCalls} 次 LLM</span>
        <span>{toolCalls} 个工具调用</span>
        {errorLayers ? <span className="trace-exec-bad">{errorLayers} 个阶段异常</span> : null}
        {warnLayers ? <span className="trace-exec-warn">{warnLayers} 个阶段告警</span> : null}
      </div>
      <div className="trace-progress">
        {displayLayers.map((layer, index) => (
          <button
            key={layer.key}
            type="button"
            className={`trace-progress-seg ${layer.status}`}
            title={`第 ${index + 1} 层 · ${layer.label} · ${layer.status === "done" ? "完成" : layer.status === "warn" ? "告警" : "异常"}`}
            onClick={() => {
              setOpenLayers((prev) => ({ ...prev, [layer.key]: true }));
              document
                .getElementById(`trace-layer-${layer.key}`)
                ?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        ))}
      </div>

      <div className="trace-layers">
        {displayLayers.map((layer, index) => {
          const last = layer === lastLayer;
          const background = layer.phase === "memory";
          const open = Boolean(openLayers[layer.key]);
          const preview = layer.entries
            .map((item) => nodeLabel(item))
            .slice(0, 3)
            .join(" · ");
          return (
            <div
              key={layer.key}
              id={`trace-layer-${layer.key}`}
              className={`trace-layer ${layer.status} ${open ? "open" : ""}`}
            >
              <button
                type="button"
                className="trace-layer-head"
                onClick={() => toggleLayer(layer.key)}
                aria-expanded={open}
              >
                <span className="trace-layer-rail">
                  <span className="trace-layer-index">{String(index + 1).padStart(2, "0")}</span>
                </span>
                <span className="trace-layer-main">
                  <span className="trace-layer-name">
                    {layer.label}
                    {background ? <Tag className="trace-layer-round">后台</Tag> : null}
                    {layer.round > 1 &&
                    ["plan", "execute", "review", "replan"].includes(layer.phase) ? (
                      <Tag className="trace-layer-round">第 {layer.round} 轮</Tag>
                    ) : null}
                    <LayerBadge layer={layer} last={last} />
                  </span>
                  <span className="trace-layer-sub">
                    {background
                      ? "后台任务 · 随回复并行执行，不阻塞收口"
                      : `${layer.nodes.length} 个节点${layer.llmCalls ? ` · ${layer.llmCalls} 次 LLM` : ""}${layer.toolCalls ? ` · ${layer.toolCalls} 个工具` : ""}${preview ? ` · ${preview}` : ""}`}
                  </span>
                </span>
                <LayerStatusTag status={layer.status} />
                <span className={`trace-layer-duration ${layer.status === "error" ? "error" : ""}`}>
                  {formatDuration(layer.duration)}
                </span>
                <DownOutlined className="trace-layer-chevron" rotate={open ? 180 : 0} />
              </button>
              {open ? (
                <div className="trace-layer-body">
                  {groupSiblings(layer.entries, layer.phase === "finalize").map((group) =>
                    group.mode === "single" ? (
                      <TraceNode
                        key={group.nodes[0].id || `${group.nodes[0].name}-${startMs(group.nodes[0])}`}
                        item={group.nodes[0]}
                        layer={layer}
                        depth={0}
                        openNodes={openNodes}
                        onToggle={toggleNode}
                      />
                    ) : (
                      <div
                        key={`entry-parallel-${group.nodes[0].id}`}
                        className="trace-parallel-wrap"
                      >
                        <span className={`trace-parallel-tag ${group.mode}`}>
                          {group.mode === "batch" ? "同批执行" : "并行执行"} {group.nodes.length}
                        </span>
                        <div className="trace-parallel">
                          {group.nodes.map((child) => (
                            <TraceNode
                              key={child.id || `${child.name}-${startMs(child)}`}
                              item={child}
                              layer={layer}
                              depth={0}
                              openNodes={openNodes}
                              onToggle={toggleNode}
                            />
                          ))}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LayerBadge({ layer, last }: { layer: TraceLayer; last: boolean }) {
  if (!last) return null;
  if (layer.status === "error") {
    return <span className="trace-layer-flag error">中断于此</span>;
  }
  if (layer.phase === "finalize") {
    return <span className="trace-layer-flag done">已收口</span>;
  }
  return <span className="trace-layer-flag pending">执行到此</span>;
}

function LayerStatusTag({ status }: { status: LayerStatus }) {
  if (status === "error") {
    return (
      <span className="trace-layer-status error">
        <CloseCircleFilled /> 异常
      </span>
    );
  }
  if (status === "warn") {
    return (
      <span className="trace-layer-status warn">
        <ExclamationCircleFilled /> 告警
      </span>
    );
  }
  return (
    <span className="trace-layer-status done">
      <CheckCircleFilled /> 完成
    </span>
  );
}

function TraceNode({
  item,
  layer,
  depth,
  openNodes,
  onToggle,
}: {
  item: TraceObservation;
  layer: TraceLayer;
  depth: number;
  openNodes: Record<string, boolean>;
  onToggle: (key: string) => void;
}) {
  const children = layer.children.get(item.id) || [];
  const groups = groupSiblings(children, item.name === "react_executor_wave");
  const hasChildren = children.length > 0;
  const detailKey = `detail:${item.id}`;
  const childrenOpen = Boolean(openNodes[item.id]);
  const detailOpen = Boolean(openNodes[detailKey]);
  const rowOpen = hasChildren ? childrenOpen : detailOpen;
  const totalTokens = item.usage?.total || 0;
  const hasPayload =
    Boolean(item.status_message) ||
    Boolean(item.model) ||
    Object.keys(item.usage || {}).length > 0 ||
    item.input !== null ||
    item.output !== null ||
    Object.keys(item.metadata || {}).length > 0;
  const interactive = hasChildren || hasPayload;

  return (
    <div className={`trace-tree-node ${rowOpen ? "open" : ""}`}>
      <div
        className="trace-tree-row"
        role="button"
        tabIndex={0}
        title={nodeLabel(item)}
        aria-expanded={rowOpen}
        onClick={() => onToggle(hasChildren ? item.id : detailKey)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggle(hasChildren ? item.id : detailKey);
          }
        }}
        style={{ paddingLeft: 6 + Math.min(depth, 4) * 14 }}
      >
        <span className={`trace-node-dot ${dotClass(item)}`} />
        <span className="trace-node-name">{nodeLabel(item)}</span>
        {item.name === "memory_extraction" ? (
          <Tag className="trace-node-tag">后台</Tag>
        ) : null}
        {outputPreview(item) ? (
          <span className="trace-node-preview" style={{ color: "rgba(0,0,0,0.45)", fontSize: 12 }}>
            <VaultText text={outputPreview(item)} />
          </span>
        ) : null}
        {item.type === "generation" && item.model ? (
          <Tag className="trace-node-tag">{item.model}</Tag>
        ) : null}
        {totalTokens ? (
          <span className="trace-node-tokens">
            ↑{item.usage.input || 0} ↓{item.usage.output || 0}
          </span>
        ) : null}
        {item.level === "ERROR" ? <Tag color="red">ERROR</Tag> : null}
        {hasChildren && hasPayload ? (
          <button
            type="button"
            className="trace-node-detail-btn"
            onClick={(event) => {
              event.stopPropagation();
              onToggle(detailKey);
            }}
          >
            详情
          </button>
        ) : null}
        <span className={`trace-node-duration ${item.level === "ERROR" ? "error" : ""}`}>
          {formatDuration(item.latency_ms)}
        </span>
        {interactive ? (
          <DownOutlined className="trace-node-arrow" rotate={rowOpen ? 180 : 0} />
        ) : (
          <span className="trace-node-arrow" />
        )}
      </div>
      {detailOpen ? (
        <div className="trace-tree-detail" style={{ marginLeft: 12 + Math.min(depth, 4) * 14 }}>
          <DetailRow label="节点" value={item.name} />
          {item.type === "generation" ? <DetailRow label="模型" value={item.model || "-"} /> : null}
          {item.status_message ? <DetailRow label="状态信息" value={item.status_message} /> : null}
          {Object.keys(item.usage || {}).length ? (
            <DetailRow
              label="Tokens"
              value={Object.entries(item.usage)
                .map(([key, value]) => `${key}=${value}`)
                .join(" · ")}
            />
          ) : null}
          <DetailBlock label="输入" value={pretty(item.input)} />
          <DetailBlock label="输出" value={pretty(item.output)} />
          <DetailBlock label="元数据" value={pretty(item.metadata)} />
        </div>
      ) : null}
      {childrenOpen && groups.length ? (
        <div className="trace-tree-children" style={{ marginLeft: 12 + Math.min(depth, 4) * 14 }}>
          {groups.map((group) =>
            group.mode === "single" ? (
              <TraceNode
                key={group.nodes[0].id || `${group.nodes[0].name}-${startMs(group.nodes[0])}`}
                item={group.nodes[0]}
                layer={layer}
                depth={Math.min(depth + 1, 4)}
                openNodes={openNodes}
                onToggle={onToggle}
              />
            ) : (
              <div key={`${item.id}-parallel-${group.nodes[0].id}`} className="trace-parallel-wrap">
                <span className={`trace-parallel-tag ${group.mode}`}>
                  {group.mode === "batch" ? "同批执行" : "并行执行"} {group.nodes.length}
                </span>
                <div className="trace-parallel">
                  {group.nodes.map((child) => (
                    <TraceNode
                      key={child.id || `${child.name}-${startMs(child)}`}
                      item={child}
                      layer={layer}
                      depth={0}
                      openNodes={openNodes}
                      onToggle={onToggle}
                    />
                  ))}
                </div>
              </div>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="trace-detail-row">
      <span className="trace-detail-label">{label}</span>
      <span className="trace-detail-value">{value}</span>
    </div>
  );
}

function DetailBlock({ label, value }: { label: string; value: string }) {
  if (value === "-" || value === "{}") return null;
  return (
    <div className="trace-detail-block">
      <div className="trace-detail-label">{label}</div>
      <pre className="code-block trace-detail-pre">
        <VaultText text={value} />
      </pre>
    </div>
  );
}

function dotClass(item: TraceObservation): string {
  if (item.level === "ERROR") return "error";
  if (item.name.startsWith("tool:")) return "tool";
  if (item.type === "generation") return "llm";
  if (item.type === "event") return "event";
  return "span";
}