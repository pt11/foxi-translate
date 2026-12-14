import { describe, expect, it } from "vitest";
import { commandsUrl, readGroup, settingsUrl, signGroup } from "../src/groupLink";

const SECRET = "channel-secret";
const GROUP = "C4af4980629d7f4f1d0b8f3fbbd8ba3e9";

/** Swaps one character for another, keeping the length. */
function flip(s: string, i: number): string {
  return s.slice(0, i) + (s[i] === "A" ? "B" : "A") + s.slice(i + 1);
}

describe("group codes", () => {
  it("round-trips a group id", async () => {
    const code = await signGroup(GROUP, SECRET);
    expect(code).toMatch(/^[\w-]+\.[\w-]+$/);
    expect(await readGroup(code, SECRET)).toBe(GROUP);
  });

  it("rejects an edited id or signature, and another secret", async () => {
    const code = await signGroup(GROUP, SECRET);
    const dot = code.indexOf(".");
    expect(await readGroup(flip(code, 2), SECRET)).toBeNull();
    expect(await readGroup(flip(code, dot + 3), SECRET)).toBeNull();
    expect(await readGroup(code, "other-secret")).toBeNull();
    const other = await signGroup("Cffff", SECRET);
    expect(await readGroup(code.slice(0, dot) + other.slice(other.indexOf(".")), SECRET)).toBeNull();
  });

  it("rejects garbage", async () => {
    for (const bad of ["", "abc", "a.b.c", ".", "%%%.***", "a.b"]) {
      expect(await readGroup(bad, SECRET)).toBeNull();
    }
  });

  it("builds the LIFF link", () => {
    expect(settingsUrl("2013155189-aO2bwlT8", "abc.def")).toBe("https://liff.line.me/2013155189-aO2bwlT8?g=abc.def");
  });

  it("opens the Commands page in the card's language", () => {
    expect(commandsUrl("2013155189-aO2bwlT8", "th")).toBe("https://liff.line.me/2013155189-aO2bwlT8?view=commands&lang=th");
  });
});
