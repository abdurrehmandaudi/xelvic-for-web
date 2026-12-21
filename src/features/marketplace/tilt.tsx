import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

type Tilt = {
  style: CSSProperties;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
  onBlur: () => void;
};

const REST = "transform 420ms cubic-bezier(0.22, 0.61, 0.36, 1)";
const LIVE = "transform 90ms linear";

export function useTilt(max = 8, lift = 10): Tilt {
  const [pose, setPose] = useState({ rx: 0, ry: 0, up: 0 });
  const settled = useRef(true);
  const frame = useRef(0);
  const reduced = useRef(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduced.current = media.matches;
    const listen = () => {
      reduced.current = media.matches;
    };
    media.addEventListener("change", listen);
    return () => {
      media.removeEventListener("change", listen);
      window.cancelAnimationFrame(frame.current);
    };
  }, []);

  const move = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (reduced.current || event.pointerType === "touch") return;
      const box = event.currentTarget.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      window.cancelAnimationFrame(frame.current);
      frame.current = window.requestAnimationFrame(() => {
        settled.current = false;
        setPose({ rx: -y * max, ry: x * max, up: lift });
      });
    },
    [max, lift],
  );

  const rest = useCallback(() => {
    window.cancelAnimationFrame(frame.current);
    settled.current = true;
    setPose({ rx: 0, ry: 0, up: 0 });
  }, []);

  return {
    style: {
      transform: `perspective(880px) rotateX(${pose.rx.toFixed(2)}deg) rotateY(${pose.ry.toFixed(2)}deg) translateZ(${pose.up}px)`,
      transformStyle: "preserve-3d",
      willChange: "transform",
      transition: settled.current ? REST : LIVE,
    },
    onPointerMove: move,
    onPointerLeave: rest,
    onPointerCancel: rest,
    onBlur: rest,
  };
}

export function depth(z: number): CSSProperties {
  return { transform: `translateZ(${z}px)` };
}