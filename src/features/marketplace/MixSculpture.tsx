import { useEffect, useRef } from "react";
import { Rotate3D } from "lucide-react";
import { models } from "./mixArt";
import { tr } from "@/i18n/live";

type Scene = keyof typeof models;

export function MixSculpture({ scene, colors }: { scene: Scene; colors: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const spin = useRef<HTMLButtonElement>(null);
  const angle = useRef(0);
  const rendered = useRef(false);
  const palette = colors.join(",");

  useEffect(() => {
    const node = canvas.current!;
    const button = spin.current!;
    const context = node.getContext("2d");
    if (!context) return;
    const g = context;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const previous = document.createElement("canvas");
    previous.width = node.width;
    previous.height = node.height;
    previous.getContext("2d")?.drawImage(node, 0, 0);
    const draw = models[scene](g, palette.split(","));
    const started = performance.now();
    let last = started;
    let frame = 0;
    let velocity = 0;
    let turn = 0;
    let speed = 0;
    if (!rendered.current && !reduced.matches) {
      turn = .35;
      angle.current = -turn;
    }
    let drag: { id: number; x: number; time: number } | null = null;

    // Keep motion out of React's render loop. Integrate by elapsed time so
    // a drag or an eased turn takes the same time on 60 and 120 Hz displays.
    function animate(now: number) {
      frame = 0;
      const dt = Math.max(0, Math.min(now - last, 48)) / 1000;
      last = now;
      const fade = reduced.matches || !rendered.current ? 1 : Math.min(1, Math.max(0, (now-started)/320));
      if (!drag && !reduced.matches) {
        // A critically damped turn accelerates smoothly and settles without bouncing.
        const decay = Math.exp(-7 * dt);
        const impulse = 7 * turn - speed;
        const remaining = (turn + impulse * dt) * decay;
        speed = (speed + 7 * impulse * dt) * decay;
        angle.current += turn - remaining + velocity * dt;
        turn = remaining;
        velocity *= Math.exp(-5 * dt);
      }
      g.clearRect(0, 0, node.width, node.height);
      draw(angle.current);
      if (fade < 1) {
        g.globalAlpha = 1 - fade;
        g.drawImage(previous, 0, 0);
      }
      g.globalAlpha = 1;
      if (fade >= 1) rendered.current = true;
      if (fade < 1 || (!reduced.matches && !drag && (Math.abs(turn) > .0005 || Math.abs(velocity) > .004))) {
        frame = requestAnimationFrame(animate);
      }
    }
    function schedule() {
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(animate);
      }
    }
    function start(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0) return;
      node.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, time: e.timeStamp };
      turn = speed = velocity = 0;
    }
    function move(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.id) return;
      const delta = (e.clientX - drag.x) * .014;
      angle.current += delta;
      const dt = Math.max(8, e.timeStamp - drag.time);
      velocity = .5 * velocity + .5 * Math.max(-6, Math.min(6, 1000*delta/dt));
      drag.x = e.clientX;
      drag.time = e.timeStamp;
      schedule();
    }
    function release(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.id) return;
      if (e.timeStamp - drag.time > 80 || e.type === "pointercancel") velocity = 0;
      drag = null;
      schedule();
    }
    function rotate() {
      speed = velocity = 0;
      if (reduced.matches) angle.current += Math.PI/4;
      else turn = scene === "stack" ? Math.PI/2 : Math.PI*2;
      schedule();
    }
    node.addEventListener("pointerdown", start);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointercancel", release);
    node.addEventListener("lostpointercapture", release);
    button.addEventListener("click", rotate);
    animate(started);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("pointerdown", start);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointercancel", release);
      node.removeEventListener("lostpointercapture", release);
      button.removeEventListener("click", rotate);
    };
  }, [scene, palette]);

  return (
    <>
      <canvas width="760" height="680" ref={canvas} aria-hidden />
      <button type="button" className="mix-rotate" aria-label={tr("Rotate 3D preview")} ref={spin}>
        <Rotate3D aria-hidden />
      </button>
    </>
  );
}
