import { useLayoutEffect, useRef } from "react";
import { recallScroll, rememberScroll } from "@/utils/scrollMemory";

export function useScrollMemory(key: string, ready: boolean) {
  const applied = useRef(false);

  useLayoutEffect(() => {
    if (!ready || applied.current) return;
    applied.current = true;
    const at = recallScroll(key);
    if (at <= 0) return;
    let tries = 0;
    const settle = () => {
      window.scrollTo(0, at);
      tries += 1;
      if (tries < 8 && Math.abs(window.scrollY - at) > 2) {
        window.requestAnimationFrame(settle);
      }
    };
    settle();
  }, [key, ready]);

  useLayoutEffect(() => {
    const onScroll = () => {
      rememberScroll(key, window.scrollY);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [key]);
}
