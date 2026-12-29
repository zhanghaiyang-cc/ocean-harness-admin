import { useEffect, useRef, useState } from "react";
import type { UsageBucket } from "../api/types";

const BAR_COLOR = "#a8c7fa";
const BAR_HOVER_COLOR = "#3b82f6";
const BAR_SELECTED_COLOR = "#1677ff";
const BAR_SELECTED_HOVER_COLOR = "#0958d9";
const COLUMN_HOVER_BAND = "rgba(22, 119, 255, 0.06)";
const COLUMN_SELECTED_BAND = "rgba(22, 119, 255, 0.10)";
const GRID_COLOR = "#eef1f5";
const AXIS_COLOR = "#e2e8f0";
const TEXT_COLOR = "#8a94a6";
const VALUE_TEXT_COLOR = "#64748b";
const ACTIVE_TEXT_COLOR = "#1677ff";
const MIN_WIDTH = 320;

const VALUE_DIGIT_OPTIONS = [2, 1, 0];

function trimZeros(value: number, digits: number) {
  return value
    .toFixed(digits)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*?)0+$/, "$1");
}

function compactTokens(value: number, digits = 2) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${trimZeros(value / 1_000_000_000, digits)}B`;
  if (abs >= 1_000_000) return `${trimZeros(value / 1_000_000, digits)}M`;
  if (abs >= 1_000) return `${trimZeros(value / 1_000, digits)}k`;
  return String(Math.round(value));
}

function bucketLabel(bucket: string) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bucket);
  if (day) return `${Number(day[2])}/${Number(day[3])}`;
  return bucket;
}

function textWidth(text: string, fontSize: number) {
  return text.length * fontSize * 0.6;
}

export function TokenTrendChart({
  items,
  height = 280,
  selectedBucket = null,
  onSelect,
}: {
  items: UsageBucket[];
  height?: number;
  selectedBucket?: string | null;
  onSelect?: (bucket: string | null) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  const [hoveredBucket, setHoveredBucket] = useState<string | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next) setWidth(Math.max(MIN_WIDTH, Math.round(next)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!selectedBucket || !onSelect) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target as Element | null;
      if (target?.closest?.("[data-bucket]")) return;
      onSelect(null);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [selectedBucket, onSelect]);

  const empty = !items.length || !items.some((item) => item.total_tokens > 0);

  const chartWidth = width;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 48;
  const padBottom = 30;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const baseline = padTop + plotHeight;

  const max = items.reduce((peak, item) => Math.max(peak, item.total_tokens), 0) || 1;
  const step = plotWidth / Math.max(items.length, 1);
  const barWidth = Math.max(4, Math.min(56, step * 0.56));
  const axisLabelEvery = Math.max(1, Math.ceil(48 / step));
  const maxIndex = items.findIndex((item) => item.total_tokens === max);
  const selectedIndex = selectedBucket
    ? items.findIndex((item) => item.bucket === selectedBucket)
    : -1;
  const hoveredIndex = hoveredBucket
    ? items.findIndex((item) => item.bucket === hoveredBucket)
    : -1;

  const valueFontSize = step >= 38 ? 11 : 10;
  const valueDigits = VALUE_DIGIT_OPTIONS.find((digits) =>
    items.every(
      (item) => textWidth(compactTokens(item.total_tokens, digits), valueFontSize) + 4 <= step,
    ),
  );
  const valueLabelEvery =
    valueDigits === undefined
      ? Math.max(1, Math.ceil((textWidth(compactTokens(max), valueFontSize) + 10) / step))
      : 1;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    value: max * ratio,
    y: baseline - plotHeight * ratio,
  }));

  const isFocused = (index: number) => index === selectedIndex || index === hoveredIndex;
  const formatValue = (value: number) => compactTokens(value, valueDigits ?? 2);
  const adjacentToFocus = (index: number) =>
    [selectedIndex, hoveredIndex].some(
      (focus) => focus >= 0 && Math.abs(index - focus) === 1,
    );
  const showValueLabel = (index: number) => {
    const item = items[index];
    if (isFocused(index)) return true;
    if (item.total_tokens <= 0) return false;
    if (valueLabelEvery === 1) return true;
    if (adjacentToFocus(index)) return false;
    if (index === maxIndex || index === items.length - 1) return true;
    return index % valueLabelEvery === 0;
  };

  const showAxisLabel = (index: number) => {
    if (isFocused(index) || index === items.length - 1) return true;
    if (axisLabelEvery === 1) return true;
    if (adjacentToFocus(index)) return false;
    return index % axisLabelEvery === 0;
  };

  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      {empty ? (
        <div
          style={{
            height,
            display: "grid",
            placeItems: "center",
            color: "#94a3b8",
            border: "1px dashed #dbe3ee",
            borderRadius: 12,
            background: "#f8fafc",
          }}
        >
          暂无数据
        </div>
      ) : (
        <svg
          width={chartWidth}
          height={height}
          viewBox={`0 0 ${chartWidth} ${height}`}
          role="img"
          aria-label={`Token 趋势，共 ${items.length} 个时间桶，峰值 ${compactTokens(max)} tokens`}
          style={{ display: "block" }}
        >
          <text x={padLeft - 56} y={12} fontSize={11} fill={TEXT_COLOR}>
            Tokens
          </text>

          {items.map((item, index) => {
            const isSelected = index === selectedIndex;
            const isHovered = index === hoveredIndex;
            if (!isSelected && !isHovered) return null;
            return (
              <rect
                key={`band-${item.bucket}`}
                x={padLeft + step * index}
                y={padTop}
                width={step}
                height={plotHeight}
                fill={isSelected ? COLUMN_SELECTED_BAND : COLUMN_HOVER_BAND}
              />
            );
          })}

          {ticks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={chartWidth - padRight}
                y2={tick.y}
                stroke={tick.value === 0 ? AXIS_COLOR : GRID_COLOR}
              />
              <text
                x={padLeft - 10}
                y={tick.y + 4}
                fontSize={11}
                fill={TEXT_COLOR}
                textAnchor="end"
              >
                {compactTokens(tick.value, 1)}
              </text>
            </g>
          ))}

          {items.map((item, index) => {
            const barHeight = (item.total_tokens / max) * plotHeight;
            const x = padLeft + step * index + (step - barWidth) / 2;
            const y = baseline - barHeight;
            const isSelected = index === selectedIndex;
            const isHovered = index === hoveredIndex;
            const fill = isSelected
              ? isHovered
                ? BAR_SELECTED_HOVER_COLOR
                : BAR_SELECTED_COLOR
              : isHovered
                ? BAR_HOVER_COLOR
                : BAR_COLOR;
            return (
              <rect
                key={item.bucket}
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(barHeight, 0)}
                fill={fill}
                style={{ transition: "fill 120ms ease" }}
              />
            );
          })}

          {items.map((item, index) => {
            if (!showValueLabel(index)) return null;
            const barHeight = (item.total_tokens / max) * plotHeight;
            const active = isFocused(index);
            return (
              <text
                key={`value-${item.bucket}`}
                x={padLeft + step * index + step / 2}
                y={baseline - barHeight - 8}
                fontSize={valueFontSize}
                fontWeight={active ? 600 : 400}
                fill={active ? ACTIVE_TEXT_COLOR : VALUE_TEXT_COLOR}
                textAnchor="middle"
                style={{ pointerEvents: "none" }}
              >
                {formatValue(item.total_tokens)}
              </text>
            );
          })}

          {items.map((item, index) => {
            if (!showAxisLabel(index)) return null;
            const active = isFocused(index);
            return (
              <text
                key={`axis-${item.bucket}`}
                x={padLeft + step * index + step / 2}
                y={baseline + 18}
                fontSize={11}
                fontWeight={active ? 600 : 400}
                fill={active ? ACTIVE_TEXT_COLOR : TEXT_COLOR}
                textAnchor="middle"
                style={{ pointerEvents: "none" }}
              >
                {bucketLabel(item.bucket)}
              </text>
            );
          })}

          {items.map((item, index) => (
            <rect
              key={`hit-${item.bucket}`}
              data-bucket={item.bucket}
              x={padLeft + step * index}
              y={padTop - 16}
              width={step}
              height={plotHeight + 16 + padBottom}
              fill="transparent"
              style={{ cursor: onSelect ? "pointer" : "default" }}
              onMouseEnter={() => setHoveredBucket(item.bucket)}
              onMouseLeave={() => setHoveredBucket(null)}
              onClick={() => onSelect?.(item.bucket)}
            >
              <title>
                {`${item.bucket}：${compactTokens(item.total_tokens)} tokens，${item.requests} 次请求${onSelect ? "，点击查看当日明细" : ""}`}
              </title>
            </rect>
          ))}
        </svg>
      )}
    </div>
  );
}
