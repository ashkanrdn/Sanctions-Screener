export type LinkedPartyRiskInput = {
  subjectId: string;
  naturesOfControl?: string[];
  sanctionsHit: boolean;
};

export type OwnershipRiskResult = {
  blocksLow: boolean;
  rationale: string;
};

/**
 * CH PSC natures_of_control values that indicate >= 50% ownership or equivalent control.
 * See: https://www.gov.uk/government/publications/persons-with-significant-control-register
 */
const SIGNIFICANT_CONTROL_KINDS = [
  "ownership-of-shares-50-to-75-percent",
  "ownership-of-shares-75-to-100-percent",
  "voting-rights-50-to-75-percent",
  "voting-rights-75-to-100-percent",
  "right-to-appoint-and-remove-majority-board-directors",
  "right-to-appoint-and-remove-directors",
  "significant-influence-or-control"
];

/**
 * Deterministic 50% ownership evaluator.
 * Returns true if any linked party holds >= 50% ownership/control AND has a confirmed sanctions hit.
 */
export function evaluateOwnershipRisk(
  linkedParties: LinkedPartyRiskInput[]
): OwnershipRiskResult {
  const blockerParty = linkedParties.find((party) => {
    if (!party.sanctionsHit) return false;
    return (party.naturesOfControl ?? []).some((control) =>
      SIGNIFICANT_CONTROL_KINDS.includes(control)
    );
  });

  if (blockerParty) {
    return {
      blocksLow: true,
      rationale: `Linked party (subjectId: ${blockerParty.subjectId}) holds significant ownership/control and has a confirmed sanctions match.`
    };
  }

  return {
    blocksLow: false,
    rationale:
      "No significant-ownership linked-party sanctions hits found."
  };
}
