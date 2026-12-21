import { Fragment, type ReactNode } from "react";
import { usePreferences } from "@/hooks/usePreferences";

export function LanguageBoundary({ children }: { children: ReactNode }) {
  const { language } = usePreferences();
  return <Fragment key={language}>{children}</Fragment>;
}
