"use client";

import { useMemo, useState } from "react";

import type { Lead } from "@aml-dd/contracts";
import { ChevronDown } from "lucide-react";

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
  const pendingCount = props.leads.filter(
    (lead) => lead.status === "new" || lead.status === "needs_follow_up"
  ).length;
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
      count={`${props.leads.length}${pendingCount > 0 ? ` · ${pendingCount} pending` : ""}`}
      subtitle="Agent-generated research leads awaiting analyst verification or conversion."
      collapsible
      defaultOpen={props.leads.length > 0}
    >
      <div
        className="h-[min(28rem,45vh)] overflow-y-auto overflow-x-hidden overscroll-y-contain [scrollbar-gutter:stable] pr-1"
      >
        <div className="space-y-2">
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
  const isConverted = props.lead.status === "converted";
  const isDismissed = props.lead.status === "dismissed";
  const isPending =
    props.lead.status === "new" || props.lead.status === "needs_follow_up";

  // Pending leads start open for immediate action; resolved leads start closed.
  const [open, setOpen] = useState(isPending);
  const [showConvert, setShowConvert] = useState(false);

  const [note, setNote] = useState("");
  const [verificationOutcome, setVerificationOutcome] = useState<
    Lead["verificationOutcome"] | ""
  >(props.lead.status === "dismissed" ? "not_relevant" : "confirmed_source");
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }
    );

    if (!response.ok) {
      const payload = (await response
        .json()
        .catch(() => ({ error: "Lead action failed" }))) as { error?: string };
      setError(payload.error ?? "Lead action failed");
      setSubmitting(null);
      return;
    }

    setSubmitting(null);
    setNote("");
    props.onChanged();
  }

  const statusCls = isPending
    ? "border-amber-200 bg-amber-50 text-amber-700"
    : isConverted
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-border text-muted-foreground";

  return (
    <article className="rounded-lg border border-border/70 bg-background">
      {/* Compact header — always visible */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{props.lead.title}</span>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusCls}`}>
            {props.lead.status.replaceAll("_", " ")}
          </span>
          <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
            {props.lead.leadType.replaceAll("_", " ")}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {/* Expandable body */}
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-border/70 px-3 pb-3 pt-2 space-y-3">
            <p className="text-xs text-muted-foreground">{props.lead.sourceDomain}</p>

            {props.lead.summary ? (
              <p className="text-sm text-muted-foreground">{props.lead.summary}</p>
            ) : null}

            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              {props.lead.verificationOutcome ? (
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px]">
                  {props.lead.verificationOutcome.replaceAll("_", " ")}
                </span>
              ) : null}
              {props.lead.convertedToType && props.lead.convertedToId ? (
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px]">
                  converted to {props.lead.convertedToType}
                </span>
              ) : null}
            </div>

            <a
              href={props.lead.url}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs text-primary underline-offset-2 hover:underline"
            >
              Open source ↗
            </a>

            {!isConverted ? (
              <div className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-xs text-muted-foreground">Analyst note</span>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="min-h-16 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    placeholder="Explain your decision."
                  />
                </label>

                {!isDismissed ? (
                  <label className="block space-y-1.5">
                    <span className="text-xs text-muted-foreground">Verification outcome</span>
                    <select
                      value={verificationOutcome}
                      onChange={(e) =>
                        setVerificationOutcome(e.target.value as Lead["verificationOutcome"] | "")
                      }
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

                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={submitting !== null}
                    onClick={() =>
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
                      )
                    }
                  >
                    {submitting === "verify" ? "Verifying..." : "Verify"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={submitting !== null}
                    onClick={() =>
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
                      )
                    }
                  >
                    {submitting === "dismiss" ? "Dismissing..." : "Dismiss"}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowConvert((v) => !v)}
                    className="ml-auto text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    {showConvert ? "Hide convert" : "Convert →"}
                  </button>
                </div>

                {/* Convert form — lazy revealed */}
                <div
                  className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                    showConvert ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="rounded-lg border border-border/70 bg-card p-3 space-y-3">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">
                        Convert lead
                      </p>

                      <label className="block space-y-1.5">
                        <span className="text-xs text-muted-foreground">Target</span>
                        <select
                          value={targetType}
                          onChange={(e) => setTargetType(e.target.value as LeadActionTarget)}
                          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                        >
                          <option value="finding">Finding</option>
                          <option value="subject">Case subject</option>
                          <option value="source_coverage">Source coverage</option>
                        </select>
                      </label>

                      {targetType === "finding" ? (
                        <div className="space-y-3">
                          <label className="block space-y-1.5">
                            <span className="text-xs text-muted-foreground">Category</span>
                            <select
                              value={findingCategory}
                              onChange={(e) => setFindingCategory(e.target.value)}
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
                          <label className="block space-y-1.5">
                            <span className="text-xs text-muted-foreground">Evidence tier</span>
                            <select
                              value={findingEvidenceTier}
                              onChange={(e) => setFindingEvidenceTier(e.target.value)}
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
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Role</span>
                              <select
                                value={subjectRole}
                                onChange={(e) => setSubjectRole(e.target.value)}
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
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Entity type</span>
                              <select
                                value={subjectEntityType}
                                onChange={(e) => setSubjectEntityType(e.target.value)}
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                              >
                                {["person", "organization", "unknown"].map((value) => (
                                  <option key={value} value={value}>
                                    {value}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Display name</span>
                              <input
                                value={subjectDisplayName}
                                onChange={(e) => setSubjectDisplayName(e.target.value)}
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                              />
                            </label>
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Legal name</span>
                              <input
                                value={subjectLegalName}
                                onChange={(e) => setSubjectLegalName(e.target.value)}
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Jurisdiction</span>
                              <input
                                value={subjectJurisdiction}
                                onChange={(e) => setSubjectJurisdiction(e.target.value)}
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                              />
                            </label>
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Reg. number</span>
                              <input
                                value={subjectRegistrationNumber}
                                onChange={(e) => setSubjectRegistrationNumber(e.target.value)}
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                              />
                            </label>
                          </div>
                          <label className="block space-y-1.5">
                            <span className="text-xs text-muted-foreground">Website</span>
                            <input
                              value={subjectWebsite}
                              onChange={(e) => setSubjectWebsite(e.target.value)}
                              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                            />
                          </label>
                        </div>
                      ) : null}

                      {targetType === "source_coverage" ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Source</span>
                              <select
                                value={coverageSourceDefinitionId}
                                onChange={(e) => setCoverageSourceDefinitionId(e.target.value)}
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                              >
                                {props.sourceOptions.map((source) => (
                                  <option key={source.id} value={source.id}>
                                    {source.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="block space-y-1.5">
                              <span className="text-xs text-muted-foreground">Coverage state</span>
                              <select
                                value={coverageState}
                                onChange={(e) => setCoverageState(e.target.value)}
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
                          </div>
                          <div className="flex gap-4 text-sm">
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={requiredByPolicy}
                                onChange={(e) => setRequiredByPolicy(e.target.checked)}
                              />
                              Required by policy
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={blocksFinalLowRisk}
                                onChange={(e) => setBlocksFinalLowRisk(e.target.checked)}
                              />
                              Blocks final low risk
                            </label>
                          </div>
                        </div>
                      ) : null}

                      {error ? <p className="text-sm text-destructive">{error}</p> : null}

                      <Button
                        type="button"
                        size="sm"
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
                              { ...base, category: findingCategory, evidenceTier: findingEvidenceTier },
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
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
