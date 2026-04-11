/**
 * Sanctions source registry.
 *
 * Single source of truth for which screening lists exist, which are active
 * (participate in core_sanctions_screening), and how they map to OpenSanctions
 * dataset keys and SourceDefinition IDs in the database.
 *
 * Activation is additive: flip `active` to true (or add an entry to
 * SCREENING_PROFILE_IDS) to include a dataset in live screening without
 * any schema or migration changes.
 */

export type SourceProfile = {
  /** Stable ID used as SourceDefinition.id in the database. */
  id: string;
  /** Human-readable name for UI display. */
  name: string;
  /** ISO 3166-1 alpha-2 jurisdiction code, or "MULTI" for multi-jurisdictional. */
  jurisdiction: string;
  /** Official publisher URL for provenance display. */
  officialUrl: string;
  /** How often the upstream list is updated (informational). */
  updateCadence: string;
  /** Corresponding OpenSanctions dataset key (matches fixtures/ directory). */
  datasetKey: string;
  /**
   * When true, this source participates in core_sanctions_screening.
   * When false, fixture snapshots are stored but never queried by the matcher.
   */
  active: boolean;
};

export const SANCTIONS_SOURCES: readonly SourceProfile[] = [
  // ── Active: OFAC-only demo mode ──────────────────────────────────────────
  {
    id: "ofac-sdn",
    name: "OFAC Specially Designated Nationals (SDN)",
    jurisdiction: "US",
    officialUrl: "https://ofac.treasury.gov/sanctions-list-service",
    updateCadence: "daily",
    datasetKey: "us_ofac_sdn",
    active: true,
  },
  {
    id: "ofac-cons",
    name: "OFAC Consolidated Sanctions List (CONS)",
    jurisdiction: "US",
    officialUrl: "https://ofac.treasury.gov/sanctions-list-service",
    updateCadence: "daily",
    datasetKey: "us_ofac_cons",
    active: true,
  },

  // ── Expansion: snapshot only, not queried ────────────────────────────────
  {
    id: "opensanctions-sanctions",
    name: "OpenSanctions Combined Sanctions",
    jurisdiction: "MULTI",
    officialUrl: "https://www.opensanctions.org/datasets/sanctions/",
    updateCadence: "daily",
    datasetKey: "sanctions",
    active: false,
  },
  {
    id: "opensanctions-default",
    name: "OpenSanctions Default Collection",
    jurisdiction: "MULTI",
    officialUrl: "https://www.opensanctions.org/datasets/default/",
    updateCadence: "daily",
    datasetKey: "default",
    active: false,
  },
  {
    id: "us-trade-csl",
    name: "US Consolidated Screening List (CSL)",
    jurisdiction: "US",
    officialUrl: "https://www.trade.gov/consolidated-screening-list",
    updateCadence: "daily",
    datasetKey: "us_trade_csl",
    active: false,
  },
  {
    id: "us-bis-denied",
    name: "US BIS Denied Persons List",
    jurisdiction: "US",
    officialUrl: "https://www.bis.doc.gov/index.php/policy-guidance/lists-of-parties-of-concern/denied-persons-list",
    updateCadence: "weekly",
    datasetKey: "us_bis_denied",
    active: false,
  },
] as const;

/**
 * Sources that participate in core_sanctions_screening.
 * Currently: OFAC SDN + OFAC CONS only (OFAC demo mode).
 */
export const ACTIVE_SCREENING_SOURCES: readonly SourceProfile[] = SANCTIONS_SOURCES.filter(
  (s) => s.active,
);

/**
 * The canonical set of active source IDs, displayed in the screening profile UI.
 * Matches the `id` field used as SourceDefinition.id in the database.
 */
export const ACTIVE_SCREENING_PROFILE: string[] = ACTIVE_SCREENING_SOURCES.map(
  (s) => s.id,
);

/** Lookup a source profile by its stable database ID. */
export function getSourceProfile(id: string): SourceProfile | undefined {
  return SANCTIONS_SOURCES.find((s) => s.id === id);
}

/** Lookup a source profile by its OpenSanctions dataset key. */
export function getSourceProfileByDataset(
  datasetKey: string,
): SourceProfile | undefined {
  return SANCTIONS_SOURCES.find((s) => s.datasetKey === datasetKey);
}

/**
 * Human-readable label for the current screening profile.
 * Used in the UI to make clear which sources back the screening run.
 */
export const SCREENING_PROFILE_LABEL = "OFAC SDN + CONS (demo)";
