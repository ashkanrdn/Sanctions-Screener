export type RiskSignalResult = {
  shouldRunDeepInvestigation: boolean;
  triggeredSignals: string[];
  reason: "confirmed_hit" | "clean" | "grey_zone";
};

export const HIGH_RISK_JURISDICTIONS = new Set([
  "IR", "Iran",
  "RU", "Russia",
  "KP", "North Korea", "DPRK",
  "SY", "Syria",
  "CU", "Cuba",
  "VE", "Venezuela",
  "MM", "Myanmar", "Burma",
  "BY", "Belarus",
  "SD", "Sudan",
  "YE", "Yemen",
  "LY", "Libya",
  "ZW", "Zimbabwe",
  "SO", "Somalia",
  "CD", "Congo",
  "CF", "Central African Republic",
  "HT", "Haiti",
  "NI", "Nicaragua",
  "ML", "Mali",
]);

export function isHighRiskJurisdiction(jurisdiction: string | null | undefined): boolean {
  if (!jurisdiction) return false;
  return HIGH_RISK_JURISDICTIONS.has(jurisdiction.trim());
}
