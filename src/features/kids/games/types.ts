import type { ReactNode } from "react";

export interface KidGameOutcome {
  stars: number;
  headline: string;
  sticker: string;
  detail?: ReactNode;
  nextOpen?: boolean;
  seed?: number;
}

export interface KidGameProps {
  level: number;
  onFinish: (outcome: KidGameOutcome) => void;
  onTimeout: () => void;
}