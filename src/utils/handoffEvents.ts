export const HANDOFF_PENDING_EVENT = "ocean-harness-handoff-pending";

let pendingCount = 0;

export function getHandoffPendingCount(): number {
  return pendingCount;
}

export function setHandoffPendingCount(count: number): void {
  pendingCount = Math.max(0, Math.floor(count));
  window.dispatchEvent(
    new CustomEvent(HANDOFF_PENDING_EVENT, { detail: pendingCount }),
  );
}

export function bumpHandoffPendingCount(delta: number): void {
  setHandoffPendingCount(pendingCount + delta);
}
