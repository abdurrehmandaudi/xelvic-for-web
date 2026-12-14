import type { InfiniteData } from "@tanstack/react-query";
import type { Message, Page } from "@/types/api";

/** The messages of one convo, page by page, newest page first. */
export type MessageData = InfiniteData<Page<Message>, string | null>;

export function isLocalMessage(message: Message) {
  return (
    Boolean(message.pending) ||
    Boolean(message.failed) ||
    String(message.id).startsWith("local-")
  );
}

export function newestPageIn(
  data: MessageData | undefined,
  page: Page<Message>,
): MessageData {
  const unsent = data?.pages[0]?.results.filter(isLocalMessage) ?? [];
  const results = [...unsent, ...page.results];
  if (!data?.pages.length) {
    return { pages: [{ ...page, results }], pageParams: [null] };
  }
  return { ...data, pages: [{ ...page, results }, ...data.pages.slice(1)] };
}
