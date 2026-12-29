import { Card, Tag, Typography } from "antd";
import type { SlotInfo } from "../api/types";
import { SlotIndex } from "./SlotIndex";

export function BuiltinStageCard({ slot }: { slot: SlotInfo }) {
  return (
    <Card
      size="small"
      className="slot-card is-builtin"
      style={{ borderTopColor: "#722ed1" }}
      title={
        <span className="slot-title">
          <SlotIndex slot={slot} />
          {slot.title.replace(/^[①②③④⑤⑥]\s*/, "")}
        </span>
      }
      extra={<Tag color="geekblue">内置阶段</Tag>}
    >
      <Typography.Paragraph className="slot-desc">{slot.description}</Typography.Paragraph>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Typography.Text className="slot-code">{slot.implementation}</Typography.Text>
        <Typography.Text type="secondary">无需装配</Typography.Text>
      </div>
    </Card>
  );
}