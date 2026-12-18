import { describe, expect, it } from "vitest";
import { quotaStatus, REPLY_ALLOWANCE } from "../src/quota";

describe("quotaStatus", () => {
  it("uses LINE's 25,000 free replies a month", () => {
    expect(REPLY_ALLOWANCE).toBe(25000);
  });

  it("gives the share used and projects the month from the days so far", () => {
    expect(quotaStatus(10000, 25000, "2027-02-14")).toEqual({ used: 10000, allowance: 25000, pct: 40, projected: 20000, level: "ok" });
  });

  it("warns from 80% and says over past the allowance", () => {
    expect(quotaStatus(20000, 25000, "2027-03-31").level).toBe("warn");
    expect(quotaStatus(25001, 25000, "2027-03-31").level).toBe("over");
  });

  it("counts the month's length right, including 31-day months", () => {
    expect(quotaStatus(100, 25000, "2027-01-01").projected).toBe(3100);
  });
});
