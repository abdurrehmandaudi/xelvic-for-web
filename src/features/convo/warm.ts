import { useRef } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useSocketEvent } from "@/hooks/useSocket";
import { chatService } from "@/services/chat.service";
import { newestPageIn, type MessageData } from "./pages";

const COOLDOWN_MS = 4000;

export function useWarmConvos() {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const asked = useRef(new Map<string, number>());
  const open = useRef<string | null>(null);
  const match = /^\/app\/convo\/([^/]+)/.exec(pathname);
  open.current = match ? decodeURIComponent(match[1]) : null;

  useSocketEvent(["thread.update"], (frame) => {
    const data = (frame.data ?? {}) as Record<string, unknown>;
    const thread = String(data.thread_id ?? "");
    if (!thread || thread === open.current) return;
    const state = queryClient.getQueryState(["messages", thread]);
    if (!state || state.fetchStatus === "fetching") return;
    const now = Date.now();
    if (now - (asked.current.get(thread) ?? 0) < COOLDOWN_MS) return;
    asked.current.set(thread, now);
    void chatService
      .messages(thread)
      .then((page) =>
        queryClient.setQueryData<MessageData>(["messages", thread], (data) =>
          newestPageIn(data, page),
        ),
      )
      .catch(() => undefined);
  });
}
