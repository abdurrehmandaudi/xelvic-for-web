import { useContext } from "react";
import { MiniVideoContext } from "@/context/miniVideo";
import type { MiniVideoValue } from "@/context/miniVideo";

export function useMiniVideo(): MiniVideoValue {
  const value = useContext(MiniVideoContext);
  if (!value) throw new Error("useMiniVideo needs the mini video provider");
  return value;
}