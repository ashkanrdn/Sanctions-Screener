// TODO: Implement OpenCorporates API integration
// API docs: https://api.opencorporates.com/documentation/API-Reference
// Free tier: https://opencorporates.com/info/api
// Env var: OPENCORPORATES_API_KEY

export type OcCompany = {
  name: string;
  companyNumber: string;
  jurisdictionCode: string;
  companyType?: string;
  incorporationDate?: string;
  dissolutionDate?: string;
  registeredAddress?: string;
  registryUrl?: string;
  opencorporatesUrl: string;
};

export type OcCompanyDetail = OcCompany & {
  officers: OcOfficer[];
  ultimateBeneficialOwners: OcUbo[];
  filings: OcFiling[];
};

export type OcOfficer = {
  name: string;
  role: string;
  startDate?: string;
  endDate?: string;
  nationality?: string;
  dateOfBirth?: string;
};

export type OcUbo = {
  name: string;
  ownershipPercentage?: number;
  controlMechanism?: string;
  nationality?: string;
};

export type OcFiling = {
  title: string;
  date?: string;
  url?: string;
  description?: string;
};

export async function searchCompany(
  name: string,
  jurisdiction?: string
): Promise<OcCompany[]> {
  void name;
  void jurisdiction;
  throw new Error("OpenCorporates connector not yet implemented");
}

export async function getCompany(
  jurisdictionCode: string,
  companyNumber: string
): Promise<OcCompanyDetail> {
  void jurisdictionCode;
  void companyNumber;
  throw new Error("OpenCorporates connector not yet implemented");
}

export async function getOfficers(
  jurisdictionCode: string,
  companyNumber: string
): Promise<OcOfficer[]> {
  void jurisdictionCode;
  void companyNumber;
  throw new Error("OpenCorporates connector not yet implemented");
}
