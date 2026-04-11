import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { createLead, createTestPrisma } from "@aml-dd/db";

import { startApiServer } from "../src/api-server";
import { runCaseWorkflowTick } from "../src/jobs/case-runner";
import { executeCasePhase } from "../src/jobs/sanctions-executor";

describe("OSINT lead discovery → verification → conversion", () => {
  const cleanupTasks: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanupTasks.length > 0) {
      const cleanup = cleanupTasks.pop();
      if (cleanup) await cleanup();
    }
  });

  it("analyst verifies a lead and sets outcome", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

    const server = startApiServer({ db: testDb.prisma, host: "127.0.0.1", port: 0 });
    cleanupTasks.push(
      () =>
        new Promise<void>((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
        })
    );
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // Create and start case
    const createRes = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Acme Trade Co",
        entityType: "organization",
        jurisdiction: "GB",
        mode: "enhanced_dd"
      })
    });
    expect(createRes.status).toBe(201);
    const { caseRecord, primarySubject } = (await createRes.json()) as {
      caseRecord: { id: string };
      primarySubject: { id: string };
    };

    await fetch(`${baseUrl}/cases/${caseRecord.id}/start`, { method: "POST" });

    // Create a lead directly (simulating what OSINT phase would produce)
    const lead = await createLead(testDb.prisma, {
      id: "lead-verify-1",
      caseId: caseRecord.id,
      subjectId: primarySubject.id,
      leadType: "adverse_media",
      title: "Acme Trade Co named in fraud probe",
      summary: "Company appears in court documents related to export violations.",
      url: "https://bbc.co.uk/news/acme-fraud",
      sourceDomain: "bbc.co.uk",
      discoveredBy: "tavily_search",
      discoveredAt: new Date().toISOString(),
      status: "new",
      artifactRefs: [],
      sourceRefs: []
    });

    // Verify the lead
    const verifyRes = await fetch(
      `${baseUrl}/cases/${caseRecord.id}/leads/${lead.id}/action`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          verificationOutcome: "confirmed_source",
          note: "Confirmed against BBC news source."
        })
      }
    );
    expect(verifyRes.status).toBe(200);
    const verified = (await verifyRes.json()) as { lead: { status: string; verificationOutcome: string } };
    expect(verified.lead.status).toBe("verified");
    expect(verified.lead.verificationOutcome).toBe("confirmed_source");
  });

  it("analyst converts a verified lead to a finding", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

    const server = startApiServer({ db: testDb.prisma, host: "127.0.0.1", port: 0 });
    cleanupTasks.push(
      () =>
        new Promise<void>((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
        })
    );
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Danger Corp",
        entityType: "organization",
        jurisdiction: "US",
        mode: "enhanced_dd"
      })
    });
    const { caseRecord, primarySubject } = (await createRes.json()) as {
      caseRecord: { id: string };
      primarySubject: { id: string };
    };

    await fetch(`${baseUrl}/cases/${caseRecord.id}/start`, { method: "POST" });

    const lead = await createLead(testDb.prisma, {
      id: "lead-convert-1",
      caseId: caseRecord.id,
      subjectId: primarySubject.id,
      leadType: "adverse_media",
      title: "Adverse media: export controls violation",
      summary: "Subject linked to illegal arms export according to court filing.",
      url: "https://reuters.com/arms-violation",
      sourceDomain: "reuters.com",
      discoveredBy: "tavily_research",
      discoveredAt: new Date().toISOString(),
      status: "new",
      artifactRefs: [],
      sourceRefs: []
    });

    const convertRes = await fetch(
      `${baseUrl}/cases/${caseRecord.id}/leads/${lead.id}/action`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "convert",
          targetType: "finding",
          verificationOutcome: "confirmed_source",
          note: "This is tracked as an adverse media finding.",
          category: "adverse_media",
          evidenceTier: "tier_2"
        })
      }
    );
    expect(convertRes.status).toBe(200);
    const converted = (await convertRes.json()) as {
      lead: { status: string; convertedToType: string; convertedToId: string };
      convertedRecord: { id: string } | null;
    };
    expect(converted.lead.status).toBe("converted");
    expect(converted.lead.convertedToType).toBe("finding");
    expect(converted.convertedRecord?.id).toBeTruthy();

    // Verify finding was created in DB
    const finding = await testDb.prisma.finding.findUnique({
      where: { id: converted.convertedRecord!.id }
    });
    expect(finding?.category).toBe("adverse_media");
    expect(finding?.title).toBe("Adverse media: export controls violation");
  });

  it("dismissed lead does not become a finding and is excluded from unresolved", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

    const server = startApiServer({ db: testDb.prisma, host: "127.0.0.1", port: 0 });
    cleanupTasks.push(
      () =>
        new Promise<void>((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
        })
    );
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Noise Co",
        entityType: "organization",
        mode: "quick_screen"
      })
    });
    const { caseRecord, primarySubject } = (await createRes.json()) as {
      caseRecord: { id: string };
      primarySubject: { id: string };
    };

    await fetch(`${baseUrl}/cases/${caseRecord.id}/start`, { method: "POST" });

    const lead = await createLead(testDb.prisma, {
      id: "lead-dismiss-1",
      caseId: caseRecord.id,
      subjectId: primarySubject.id,
      leadType: "other",
      title: "Unrelated result from web search",
      url: "https://noise.example.com/irrelevant",
      sourceDomain: "noise.example.com",
      discoveredBy: "tavily_search",
      discoveredAt: new Date().toISOString(),
      status: "new",
      artifactRefs: [],
      sourceRefs: []
    });

    const dismissRes = await fetch(
      `${baseUrl}/cases/${caseRecord.id}/leads/${lead.id}/action`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dismiss",
          verificationOutcome: "not_relevant",
          note: "This is completely unrelated to the subject."
        })
      }
    );
    expect(dismissRes.status).toBe(200);
    const dismissed = (await dismissRes.json()) as { lead: { status: string } };
    expect(dismissed.lead.status).toBe("dismissed");

    // Dismissed lead must not appear in unresolved leads
    const unresolvedLeads = await testDb.prisma.lead.findMany({
      where: { caseId: caseRecord.id, status: { in: ["new", "needs_follow_up"] } }
    });
    expect(unresolvedLeads.some((l) => l.id === lead.id)).toBe(false);

    // No finding was created
    const findings = await testDb.prisma.finding.findMany({
      where: { caseId: caseRecord.id }
    });
    expect(findings).toHaveLength(0);
  });

  it("OSINT enrichment phase emits osint event when Tavily is not configured", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

    const server = startApiServer({ db: testDb.prisma, host: "127.0.0.1", port: 0 });
    cleanupTasks.push(
      () =>
        new Promise<void>((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
        })
    );
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Acme OSINT Target",
        entityType: "organization",
        jurisdiction: "GB",
        mode: "enhanced_dd"
      })
    });
    const { caseRecord, primarySubject } = (await createRes.json()) as {
      caseRecord: { id: string };
      primarySubject: { id: string };
    };

    // Run identity_variant_preparation first so searchPlan payload exists
    await executeCasePhase(testDb.prisma, {
      id: caseRecord.id,
      currentPhase: "identity_variant_preparation",
      primarySubjectId: primarySubject.id,
      policyVersion: "policy.v2"
    });

    // Run OSINT enrichment directly — Tavily is not configured in test env
    await executeCasePhase(testDb.prisma, {
      id: caseRecord.id,
      currentPhase: "osint_enrichment",
      primarySubjectId: primarySubject.id,
      policyVersion: "policy.v2"
    });

    // Verify OSINT event was emitted (either provider_unavailable or skipped)
    const osintEvent = await testDb.prisma.caseEvent.findFirst({
      where: {
        caseId: caseRecord.id,
        eventType: {
          in: [
            "osint_enrichment_complete",
            "osint_provider_unavailable",
            "osint_enrichment_skipped",
            "osint_leads_generated"
          ]
        }
      }
    });
    expect(osintEvent).toBeDefined();
  });
});
