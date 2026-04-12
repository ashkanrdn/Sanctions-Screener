import registryDataJson from "./registry-data.json";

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
   * Historical/default activation hint for the current demo profile.
   * Live screening scope is policy-driven; inactive sources can still be
   * downloaded and activated later without changing the registry shape.
   */
  active: boolean;
  /** Snapshot resources downloaded from the OpenSanctions index. */
  resources: string[];
  /** Also download any `source.*` resource present in the upstream index. */
  includeSource: boolean;
};

type RegistryData = {
  screeningProfileLabel: string;
  sources: SourceProfile[];
};

const registryData = registryDataJson as RegistryData;

/**
 * Sanctions source registry.
 *
 * Single source of truth for which screening lists exist, which are active
 * (participate in core_sanctions_screening), and how they map to OpenSanctions
 * dataset keys and SourceDefinition IDs in the database.
 *
 * The same JSON backing this registry is consumed by the Python downloader so
 * activation and resource selection cannot drift between runtimes.
 */
export const SANCTIONS_SOURCES: readonly SourceProfile[] = registryData.sources;

/**
 * Default active sources for the current demo policy.
 * Runtime workflow execution should prefer policy-configured source IDs.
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
export const SCREENING_PROFILE_LABEL = registryData.screeningProfileLabel;
