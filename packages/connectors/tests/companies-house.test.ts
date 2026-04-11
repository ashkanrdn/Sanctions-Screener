import { describe, expect, it } from "vitest";

import {
  getCompanyByNumber,
  getCompanyOfficers,
  getCompanyPSC
} from "../src/registries/companies-house";

const HSBC_NUMBER = "00445790";

describe("Companies House connector (fixture-backed)", () => {
  it("resolves company by number from fixture", async () => {
    const result = await getCompanyByNumber(HSBC_NUMBER);
    expect(result).not.toBeNull();
    expect(result?.companyNumber).toBe(HSBC_NUMBER);
    expect(result?.companyName).toMatch(/HSBC/i);
    expect(result?.jurisdiction).toBe("GB");
    expect(result?.registeredAddress).toBeDefined();
    expect(result?.status).toBe("active");
  });

  it("resolves officers list from fixture", async () => {
    const officers = await getCompanyOfficers(HSBC_NUMBER);
    expect(Array.isArray(officers)).toBe(true);
    expect(officers.length).toBeGreaterThan(0);
    const first = officers[0];
    expect(first).toHaveProperty("name");
    expect(first).toHaveProperty("role");
    expect(first).toHaveProperty("appointedOn");
    expect(first?.name).toBeTruthy();
  });

  it("resolves PSC list from fixture", async () => {
    const pscList = await getCompanyPSC(HSBC_NUMBER);
    expect(Array.isArray(pscList)).toBe(true);
    // HSBC is a public company — PSC list is empty in fixture
    expect(pscList).toHaveLength(0);
  });

  it("returns null for unknown company number", async () => {
    const result = await getCompanyByNumber("00000000");
    expect(result).toBeNull();
  });

  it("returns empty arrays for unknown company officers/PSC", async () => {
    const [officers, pscList] = await Promise.all([
      getCompanyOfficers("00000000"),
      getCompanyPSC("00000000")
    ]);
    expect(officers).toHaveLength(0);
    expect(pscList).toHaveLength(0);
  });
});
