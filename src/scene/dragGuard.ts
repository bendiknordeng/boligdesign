/** Et drag som ender ved startpunktet skal heller ikke velge noe. */
let start: { x: number; y: number; id: number } | null = null;
let dragged = false;
if (typeof window !== "undefined") {
  const move = (e: PointerEvent) => {
    if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) dragged = true;
  };
  window.addEventListener("pointerdown", (e) => {
    dragged = !e.isPrimary || e.button !== 0 || e.altKey || e.metaKey;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", (e) => {
    move(e);
    start = null;
  }, true);
  window.addEventListener("pointercancel", () => {
    dragged = true;
    start = null;
  }, true);
}
export const wasDrag = () => dragged;
