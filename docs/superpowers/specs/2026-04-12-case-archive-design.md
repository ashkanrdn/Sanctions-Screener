# Case Archive Design

## Summary

Add a case archive action that hides archived cases from the main cases table without changing the case workflow status. Archiving is a persisted boolean flag on the case record so audit and workflow state remain intact.

## Goals

- Let analysts archive a case from the case detail view.
- Remove archived cases from the default cases table.
- Preserve the current case `status`, `currentPhase`, and risk state.
- Record the archive action in the case event trail.

## Non-Goals

- Adding an archived cases view or restore flow.
- Changing existing workflow transitions.
- Replacing status-based lifecycle semantics with archive semantics.

## Recommended Approach

Use a dedicated `isArchived` boolean on `Case` with a default of `false`.

This is preferred over encoding archive in `status` because archive is a visibility decision, not a workflow state. The workflow and audit trail keep their current meaning, and list filtering stays simple and explicit.

## Data Model

Update `packages/db/prisma/schema.prisma`:

- Add `isArchived Boolean @default(false) @map("is_archived")` to `model Case`.

Migration behavior:

- Existing rows default to `false`.
- No other case fields change when archiving.

## Service Layer

Update `apps/web/src/server/cases/service.ts`:

- Extend `CaseListItem` if needed only if UI needs archive metadata later. For the current scope, the list can stay unchanged because archived rows are filtered out server-side.
- Update `listCases()` to query only non-archived cases.
- Add `archiveCase(caseId)` that:
  - loads the current case,
  - throws `Case not found` if missing,
  - updates `isArchived` to `true`,
  - updates `updatedAt`,
  - appends a case event with summary like `Case archived by analyst`.

Event payload should include:

- `previousArchivedState: false`
- `nextArchivedState: true`
- `statusAtArchive: current.status`

## API Surface

Add a new archive endpoint through the same web proxy and worker API layering used by start/cancel:

- Web route: `apps/web/src/app/api/cases/[caseId]/archive/route.ts`
- Worker API handler in `apps/worker/src/api-server.ts` for `POST /cases/:caseId/archive`

Response shape should match the existing mutation pattern:

- `{ caseRecord: ... }`

## UI Changes

Update `apps/web/src/components/cases/case-header.tsx`:

- Add an `Archive` button alongside the existing actions.
- Treat archive as a destructive-but-reversible-later style action visually, but do not add restore in this change.
- Reuse the existing pending action state, expanding it to include `"archive"`.
- On success:
  - trigger `props.onChanged?.()`,
  - navigate back to `/cases`,
  - refresh so the hidden case disappears from the table.

Button behavior:

- Disabled while another header action is pending.
- Label changes to `Archiving...` while the request is in flight.

## Cases Table Behavior

Update `apps/web/src/components/cases/cases-list-client.tsx` only if empty-state copy or follow-up messaging needs to acknowledge that archived cases are hidden.

Primary behavior change comes from the filtered API response:

- archived cases are no longer returned from `/api/cases`,
- the table automatically stops showing them.

## Error Handling

- If the archive request fails, keep the user on the current page.
- Surface failure consistently with the existing header action pattern. If there is no error UI today, preserve the current mutation style for this change and avoid adding a broader notification system unless needed by implementation.
- Archiving an already archived case should be idempotent if convenient, but it is acceptable to simply set `isArchived` to `true` again and return success.

## Testing

Add focused regression coverage:

- Service/API test proving `listCases()` excludes archived cases.
- Service/API test proving `archiveCase()` sets `isArchived` and appends an archive event.
- Route-level test for the new archive endpoint if nearby route tests already exist and the setup is cheap.

Avoid broad UI snapshot coverage for this change. The core regression risk is persisted filtering and mutation behavior.

## Rollout Notes

- Run Prisma generate / DB sync after schema update.
- No backfill logic is needed beyond the default value.

## Open Decisions Resolved

- Archive is a separate boolean flag, not a status.
- Archived cases disappear from the main cases table by default.
- No unarchive flow is included in this slice.
