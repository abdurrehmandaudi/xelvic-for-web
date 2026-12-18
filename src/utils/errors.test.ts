import { describe, expect, it } from "vitest";
import { errorFromResponse } from "./errors";

describe("errorFromResponse", () => {
  it("gives storage outages an actionable upload message", () => {
    const error = errorFromResponse(503, {
      error: { code: "storage_unavailable", message: "" },
    });
    expect(error.code).toBe("storage_unavailable");
    expect(error.message).toBe("Upload storage is temporarily unavailable. Please retry.");
  });

  it("turns database-unavailable responses into a retryable message", () => {
    const error = errorFromResponse(503, {
      error: { code: "unavailable", message: "" },
    }, "2");
    expect(error.code).toBe("unavailable");
    expect(error.retryAfter).toBe(2);
    expect(error.message).toBe("The server is temporarily unavailable. Please retry.");
  });

  it("fails closed on malformed error identity and fields", () => {
    const error = errorFromResponse(400, {
      error: { code: 42, message: { text: "bad" }, fields: { title: 7, detail: ["one", 2], valid: ["a", "b"] } },
    } as never);
    expect(error.code).toBe("request_failed");
    expect(error.message).toBe("That request did not work.");
    expect(error.fields).toEqual({ valid: ["a", "b"] });
  });
});
