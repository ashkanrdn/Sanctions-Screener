export const BYO_CREDENTIAL_STORAGE_KEY = "aml-dd.byo-keys";

export const BYO_CREDENTIAL_FIELDS = [
  {
    id: "tavily",
    label: "Tavily",
    env: "TAVILY_API_KEY",
    header: "x-aml-dd-tavily-api-key",
    placeholder: "tvly-...",
    detail: "OSINT search and extract"
  },
  {
    id: "gemini",
    label: "Gemini",
    env: "GEMINI_API_KEY",
    header: "x-aml-dd-gemini-api-key",
    placeholder: "AIza...",
    detail: "Deep investigation reasoning"
  },
  {
    id: "companiesHouse",
    label: "Companies House",
    env: "COMPANIES_HOUSE_API_KEY",
    header: "x-aml-dd-companies-house-api-key",
    placeholder: "registry key",
    detail: "Registry enrichment"
  },
  {
    id: "opencorporates",
    label: "OpenCorporates",
    env: "OPENCORPORATES_API_KEY",
    header: "x-aml-dd-opencorporates-api-key",
    placeholder: "registry key",
    detail: "Corporate graph lookup"
  }
] as const;

export type ByoCredentialId = (typeof BYO_CREDENTIAL_FIELDS)[number]["id"];
export type ByoCredentialState = Partial<Record<ByoCredentialId, string>>;

export function readByoCredentials(): ByoCredentialState {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const stored = window.localStorage.getItem(BYO_CREDENTIAL_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as ByoCredentialState) : {};
  } catch {
    return {};
  }
}

export function writeByoCredentials(credentials: ByoCredentialState) {
  window.localStorage.setItem(
    BYO_CREDENTIAL_STORAGE_KEY,
    JSON.stringify(credentials)
  );
}

export function buildByoCredentialHeaders(
  credentials: ByoCredentialState = readByoCredentials()
) {
  return BYO_CREDENTIAL_FIELDS.reduce<Record<string, string>>((headers, field) => {
    const value = credentials[field.id]?.trim();
    if (value) {
      headers[field.header] = value;
    }

    return headers;
  }, {});
}

export function buildByoEnvBlock(credentials: ByoCredentialState) {
  return BYO_CREDENTIAL_FIELDS.map(
    (field) => `${field.env}=${credentials[field.id]?.trim() ?? ""}`
  ).join("\n");
}
