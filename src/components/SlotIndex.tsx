import type { SlotInfo } from "../api/types";

export function SlotIndex({ slot }: { slot: SlotInfo }) {
  return (
    <span className="slot-index" title={`第 ${slot.order} 阶段`}>
      {slot.order}
    </span>
  );
}