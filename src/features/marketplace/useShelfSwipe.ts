import { useEffect, useEffectEvent, useRef, type MouseEvent, type PointerEvent } from "react";

// Shared by the Drip and Logo shelves. --pull tracks the hand without a render per pixel.
export function useShelfSwipe(length: number, onStep: (direction: number) => void) {
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);

  const scroll = useEffectEvent(onStep);

  useEffect(() => {
    const el = deck.current;
    if (!el || length < 2) return;
    let total = 0;
    let lastInput = -Infinity;
    let lastStep = -Infinity;

    // Wheel mice send ticks, trackpads send bursts of small deltas with inertia.
    // Consume only gestures over the deck and keep browser zoom available.
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      const { deltaMode, deltaX, deltaY, timeStamp } = event;
      const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
      if (!delta) return;
      event.preventDefault();
      if (drag.current) return;
      const fresh = timeStamp - lastInput > 150;
      lastInput = timeStamp;
      if (!fresh && timeStamp - lastStep < 330) return;
      if (fresh || total * delta < 0) total = 0;
      total += delta * (deltaMode === 1 ? 16 : deltaMode === 2 ? 100 : 1);
      if (Math.abs(total) < 32) return;
      scroll(Math.sign(total));
      total = 0;
      lastStep = timeStamp;
    }

    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [length]);

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    moved.current = false;
    if (length < 2) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    // Capture on the original button so a short tap still activates the card.
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const down = drag.current;
    if (!down || down.id !== e.pointerId) return;
    const dx = e.clientX - down.x;
    if (Math.abs(dx) < 7 && !moved.current) return;
    moved.current = true;
    e.currentTarget.dataset.dragging = "true";
    e.currentTarget.style.setProperty("--pull", `${96 * Math.tanh(dx / 145)}px`);
  }

  function finish(e: PointerEvent<HTMLDivElement>) {
    const down = drag.current;
    if (!down || down.id !== e.pointerId) return;
    drag.current = null;
    delete e.currentTarget.dataset.dragging;
    e.currentTarget.style.removeProperty("--pull");
    const dx = e.clientX - down.x;
    if (e.type !== "pointerup" || Math.abs(dx) < Math.max(36, 1.3 * Math.abs(e.clientY - down.y))) return;
    moved.current = true;
    onStep(dx < 0 ? 1 : -1);
  }

  return {
    ref: deck,
    onPointerDown: start,
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onClickCapture(e: MouseEvent) {
      if (moved.current && e.detail) e.stopPropagation();
    },
  };
}
