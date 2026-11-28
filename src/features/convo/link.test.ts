import { describe, expect, it } from "vitest";
import { externalLinkIn, linkIn, linkRuns } from "./link";

describe("linkIn", () => {
  it("finds an http address inside a sentence", () => {
    expect(linkIn("see https://xelvic.com/drops/12 for the rest")).toBe(
      "https://xelvic.com/drops/12",
    );
  });

  it("folds the scheme's case, the way a browser does", () => {
    expect(linkIn("Https://xelvic.com/v/abc")).toBe("Https://xelvic.com/v/abc");
  });

  it("takes a sentence's full stop off the end", () => {
    expect(linkIn("read this https://xelvic.com/i/abc.")).toBe(
      "https://xelvic.com/i/abc",
    );
    expect(linkIn("read this https://xelvic.com/i/abc!")).toBe(
      "https://xelvic.com/i/abc",
    );
    expect(linkIn('"https://xelvic.com/i/abc"')).toBe("https://xelvic.com/i/abc");
  });

  it("reads the app's own scheme too", () => {
    expect(linkIn("xelvic://v/abc")).toBe("xelvic://v/abc");
  });

  it("answers nothing for a message with no address", () => {
    expect(linkIn("no link here")).toBeNull();
    expect(linkIn("")).toBeNull();
  });

  it("answers nothing for something too short to be an address", () => {
    expect(linkIn("https://a")).toBeNull();
  });

  it("reads the first address only", () => {
    expect(linkIn("https://one.com/x and https://two.com/y")).toBe(
      "https://one.com/x",
    );
  });

  it("does not take brackets or quotes into the address", () => {
    expect(linkIn("(see https://xelvic.com/v/abc)")).toBe(
      "https://xelvic.com/v/abc",
    );
  });
});

describe("linkRuns", () => {
  it("hands back the whole line as one plain run when there is no address", () => {
    expect(linkRuns("nothing to see")).toEqual([
      { text: "nothing to see", url: null },
    ]);
  });

  it("splits the words from the address and keeps the punctuation", () => {
    expect(linkRuns("go to https://xelvic.com/v/abc, now")).toEqual([
      { text: "go to ", url: null },
      { text: "https://xelvic.com/v/abc", url: "https://xelvic.com/v/abc" },
      { text: ", now", url: null },
    ]);
  });

  it("marks every address on the line", () => {
    const runs = linkRuns("https://a.com/one https://a.com/two");
    expect(runs.filter((run) => run.url)).toHaveLength(2);
    expect(runs.map((run) => run.text).join("")).toBe(
      "https://a.com/one https://a.com/two",
    );
  });

  it("keeps a short address as words", () => {
    expect(linkRuns("https://a")).toEqual([{ text: "https://a", url: null }]);
  });
});

describe("externalLinkIn", () => {
  it("accepts an external http(s) address and leaves its query intact", () => {
    expect(externalLinkIn("watch https://www.youtube.com/watch?v=abc&utm_source=chat"))
      .toBe("https://www.youtube.com/watch?v=abc&utm_source=chat");
  });

  it("does not offer an in-app deep link to the external unfurler", () => {
    expect(externalLinkIn("xelvic://d/123")).toBeNull();
  });
});
