import type { TraceObservation } from "../api/types";
import { observationLabel } from "./trace";

type PhaseKey =
  | "prepare"
  | "gate"
  | "capability"
  | "plan"
  | "select"
  | "execute"
  | "review"
  | "replan"
  | "finalize"
  | "memory"
  | "error";

const PHASE_LABEL: Record<PhaseKey, string> = {
  prepare: "管道准备",
  gate: "守门",
  capability: "能力筛选",
  plan: "计划",
  select: "工具与技能选择",
  execute: "步骤执行",
  review: "审查",
  replan: "重规划决策",
  finalize: "回复收口",
  memory: "画像抽取",
  error: "管道异常",
};

const PHASE_BY_NAME: Record<string, PhaseKey> = {
  pipeline_start: "prepare",
  pipeline_entry: "prepare",
  tool_catalog: "prepare",
  gatekeeper: "gate",
  gatekeeper_plugin: "gate",
  keyword_gatekeeper: "gate",
  pipeline_short_circuit: "gate",
  candidate_selector: "capability",
  candidate_selector_answer: "capability",
  candidate_requests_ignored: "capability",
  candidate_requests_exhausted: "capability",
  intent_router: "capability",
  intent_router_plugin: "capability",
  intent_router_default: "capability",
  planner: "plan",
  planner_replan: "plan",
  planner_phase: "plan",
  planner_checkpoint: "plan",
  tool_selector: "select",
  react_executor: "execute",
  react_executor_wave: "execute",
  react_task: "execute",
  tool_runner: "execute",
  tool_runner_placeholder_blocked: "execute",
  reviewer: "review",
  react_replan: "replan",
  reply_finalizer_plugin: "finalize",
  reply_finalizer: "finalize",
  reply_finalizer_llm_failed: "finalize",
  memory_extraction: "memory",
  plain_agent: "finalize",
  segment_writer_missing: "finalize",
  gate_manual_mark: "finalize",
  pending_state_persisted: "finalize",
  pending_state_persist_failed: "finalize",
  pipeline_failed: "error",
  react_timeout: "error",
};

export type LayerStatus = "done" | "warn" | "error";

export interface TraceLayer {
  key: string;
  phase: PhaseKey;
  label: string;
  round: number;
  stages: TraceObservation[];
  nodes: TraceObservation[];
  entries: TraceObservation[];
  children: Map<string, TraceObservation[]>;
  start: number;
  end: number;
  duration: number;
  status: LayerStatus;
  llmCalls: number;
  toolCalls: number;
}

export type NodeGroupMode = "single" | "parallel" | "batch";

export interface NodeGroup {
  nodes: TraceObservation[];
  mode: NodeGroupMode;
}

export const startMs = (item: TraceObservation): number =>
  item.start_time ? Date.parse(item.start_time) || 0 : 0;
export const endMs = (item: TraceObservation): number => {
  const start = startMs(item);
  return Math.max(item.end_time ? Date.parse(item.end_time) || start : start, start);
};

function phaseOf(name: string): PhaseKey {
  if (PHASE_BY_NAME[name]) return PHASE_BY_NAME[name];
  if (name.startsWith("tool:") || name.startsWith("tool_runner")) return "execute";
  if (name.startsWith("gatekeeper")) return "gate";
  if (name.startsWith("candidate_")) return "capability";
  if (name.startsWith("planner")) return "plan";
  if (name.startsWith("intent_router")) return "capability";
  if (name.startsWith("react_executor") || name.startsWith("react_task")) return "execute";
  if (name.startsWith("reply_finalizer")) return "finalize";
  return "error";
}

function layerStatus(nodes: TraceObservation[]): LayerStatus {
  if (
    nodes.some((item) => item.level === "ERROR" || /(failed|failure|timeout)$/.test(item.name))
  ) {
    return "error";
  }
  if (
    nodes.some((item) =>
      /(retry|fallback|short_circuit|ignored|missing|skipped|exhausted)/.test(item.name),
    )
  ) {
    return "warn";
  }
  return "done";
}

