"use client";

import { useMemo, useState } from "react";

import type { Lead } from "@aml-dd/contracts";

import { Button } from "@/components/ui/button";

import { Panel } from "./panel";

type LeadActionTarget = "finding" | "subject" | "source_coverage";

export function LeadList(props: {
  caseId: string;
  leads: Lead[];
  screeningProfile: {
    activeSources: Array<{ id: string; name: string }>;
    dormantSources: Array<{ id: string; name: string }>;
  };
  onChanged: () => void;
}) {
  const sourceOptions = useMemo(
    () =>
      [...props.screeningProfile.activeSources, ...props.screeningProfile.dormantSources].filter(
        (source, index, items) =>
          items.findIndex((item) => item.id === source.id) === index
      ),
    [props.screeningProfile]
  );

  return (
    <Panel
      title="Lead queue"
      subtitle="Agent-generated research leads awaiting analyst verification or conversion."
    >
      <div className="space-y-3">
        {props.leads.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No OSINT or registry leads have been generated for this case yet.
          </p>
        ) : (
          props.leads.map((lead) => (
            <LeadCard
              key={lead.id}
              caseId={props.caseId}
              lead={lead}
              sourceOptions={sourceOptions}
              onChanged={props.onChanged}
            />
          ))
        )}
      </div>
    </Panel>
  );
}

