import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { chatIdOf, verifySignature } from "../src/line";

describe("verifySignature", () => {
  const secret = "test-secret";
  const body = JSON.stringify({ events: [] });
  const good = createHmac("sha256", secret).update(body).digest("base64");

  it("accepts a correct signature", async () => {
    expect(await verifySignature(secret, body, good)).toBe(true);
  });
  it("rejects a wrong or missing signature", async () => {
    expect(await verifySignature(secret, body + " ", good)).toBe(false);
    expect(await verifySignature(secret, body, null)).toBe(false);
    expect(await verifySignature("", body, good)).toBe(false);
  });
});

describe("chatIdOf", () => {
  it("prefers group, then room, then user", () => {
    expect(chatIdOf({ type: "group", groupId: "G", userId: "U" })).toBe("G");
    expect(chatIdOf({ type: "room", roomId: "R", userId: "U" })).toBe("R");
    expect(chatIdOf({ type: "user", userId: "U" })).toBe("U");
    expect(chatIdOf(undefined)).toBeNull();
  });
});