export function nodeLabel(item: TraceObservation): string {
  const base = observationLabel(item.name, item.type);
  if (item.type !== "span") return base;
  const meta = item.metadata || {};
  const step = typeof meta.step_id === "string" ? meta.step_id : "";
  const tool =
    typeof meta.tool_id === "string"
      ? meta.tool_id
      : typeof meta.tool === "string"
        ? meta.tool
        : "";
  const executed = typeof meta.executed === "string" ? meta.executed : "";
  const retry = Number(meta.retry_count || 0);
  const attempt = Number(meta.attempt || 0);
  const attempts = Number(meta.attempts || 0);
  const phase = Number(meta.phase || 0);
  const wave = Number(meta.wave || 0);
  const concurrency = Number(meta.concurrency || 0);
  const extra = [
    step,
    tool || executed,
    phase > 0 ? `阶段 ${phase}` : "",
    wave > 0 ? `波次 ${wave}` : "",
    concurrency > 1 ? `${concurrency} 并发` : "",
    retry > 0 ? `重试 ${retry}` : "",
    attempt > 0 ? `第 ${attempt} 次` : "",
    attempts > 0 ? `共 ${attempts} 次` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return extra ? `${base} · ${extra}` : base;
}

function collapseToolSelector(layer: TraceLayer): void {
  const selectors = layer.nodes.filter((item) => item.name === "tool_selector");
  if (selectors.length < 2) return;
  const isSummary = (item: TraceObservation) =>
    String((item.metadata || {}).step_key || "") === "tool_selector:0";
  const summaries = selectors.filter(isSummary);
  const steps = selectors.filter((item) => !isSummary(item));
  if (!summaries.length || !steps.length) return;
  for (const step of steps) {
    const at = layer.entries.indexOf(step);
    // Already nested (e.g. under a react_executor_wave); leave it there.
    if (at < 0) continue;
    let summary = summaries[0];
    for (const candidate of summaries.slice(1)) {
      if (
        Math.abs(startMs(candidate) - startMs(step)) <
        Math.abs(startMs(summary) - startMs(step))
      ) {
        summary = candidate;
      }
    }
    layer.entries.splice(at, 1);
    const children = layer.children.get(summary.id) || [];
    children.push(step);
    layer.children.set(summary.id, children);
  }
}

function mergeBackgroundLayers(layers: TraceLayer[]): void {
  const finalize = [...layers].reverse().find((layer) => layer.phase === "finalize");
  if (!finalize) return;
  const background = layers.filter((layer) => layer.phase === "memory");
  if (!background.length) return;
  for (const layer of background) {
    for (const node of layer.nodes) {
      if (!finalize.nodes.includes(node)) finalize.nodes.push(node);
    }
    for (const entry of layer.entries) {
      if (!finalize.entries.includes(entry)) finalize.entries.push(entry);
    }
    for (const [parentId, children] of layer.children) {
      const existing = finalize.children.get(parentId) || [];
      for (const child of children) {
        if (!existing.includes(child)) existing.push(child);
      }
      finalize.children.set(parentId, existing);
    }
    const at = layers.indexOf(layer);
    if (at >= 0) layers.splice(at, 1);
  }
  finalize.status = layerStatus(finalize.nodes);
}

export function buildLayers(
  observations: TraceObservation[],
  traceName: string,
): TraceLayer[] {
  const ordered = observations
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        startMs(a.item) - startMs(b.item) ||
        endMs(a.item) - endMs(b.item) ||
        a.index - b.index,
    )
    .map(({ item }) => item);
  const order = new Map(ordered.map((item, index) => [item.id, index]));
  const byId = new Map(ordered.map((item) => [item.id, item]));

  const knownIds = new Set(ordered.map((item) => item.id));
  const orphanParents = ordered
    .map((item) => item.parent_id)
    .filter((parentId) => parentId && !knownIds.has(parentId));
  const containerIds = new Set([
    ...orphanParents,
    ...ordered
      .filter(
        (item) => !item.parent_id && (item.name === traceName || item.name === "chat_request"),
      )
      .map((item) => item.id),
  ]);
  const isContainer = (item: TraceObservation) => containerIds.has(item.id);
  const isStage = (item: TraceObservation) =>
    item.type === "span" &&
    !item.name.startsWith("tool:") &&
    !isContainer(item) &&
    (!item.parent_id || containerIds.has(item.parent_id));

  const stages = ordered
    .filter(isStage)
    .sort(
      (a, b) =>
        endMs(a) - endMs(b) ||
        startMs(a) - startMs(b) ||
        (order.get(a.id) || 0) - (order.get(b.id) || 0),
    );
  const stageIds = new Set(stages.map((item) => item.id));

  const layers: TraceLayer[] = [];
  let round = 1;
  for (const stage of stages) {
    if (stage.name === "react_replan") round += 1;
    const phase = phaseOf(stage.name);
    const last = layers[layers.length - 1];
    if (last && last.phase === phase && last.round === round) {
      last.stages.push(stage);
      last.nodes.push(stage);
      last.start = Math.min(last.start, startMs(stage));
      last.end = Math.max(last.end, endMs(stage));
      continue;
    }
    layers.push({
      key: `${layers.length}-${phase}-${stage.id}`,
      phase,
      label: PHASE_LABEL[phase],
      round,
      stages: [stage],
      nodes: [stage],
      entries: [],
      children: new Map(),
      start: startMs(stage),
      end: endMs(stage),
      duration: 0,
      status: "done",
      llmCalls: 0,
      toolCalls: 0,
    });
  }
  if (layers.length === 0) {
    if (!ordered.some((item) => !isContainer(item))) return [];
    layers.push({
      key: "0-root",
      phase: "prepare",
      label: "本次问答",
      round: 1,
      stages: [],
      nodes: [],
      entries: [],
      children: new Map(),
      start: 0,
      end: 0,
      duration: 0,
      status: "done",
      llmCalls: 0,
      toolCalls: 0,
    });
  }

  const layerByPhase = new Map<PhaseKey, TraceLayer[]>();
  for (const layer of layers) {
    const pool = layerByPhase.get(layer.phase) || [];
    pool.push(layer);
    layerByPhase.set(layer.phase, pool);
  }

  const midpoint = (item: TraceObservation) => {
    const start = startMs(item);
    return start + Math.max(0, endMs(item) - start) / 2;
  };

  const fallbackLayer = (item: TraceObservation): TraceLayer => {
    const point = midpoint(item);
    let previous: TraceLayer | null = null;
    for (const layer of layers) {
      if (layer.end <= point) previous = layer;
    }
    return previous || layers[0];
  };

  const pickLayer = (item: TraceObservation, phase: PhaseKey): TraceLayer => {
    const pool = layerByPhase.get(phase) || [];
    const point = midpoint(item);
    let best: TraceLayer | null = null;
    let bestSpan = Number.POSITIVE_INFINITY;
    for (const layer of pool) {
      if (layer.start <= point && point <= layer.end) {
        const span = layer.end - layer.start;
        if (span < bestSpan) {
          best = layer;
          bestSpan = span;
        }
      }
    }
    if (best) return best;
    let nearest: TraceLayer | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const layer of pool) {
      const distance =
        point < layer.start ? layer.start - point : point > layer.end ? point - layer.end : 0;
      if (distance < bestDistance) {
        nearest = layer;
        bestDistance = distance;
      }
    }
    return nearest || fallbackLayer(item);
  };

  const declaredStage = (item: TraceObservation): TraceObservation | null => {
    let current = byId.get(item.parent_id);
    let guard = 0;
    while (current && guard < 16) {
      guard += 1;
      if (containerIds.has(current.id)) return null;
      if (stageIds.has(current.id)) return current;
      current = current.parent_id ? byId.get(current.parent_id) : undefined;
    }
    return null;
  };

  const isRetryStage = (item: TraceObservation) => /^tool_runner_/.test(item.name);

  const stageContainers = new Map<string, string>();
  for (const layer of layers) {
    for (const stage of layer.stages) {
      if (!isRetryStage(stage)) continue;
      const stageStart = startMs(stage);
      const stageEnd = endMs(stage);
      const stageMid = stageStart + (stageEnd - stageStart) / 2;
      let chosen: TraceObservation | null = null;
      let chosenSpan = Number.POSITIVE_INFINITY;
      let chosenContains = false;
      for (const other of layer.stages) {
        if (other.id === stage.id || other.name !== "react_executor") continue;
        const otherStart = startMs(other);
        const otherEnd = endMs(other);
        if (otherEnd <= otherStart || otherStart > stageStart + 5 || otherEnd + 5 < stageStart) {
          continue;
        }
        if (otherEnd - otherStart <= stageEnd - stageStart) continue;
        const contains = otherStart <= stageMid && stageMid <= otherEnd;
        const span = otherEnd - otherStart;
        if ((contains && !chosenContains) || (contains === chosenContains && span < chosenSpan)) {
          chosen = other;
          chosenSpan = span;
          chosenContains = contains;
        }
      }
      if (chosen) stageContainers.set(stage.id, chosen.id);
    }
    const waves = layer.stages.filter((item) => item.name === "react_executor_wave");
    if (!waves.length) continue;
    for (const stage of layer.stages) {
      if (stage.name === "react_executor_wave" || stageContainers.has(stage.id)) continue;
      const stepId =
        typeof stage.metadata?.step_id === "string" ? stage.metadata.step_id : "";
      if (!stepId) continue;
      const stageMid = startMs(stage) + (endMs(stage) - startMs(stage)) / 2;
      let chosenWave: TraceObservation | null = null;
      let chosenSpan = Number.POSITIVE_INFINITY;
      for (const wave of waves) {
        const stepIds = Array.isArray(wave.metadata?.step_ids)
          ? wave.metadata.step_ids.map(String)
          : [];
        if (!stepIds.includes(stepId)) continue;
        if (startMs(wave) <= stageMid && stageMid <= endMs(wave)) {
          const span = endMs(wave) - startMs(wave);
          if (span < chosenSpan) {
            chosenWave = wave;
            chosenSpan = span;
          }
        }
      }
      if (chosenWave) stageContainers.set(stage.id, chosenWave.id);
    }
  }

  const forcedParent = new Map<string, string>();
  for (const item of ordered) {
    if (isContainer(item) || isStage(item)) continue;
    const declared = declaredStage(item);
    const layer = pickLayer(item, phaseOf((declared || item).name));
    const parentStages = layer.stages.filter((stage) => !isRetryStage(stage));
    if (!parentStages.length) {
      layer.nodes.push(item);
      continue;
    }
    const point = midpoint(item);
    let parent: TraceObservation | null = null;
    let parentSpan = Number.POSITIVE_INFINITY;
    for (const stage of parentStages) {
      if (startMs(stage) <= point && point <= endMs(stage)) {
        const span = endMs(stage) - startMs(stage);
        if (span < parentSpan) {
          parent = stage;
          parentSpan = span;
        }
      }
    }
    if (!parent) {
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const stage of parentStages) {
        const start = startMs(stage);
        const end = endMs(stage);
        const distance =
          (point < start ? start - point : point > end ? point - end : 0) +
          (end === start ? 1000 : 0);
        if (distance < nearestDistance) {
          parent = stage;
          nearestDistance = distance;
        }
      }
    }
    if (parent) forcedParent.set(item.id, parent.id);
    layer.nodes.push(item);
  }

  for (const layer of layers) {
    const nodeIds = new Set(layer.nodes.map((item) => item.id));
    layer.nodes.sort(
      (a, b) => startMs(a) - startMs(b) || (order.get(a.id) || 0) - (order.get(b.id) || 0),
    );
    const attach = (item: TraceObservation, parentId: string) => {
      const siblings = layer.children.get(parentId) || [];
      siblings.push(item);
      layer.children.set(parentId, siblings);
    };
    for (const item of layer.nodes) {
      const container = stageContainers.get(item.id);
      if (container) {
        attach(item, container);
        continue;
      }
      const parentId = forcedParent.get(item.id) || item.parent_id;
      if (parentId && nodeIds.has(parentId)) {
        attach(item, parentId);
      } else {
        layer.entries.push(item);
      }
    }
    const times = layer.nodes.flatMap((item) => [startMs(item), endMs(item)]).filter(Boolean);
    const latency = Math.max(0, ...layer.nodes.map((item) => item.latency_ms || 0));
    layer.start = times.length ? Math.min(...times) : 0;
    layer.end = times.length ? Math.max(...times) : layer.start;
    layer.duration = Math.max(layer.end - layer.start, latency);
    layer.status = layerStatus(layer.nodes);
    layer.llmCalls = layer.nodes.filter((item) => item.type === "generation").length;
    layer.toolCalls = layer.nodes.filter(
      (item) => item.name.startsWith("tool:") || "tool" in (item.metadata || {}),
    ).length;
  }

  for (const layer of layers) collapseToolSelector(layer);
  mergeBackgroundLayers(layers);

  return layers;
}