function LeadCard(props: {
  caseId: string;
  lead: Lead;
  sourceOptions: Array<{ id: string; name: string }>;
  onChanged: () => void;
}) {
  const [note, setNote] = useState("");
  const [verificationOutcome, setVerificationOutcome] = useState<
    Lead["verificationOutcome"] | ""
  >(
    props.lead.status === "dismissed" ? "not_relevant" : "confirmed_source"
  );
  const [targetType, setTargetType] = useState<LeadActionTarget>("finding");
  const [findingCategory, setFindingCategory] = useState("adverse_media");
  const [findingEvidenceTier, setFindingEvidenceTier] = useState("tier_2");
  const [subjectRole, setSubjectRole] = useState("counterparty");
  const [subjectEntityType, setSubjectEntityType] = useState("organization");
  const [subjectDisplayName, setSubjectDisplayName] = useState(props.lead.title);
  const [subjectLegalName, setSubjectLegalName] = useState(props.lead.title);
  const [subjectJurisdiction, setSubjectJurisdiction] = useState(
    props.lead.jurisdictionHint ?? ""
  );
  const [subjectRegistrationNumber, setSubjectRegistrationNumber] = useState("");
  const [subjectWebsite, setSubjectWebsite] = useState("");
  const [coverageSourceDefinitionId, setCoverageSourceDefinitionId] = useState(
    props.sourceOptions[0]?.id ?? ""
  );
  const [coverageState, setCoverageState] = useState("found_result");
  const [requiredByPolicy, setRequiredByPolicy] = useState(true);
  const [blocksFinalLowRisk, setBlocksFinalLowRisk] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(body: Record<string, unknown>, actionKey: string) {
    setSubmitting(actionKey);
    setError(null);

    const response = await fetch(
      `/api/cases/${props.caseId}/leads/${props.lead.id}/action`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      }
    );

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({ error: "Lead action failed" }))) as {
        error?: string;
      };
      setError(payload.error ?? "Lead action failed");
      setSubmitting(null);
      return;
    }

    setSubmitting(null);
    setNote("");
    props.onChanged();
  }

  const isConverted = props.lead.status === "converted";
  const isDismissed = props.lead.status === "dismissed";

  return (
    <article className="rounded-lg border border-border/70 bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">{props.lead.title}</h3>
          <p className="text-xs text-muted-foreground">{props.lead.sourceDomain}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge>{props.lead.leadType.replaceAll("_", " ")}</Badge>
          <Badge>{props.lead.status.replaceAll("_", " ")}</Badge>
          <Badge>{props.lead.discoveredBy.replaceAll("_", " ")}</Badge>
        </div>
      </div>

      {props.lead.summary ? (
        <p className="mt-2 text-sm text-muted-foreground">{props.lead.summary}</p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
        {props.lead.verificationOutcome ? (
          <Badge>{props.lead.verificationOutcome.replaceAll("_", " ")}</Badge>
        ) : null}
        {props.lead.convertedToType && props.lead.convertedToId ? (
          <Badge>
            converted to {props.lead.convertedToType} {props.lead.convertedToId}
          </Badge>
        ) : null}
      </div>

      <a
        href={props.lead.url}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-block text-xs text-primary underline-offset-2 hover:underline"
      >
        Open source
      </a>

      {!isConverted ? (
        <>
          <label className="mt-3 block space-y-2">
            <span className="text-xs text-muted-foreground">Analyst note</span>
            <textarea
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
              className="min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              placeholder="Explain why this lead should be verified, dismissed, or converted."
            />
          </label>

          {!isDismissed ? (
            <label className="mt-3 block space-y-2">
              <span className="text-xs text-muted-foreground">Verification outcome</span>
              <select
                value={verificationOutcome}
                onChange={(event) => {
                  setVerificationOutcome(event.target.value as Lead["verificationOutcome"] | "");
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="confirmed_source">confirmed source</option>
                <option value="useful_but_unverified">useful but unverified</option>
                <option value="not_relevant">not relevant</option>
                <option value="duplicate">duplicate</option>
                <option value="blocked">blocked</option>
                <option value="error">error</option>
              </select>
            </label>
          ) : null}

          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              disabled={submitting !== null}
              onClick={() => {
                void submit(
                  {
                    action: "verify",
                    verificationOutcome:
                      verificationOutcome === "useful_but_unverified"
                        ? verificationOutcome
                        : "confirmed_source",
                    note
                  },
                  "verify"
                );
              }}
            >
              {submitting === "verify" ? "Verifying..." : "Verify"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={submitting !== null}
              onClick={() => {
                void submit(
                  {
                    action: "dismiss",
                    verificationOutcome:
                      verificationOutcome === "duplicate" ||
                      verificationOutcome === "blocked" ||
                      verificationOutcome === "error"
                        ? verificationOutcome
                        : "not_relevant",
                    note
                  },
                  "dismiss"
                );
              }}
            >
              {submitting === "dismiss" ? "Dismissing..." : "Dismiss"}
            </Button>
          </div>

          <div className="mt-4 rounded-lg border border-border/70 bg-card p-3">
            <p className="text-xs uppercase text-muted-foreground">Convert lead</p>

            <label className="mt-3 block space-y-2">
              <span className="text-xs text-muted-foreground">Target</span>
              <select
                value={targetType}
                onChange={(event) => {
                  setTargetType(event.target.value as LeadActionTarget);
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="finding">Finding</option>
                <option value="subject">Case subject</option>
                <option value="source_coverage">Source coverage</option>
              </select>
            </label>

            {targetType === "finding" ? (
              <div className="mt-3 space-y-3">
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Category</span>
                  <select
                    value={findingCategory}
                    onChange={(event) => {
                      setFindingCategory(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {[
                      "sanctions",
                      "watchlist",
                      "ownership",
                      "associated_party",
                      "adverse_media",
                      "corporate_event",
                      "legal",
                      "source_gap",
                      "identity_ambiguity",
                      "analyst_note"
                    ].map((value) => (
                      <option key={value} value={value}>
                        {value.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Evidence tier</span>
                  <select
                    value={findingEvidenceTier}
                    onChange={(event) => {
                      setFindingEvidenceTier(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {["tier_1", "tier_2", "tier_3", "tier_4", "not_applicable"].map(
                      (value) => (
                        <option key={value} value={value}>
                          {value.replaceAll("_", " ")}
                        </option>
                      )
                    )}
                  </select>
                </label>
              </div>
            ) : null}

            {targetType === "subject" ? (
              <div className="mt-3 space-y-3">
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Role</span>
                  <select
                    value={subjectRole}
                    onChange={(event) => {
                      setSubjectRole(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {[
                      "linked_person",
                      "linked_entity",
                      "officer",
                      "director",
                      "shareholder",
                      "ubo",
                      "counterparty"
                    ].map((value) => (
                      <option key={value} value={value}>
                        {value.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Entity type</span>
                  <select
                    value={subjectEntityType}
                    onChange={(event) => {
                      setSubjectEntityType(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {["person", "organization", "unknown"].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Display name</span>
                  <input
                    value={subjectDisplayName}
                    onChange={(event) => {
                      setSubjectDisplayName(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Legal name</span>
                  <input
                    value={subjectLegalName}
                    onChange={(event) => {
                      setSubjectLegalName(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Jurisdiction</span>
                  <input
                    value={subjectJurisdiction}
                    onChange={(event) => {
                      setSubjectJurisdiction(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Registration number</span>
                  <input
                    value={subjectRegistrationNumber}
                    onChange={(event) => {
                      setSubjectRegistrationNumber(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Website</span>
                  <input
                    value={subjectWebsite}
                    onChange={(event) => {
                      setSubjectWebsite(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
              </div>
            ) : null}

            {targetType === "source_coverage" ? (
              <div className="mt-3 space-y-3">
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Source</span>
                  <select
                    value={coverageSourceDefinitionId}
                    onChange={(event) => {
                      setCoverageSourceDefinitionId(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {props.sourceOptions.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-xs text-muted-foreground">Coverage state</span>
                  <select
                    value={coverageState}
                    onChange={(event) => {
                      setCoverageState(event.target.value);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {[
                      "not_applicable",
                      "not_searched",
                      "searched_no_result",
                      "found_result",
                      "blocked",
                      "unavailable",
                      "unsupported",
                      "stale",
                      "error"
                    ].map((value) => (
                      <option key={value} value={value}>
                        {value.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={requiredByPolicy}
                    onChange={(event) => {
                      setRequiredByPolicy(event.target.checked);
                    }}
                  />
                  Required by policy
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={blocksFinalLowRisk}
                    onChange={(event) => {
                      setBlocksFinalLowRisk(event.target.checked);
                    }}
                  />
                  Blocks final low risk
                </label>
              </div>
            ) : null}

            {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

            <div className="mt-3">
              <Button
                type="button"
                disabled={submitting !== null}
                onClick={() => {
                  const base = {
                    action: "convert",
                    targetType,
                    verificationOutcome:
                      verificationOutcome === "confirmed_source" ||
                      verificationOutcome === "useful_but_unverified"
                        ? verificationOutcome
                        : "confirmed_source",
                    note
                  } as const;

                  if (targetType === "finding") {
                    void submit(
                      {
                        ...base,
                        category: findingCategory,
                        evidenceTier: findingEvidenceTier
                      },
                      "convert"
                    );
                    return;
                  }

                  if (targetType === "subject") {
                    void submit(
                      {
                        ...base,
                        role: subjectRole,
                        entityType: subjectEntityType,
                        displayName: subjectDisplayName,
                        legalName: subjectLegalName,
                        jurisdiction: subjectJurisdiction,
                        registrationNumber: subjectRegistrationNumber,
                        website: subjectWebsite
                      },
                      "convert"
                    );
                    return;
                  }

                  void submit(
                    {
                      ...base,
                      sourceDefinitionId: coverageSourceDefinitionId,
                      coverageState,
                      requiredByPolicy,
                      blocksFinalLowRisk
                    },
                    "convert"
                  );
                }}
              >
                {submitting === "convert" ? "Converting..." : "Convert"}
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </article>
  );
}

function Badge(props: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-border px-2 py-1 text-[11px]">
      {props.children}
    </span>
  );
}
