import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type CompanyResult = {
  companyNumber: string;
  companyName: string;
  jurisdiction: string;
  companyType?: string;
  registrationDate?: string;
  dissolvedDate?: string;
  status?: string;
  registeredAddress?: {
    addressLine1?: string;
    locality?: string;
    postalCode?: string;
    country?: string;
  };
};

export type OfficerRecord = {
  name: string;
  role: string;
  appointedOn?: string;
  resignedOn?: string;
  nationality?: string;
  dateOfBirth?: { month?: number; year?: number };
  address?: {
    addressLine1?: string;
    locality?: string;
    postalCode?: string;
    country?: string;
  };
};

export type PSCRecord = {
  name?: string;
  kind: string;
  ceasedOn?: string;
  notifiedOn?: string;
  naturesOfControl?: string[];
  address?: {
    addressLine1?: string;
    locality?: string;
    postalCode?: string;
    country?: string;
  };
};

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = resolve(MODULE_DIR, "../../../../fixtures/companies-house");

const CH_API_BASE = "https://api.company-information.service.gov.uk";

function readFixture<T>(filename: string): T | null {
  const path = join(FIXTURE_DIR, filename);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

async function fetchFromApi<T>(path: string): Promise<T | null> {
  const apiKey = process.env["COMPANIES_HOUSE_API_KEY"];
  if (!apiKey) return null;

  const response = await fetch(`${CH_API_BASE}${path}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`
    }
  });

  if (!response.ok) return null;
  return response.json() as Promise<T>;
}

export async function getCompanyByNumber(
  companyNumber: string
): Promise<CompanyResult | null> {
  const fixtureData = readFixture<Record<string, unknown>>(`${companyNumber}.json`);

  if (fixtureData) {
    return mapCompanyResult(fixtureData);
  }

  const liveData = await fetchFromApi<Record<string, unknown>>(
    `/company/${companyNumber}`
  );
  return liveData ? mapCompanyResult(liveData) : null;
}

export async function getCompanyOfficers(
  companyNumber: string
): Promise<OfficerRecord[]> {
  const fixtureData = readFixture<{ items?: unknown[] }>(
    `${companyNumber}-officers.json`
  );

  if (fixtureData) {
    return (fixtureData.items ?? []).map(mapOfficerRecord);
  }

  const liveData = await fetchFromApi<{ items?: unknown[] }>(
    `/company/${companyNumber}/officers`
  );
  return (liveData?.items ?? []).map(mapOfficerRecord);
}

export async function getCompanyPSC(
  companyNumber: string
): Promise<PSCRecord[]> {
  const fixtureData = readFixture<{ items?: unknown[] }>(
    `${companyNumber}-psc.json`
  );

  if (fixtureData) {
    return (fixtureData.items ?? []).map(mapPSCRecord);
  }

  const liveData = await fetchFromApi<{ items?: unknown[] }>(
    `/company/${companyNumber}/persons-with-significant-control`
  );
  return (liveData?.items ?? []).map(mapPSCRecord);
}

function mapCompanyResult(raw: Record<string, unknown>): CompanyResult {
  const address = raw["registered_office_address"] as
    | Record<string, string>
    | undefined;
  return {
    companyNumber: String(raw["company_number"] ?? ""),
    companyName: String(raw["company_name"] ?? ""),
    jurisdiction: deriveJurisdiction(raw),
    companyType: raw["type"] ? String(raw["type"]) : undefined,
    registrationDate: raw["date_of_creation"]
      ? String(raw["date_of_creation"])
      : undefined,
    dissolvedDate: raw["date_of_cessation"]
      ? String(raw["date_of_cessation"])
      : undefined,
    status: raw["company_status"] ? String(raw["company_status"]) : undefined,
    registeredAddress: address
      ? {
          addressLine1: address["address_line_1"],
          locality: address["locality"],
          postalCode: address["postal_code"],
          country: address["country"]
        }
      : undefined
  };
}

function mapOfficerRecord(raw: unknown): OfficerRecord {
  const r = raw as Record<string, unknown>;
  const dob = r["date_of_birth"] as Record<string, number> | undefined;
  const addr = r["address"] as Record<string, string> | undefined;
  return {
    name: String(r["name"] ?? ""),
    role: String(r["officer_role"] ?? ""),
    appointedOn: r["appointed_on"] ? String(r["appointed_on"]) : undefined,
    resignedOn: r["resigned_on"] ? String(r["resigned_on"]) : undefined,
    nationality: r["nationality"] ? String(r["nationality"]) : undefined,
    dateOfBirth: dob
      ? { month: dob["month"], year: dob["year"] }
      : undefined,
    address: addr
      ? {
          addressLine1: addr["address_line_1"],
          locality: addr["locality"],
          postalCode: addr["postal_code"],
          country: addr["country"]
        }
      : undefined
  };
}

function mapPSCRecord(raw: unknown): PSCRecord {
  const r = raw as Record<string, unknown>;
  const addr = r["address"] as Record<string, string> | undefined;
  return {
    name: r["name"] ? String(r["name"]) : undefined,
    kind: String(
      r["kind"] ?? "individual-person-with-significant-control"
    ),
    ceasedOn: r["ceased_on"] ? String(r["ceased_on"]) : undefined,
    notifiedOn: r["notified_on"] ? String(r["notified_on"]) : undefined,
    naturesOfControl: Array.isArray(r["natures_of_control"])
      ? (r["natures_of_control"] as string[])
      : [],
    address: addr
      ? {
          addressLine1: addr["address_line_1"],
          locality: addr["locality"],
          postalCode: addr["postal_code"],
          country: addr["country"]
        }
      : undefined
  };
}

function deriveJurisdiction(raw: Record<string, unknown>): string {
  const jurisdiction = raw["jurisdiction"] as string | undefined;
  if (
    jurisdiction === "england-wales" ||
    jurisdiction === "scotland" ||
    jurisdiction === "northern-ireland"
  ) {
    return "GB";
  }
  return jurisdiction ?? "GB";
}
