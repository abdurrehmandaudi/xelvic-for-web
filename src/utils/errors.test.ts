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
});
