import { describe, expect, it } from "vitest";
import type { Alert } from "@/types/api";
import {
  alertLine,
  alertOpenLabel,
  alertPath,
  alertQuote,
  alertSummary,
  alertTone,
  alertWho,
} from "./model";

function alert(overrides: Partial<Alert> = {}): Alert {
  return {
    id: "a1",
    kind: "repost",
    about: "drop",
    body: "",
    at: "2026-12-14T00:00:00Z",
    read: false,
    actor: { id: "u1", username: "reposter", name: "Reposter", avatar: null },
    target: { kind: "drop", id: "d-1" },
    ...overrides,
  };
}

describe("repost and quote notifications", () => {
  it("says reposted or quoted for both Drops and Vibes", () => {
    expect(alertLine(alert({ kind: "repost", about: "drop" }))).toBe(
      "reposted your drop",
    );
    expect(alertLine(alert({ kind: "repost", about: "vibe" }))).toBe(
      "reposted your vibe",
    );
    expect(alertLine(alert({ kind: "quote", about: "drop" }))).toBe(
      "quoted your drop",
    );
    expect(alertLine(alert({ kind: "quote", about: "vibe" }))).toBe(
      "quoted your vibe",
    );
  });

  it("shows the quote's words as the quote line and leaves a plain repost quiet", () => {
    const quoted = alert({ kind: "quote", body: "look at this" });
    expect(alertQuote(quoted)).toBe("look at this");
    expect(alertSummary(quoted)).toBe("Reposter quoted your drop: look at this");
    expect(alertQuote(alert({ kind: "repost", body: "" }))).toBeNull();
    expect(alertSummary(alert({ kind: "repost" }))).toBe(
      "Reposter reposted your drop",
    );
  });

  it("routes a tap to the original Drop or Vibe", () => {
    expect(alertPath(alert({ kind: "repost", target: { kind: "drop", id: "d-1" } }))).toBe(
      "/drops/d-1",
    );
    expect(alertPath(alert({ kind: "quote", target: { kind: "vibe", id: "v-1" } }))).toBe(
      "/drops?vibe=v-1",
    );
  });

  it("marks the rows with the share tone and a post-opening label", () => {
    expect(alertTone(alert({ kind: "repost" }))).toBe(4);
    expect(alertTone(alert({ kind: "quote" }))).toBe(4);
    expect(alertOpenLabel(alert({ kind: "repost", about: "drop" }))).toBe("Open the drop");
    expect(alertOpenLabel(alert({ kind: "quote", about: "vibe" }))).toBe("Open the vibe");
    expect(alertWho(alert())).toBe("Reposter");
  });
});