function concurrentWith(group: TraceObservation[], node: TraceObservation): boolean {
  const nodeStart = startMs(node);
  const nodeEnd = endMs(node);
  const starts = group.map(startMs);
  const ends = group.map(endMs);
  const groupStart = Math.min(...starts);
  const groupEnd = Math.max(...ends);
  if (Math.abs(nodeStart - groupStart) > 50) return false;
  // Zero-duration events at the same instant are batch siblings.
  if (nodeStart === nodeEnd && groupStart === groupEnd) return true;
  return nodeStart < groupEnd && groupStart < nodeEnd;
}

export function groupSiblings(
  nodes: TraceObservation[],
  forceParallel = false,
): NodeGroup[] {
  if (forceParallel && nodes.length > 1) {
    const ranges = new Set(nodes.map((item) => `${startMs(item)}-${endMs(item)}`));
    return [{ nodes, mode: ranges.size === 1 ? "batch" : "parallel" }];
  }
  const groups: NodeGroup[] = [];
  for (const node of nodes) {
    const last = groups[groups.length - 1];
    if (last && concurrentWith(last.nodes, node)) {
      last.nodes.push(node);
      continue;
    }
    groups.push({ nodes: [node], mode: "single" });
  }
  for (const group of groups) {
    if (group.nodes.length < 2) continue;
    const starts = group.nodes.map(startMs);
    const ends = group.nodes.map(endMs);
    const sameRange =
      Math.max(...starts) - Math.min(...starts) <= 50 &&
      Math.max(...ends) - Math.min(...ends) <= 50;
    group.mode = sameRange ? "batch" : "parallel";
  }
  return groups;
}
