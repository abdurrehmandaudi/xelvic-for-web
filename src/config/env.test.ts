import { describe, expect, it } from "vitest";
import { API_BASE, API_ORIGIN, WS_ORIGIN } from "./env";

describe("development network defaults", () => {
  it("keeps API uploads on the same origin for the Vite proxy", () => {
    if (!import.meta.env.DEV) return;
    expect(API_BASE.endsWith("/api/v1")).toBe(true);
    expect(API_ORIGIN).toBe(import.meta.env.VITE_API_URL || "");
    expect(WS_ORIGIN).toBe(import.meta.env.VITE_WS_URL || "ws://127.0.0.1:5173");
    expect(API_ORIGIN).not.toMatch(/^https?:\/\/127\.0\.0\.1:8000$/);
  });
});
