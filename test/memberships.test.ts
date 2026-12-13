import { describe, expect, it } from "vitest";
import { KvMemberships, MEMBERSHIP_TTL } from "../src/memberships";

class FakeKv {
  data = new Map<string, string>();
  puts: { key: string; ttl?: number }[] = [];
  async get(k: string) { return this.data.get(k) ?? null; }
  async put(k: string, v: string, o?: { expirationTtl?: number }) { this.data.set(k, v); this.puts.push({ key: k, ttl: o?.expirationTtl }); }
  async delete(k: string) { this.data.delete(k); }
}

describe("KvMemberships", () => {
  it("remembers the groups a person writes in, most recent first, for 90 days", async () => {
    const kv = new FakeKv();
    const m = new KvMemberships(kv as never);
    await m.remember("U1", "G1", "2026-12-13");
    await m.remember("U1", "G2", "2026-12-13");
    await m.remember("U1", "G1", "2026-12-13");
    expect(await m.groups("U1")).toEqual(["G1", "G2"]);
    expect(await m.groups("U2")).toEqual([]);
    expect(kv.puts.every((p) => p.ttl === MEMBERSHIP_TTL)).toBe(true);
    expect(MEMBERSHIP_TTL).toBe(90 * 24 * 60 * 60);
  });

  it("writes only when something changed or a week has passed, so chatting costs no writes", async () => {
    const kv = new FakeKv();
    const m = new KvMemberships(kv as never);
    await m.remember("U1", "G1", "2026-12-13");
    await m.remember("U1", "G1", "2026-12-14");
    expect(kv.puts).toHaveLength(1);
    await m.remember("U1", "G1", "2026-12-21");
    expect(kv.puts).toHaveLength(2);
  });

  it("keeps at most 30 groups", async () => {
    const m = new KvMemberships(new FakeKv() as never);
    for (let i = 0; i < 35; i++) await m.remember("U1", `G${i}`, "2026-12-13");
    const groups = await m.groups("U1");
    expect(groups).toHaveLength(30);
    expect(groups[0]).toBe("G34");
  });

  it("forgets groups the person is no longer in", async () => {
    const m = new KvMemberships(new FakeKv() as never);
    await m.remember("U1", "G1", "2026-12-13");
    await m.remember("U1", "G2", "2026-12-13");
    await m.forget("U1", ["G1"]);
    expect(await m.groups("U1")).toEqual(["G2"]);
    await m.forget("U1", ["G2"]);
    expect(await m.groups("U1")).toEqual([]);
  });
});
