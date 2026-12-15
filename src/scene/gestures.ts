import { useEffect, useRef } from "react";
import { useApp } from "../state/store";

export interface GestureHandlers {
  onMove: (dx: number, dy: number) => void;
  onLook?: (dx: number, dy: number) => void;
  onTrackpad?: (dx: number, dy: number, shift: boolean) => void;
  onZoom: (factor: number, x?: number, y?: number) => void;
  onRotate?: (deg: number) => void;
  onMouseWheel?: (pixels: number) => void;
}

export function useGestures(el: HTMLElement, handlers: GestureHandlers) {
  const h = useRef(handlers);
  h.current = handlers;
  useEffect(() => {
    const wheel = (e: WheelEvent) => {
      // Fang hjulet før OrbitControls. Én hendelse skal bare flytte kameraet én gang.
      e.preventDefault();
      e.stopImmediatePropagation();
      let unit = 1;
      if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = 32;
      if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = el.clientHeight;
      const dy = e.deltaY * unit;
      const dx = e.deltaX * unit;
      const delta = Math.max(-160, Math.min(160, dy));
      const { onLook, onMove, onTrackpad, onMouseWheel, onZoom } = h.current;
      if (e.ctrlKey) {
        onZoom(Math.exp(-dy * 0.012), e.clientX, e.clientY);
      } else if (e.altKey && onLook) {
        if (e.shiftKey || e.metaKey) onLook(0, (delta || dx) * 0.45);
        else onLook((delta || dx) * 0.45, 0);
      } else if (e.metaKey) {
        onZoom(Math.exp(-delta * 0.0015), e.clientX, e.clientY);
      } else if (e.altKey) {
        onMove(-dx, -dy);
      } else if (useApp.getState().trackpad) {
        onTrackpad?.(dx, dy, e.shiftKey);
      } else if (onMouseWheel) {
        onMouseWheel(delta);
      } else {
        onZoom(Math.exp(-delta * 0.0015), e.clientX, e.clientY);
      }
    };

    // Ta over modifiserte dra-bevegelser før OrbitControls.
    let modifiedDrag: number | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !(e.metaKey || e.altKey)) return;
      modifiedDrag = e.pointerId;
      el.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
    };
    const release = () => { modifiedDrag = null; };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !(e.metaKey || e.altKey)) return;
      if (!e.buttons || modifiedDrag !== e.pointerId) return;
      const s = useApp.getState();
      if (s.helpOpen || s.panel || document.activeElement?.matches("input, textarea, select")) return;
      const action = e.altKey && h.current.onLook ? h.current.onLook : h.current.onMove;
      action(e.movementX, e.movementY);
    };
    let lastRot = 0;
    const gStart = (e: Event) => {
      e.preventDefault();
      lastRot = 0;
    };
    const gChange = (e: Event) => {
      e.preventDefault();
      const { rotation } = e as Event & { rotation: number };
      h.current.onRotate?.(rotation - lastRot);
      lastRot = rotation;
    };
    const zoomBy = (factor: number) => h.current.onZoom(factor);
    useApp.getState().set({ zoomBy });
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", release);
    el.addEventListener("wheel", wheel, { passive: false, capture: true });
    el.addEventListener("gesturestart", gStart);
    el.addEventListener("gesturechange", gChange);
    return () => {
      if (useApp.getState().zoomBy === zoomBy) useApp.getState().set({ zoomBy: null });
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("lostpointercapture", release);
      el.removeEventListener("wheel", wheel, true);
      el.removeEventListener("gesturestart", gStart);
      el.removeEventListener("gesturechange", gChange);
    };
  }, [el]);
}
