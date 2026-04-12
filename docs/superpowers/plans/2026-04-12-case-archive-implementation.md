# Case Archive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an archive action that persists a case-level boolean flag and hides archived cases from the default cases table without changing workflow status.

**Architecture:** Extend the `Case` record with `isArchived`, filter archived rows out in the service list query, add an archive mutation through the worker API and Next.js proxy route, and expose the action in the case detail header. Keep the change narrow: no archived view and no restore flow.

**Tech Stack:** Prisma, Next.js App Router, React, Vitest, Node HTTP server

---

### Task 1: Service and schema support

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `apps/web/tests/case-service.test.ts`
- Modify: `apps/web/src/server/cases/service.ts`

- [ ] **Step 1: Write the failing test**

```ts
it("archives a case and excludes it from the default case list", async () => {
  const testDb = await createTestPrisma();

  try {
    const created = await createCaseFromInput(
      {
        name: "Archive Me Ltd",
        entityType: "organization",
        jurisdiction: "GB",
        mode: "quick_screen"
      },
      testDb.prisma
    );

    expect((await listCases(testDb.prisma)).map((item) => item.id)).toContain(
      created.caseRecord.id
    );

    const archived = await archiveCase(created.caseRecord.id, testDb.prisma);
    expect(archived.isArchived).toBe(true);

    expect((await listCases(testDb.prisma)).map((item) => item.id)).not.toContain(
      created.caseRecord.id
    );

    const events = await listCaseEvents(created.caseRecord.id, testDb.prisma);
    expect(events.some((event) => event.eventType === "case_archived")).toBe(true);
  } finally {
    await testDb.cleanup();
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `rtk pnpm test apps/web/tests/case-service.test.ts`
Expected: FAIL because `archiveCase` does not exist yet and/or the archive behavior is missing.

- [ ] **Step 3: Write minimal implementation**

```ts
// schema.prisma
isArchived Boolean @default(false) @map("is_archived")

// service.ts
export async function listCases(db?: PrismaDb): Promise<CaseListItem[]> {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const cases = await dbClient.case.findMany({
      where: { isArchived: false },
      orderBy: { updatedAt: "desc" }
    });
    // ...existing mapping...
  });
}

export async function archiveCase(caseId: string, db?: PrismaDb) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const current = await dbClient.case.findUnique({ where: { id: caseId } });
    if (!current) throw new Error("Case not found");

    const updated = await dbClient.case.update({
      where: { id: caseId },
      data: { isArchived: true, updatedAt: new Date() }
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      eventType: "case_archived",
      summary: "Case archived by analyst",
      payload: {
        previousArchivedState: current.isArchived ?? false,
        nextArchivedState: true,
        statusAtArchive: current.status
      },
      createdAt: new Date().toISOString()
    });

    return serializeCase(updated);
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `rtk pnpm test apps/web/tests/case-service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add packages/db/prisma/schema.prisma apps/web/src/server/cases/service.ts apps/web/tests/case-service.test.ts
rtk git commit -m "feat(cases): persist archive state"
```

### Task 2: Archive API route support

**Files:**
- Modify: `apps/worker/tests/api-server.test.ts`
- Modify: `apps/worker/src/api-server.ts`
- Create: `apps/web/src/app/api/cases/[caseId]/archive/route.ts`

- [ ] **Step 1: Write the failing test**

```ts
const archiveResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/archive`, {
  method: "POST"
});
expect(archiveResponse.status).toBe(200);

const casesResponse = await fetch(`${baseUrl}/cases`);
const casesPayload = (await casesResponse.json()) as {
  cases: Array<{ id: string }>;
};
expect(casesPayload.cases.map((item) => item.id)).not.toContain(created.caseRecord.id);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `rtk pnpm test apps/worker/tests/api-server.test.ts`
Expected: FAIL with 404 on `/archive` or the case still appearing in `/cases`.

- [ ] **Step 3: Write minimal implementation**

```ts
// api-server.ts
import { archiveCase } from "../../web/src/server/cases/service";

const archiveMatch = url.pathname.match(/^\/cases\/([^/]+)\/archive$/);
if (method === "POST" && archiveMatch) {
  const caseId = archiveMatch[1];
  if (!caseId) {
    return writeJson(response, 400, { error: "Missing case id" });
  }

  return writeJson(response, 200, {
    caseRecord: await archiveCase(caseId, db)
  });
}
```

```ts
// apps/web/src/app/api/cases/[caseId]/archive/route.ts
export async function POST(
  _request: Request,
  context: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await context.params;
  const response = await proxyCaseApi(`/cases/${caseId}/archive`, {
    method: "POST"
  });
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `rtk pnpm test apps/worker/tests/api-server.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add apps/worker/src/api-server.ts apps/worker/tests/api-server.test.ts apps/web/src/app/api/cases/[caseId]/archive/route.ts
rtk git commit -m "feat(api): add case archive endpoint"
```

### Task 3: Header action wiring

**Files:**
- Modify: `apps/web/src/components/cases/case-header.tsx`
- Modify: `apps/web/src/components/cases/case-detail-client.tsx`

- [ ] **Step 1: Re-run the passing behavior tests before UI wiring**

Run: `rtk pnpm test apps/web/tests/case-service.test.ts apps/worker/tests/api-server.test.ts`
Expected: PASS, confirming the remaining gap is only the missing header action.

- [ ] **Step 2: Capture the UI change scope**

Use the existing `runAction("start" | "cancel")` pattern in `case-header.tsx` as the implementation seam and extend it to support `"archive"` without changing any other review-page behavior.

- [ ] **Step 3: Write minimal implementation**

```ts
const [pendingAction, setPendingAction] = useState<"start" | "cancel" | "archive" | null>(
  null
);

async function runAction(action: "start" | "cancel" | "archive") {
  setPendingAction(action);
  await fetch(`/api/cases/${props.caseId}/${action}`, { method: "POST" });

  if (action === "archive") {
    props.onChanged?.();
    router.push("/cases");
    router.refresh();
    return;
  }

  router.refresh();
  props.onChanged?.();
  setPendingAction(null);
}
```

- [ ] **Step 4: Run verification**

Run: `rtk pnpm test apps/web/tests/case-service.test.ts apps/worker/tests/api-server.test.ts`
Expected: PASS, confirming the UI wiring did not regress the archive behavior already covered by automated tests.

- [ ] **Step 5: Commit**

```bash
rtk git add apps/web/src/components/cases/case-header.tsx apps/web/src/components/cases/case-detail-client.tsx
rtk git commit -m "feat(ui): add case archive action"
```

### Task 4: Final verification

**Files:**
- Modify: none

- [ ] **Step 1: Run targeted verification**

Run: `rtk pnpm test apps/web/tests/case-service.test.ts apps/worker/tests/api-server.test.ts`
Expected: PASS

- [ ] **Step 2: Run lint check for touched files if needed**

Run: `rtk lint`
Expected: No new lint errors in touched files.

- [ ] **Step 3: Confirm working tree state**

Run: `rtk git status --short`
Expected: Only unrelated pre-existing changes remain, and archive feature commits are recorded.
