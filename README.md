# AML/DD MVP

Greenfield workspace for the AML and sanctions due diligence MVP.

## Current scope

This repo currently covers:

- M0 repo bootstrap
- M1 contracts and database foundation

## Commands

```bash
pnpm install
pnpm --filter @aml-dd/db prisma:generate
pnpm --filter @aml-dd/db db:push
pnpm lint
pnpm typecheck
pnpm test
```

## Planning docs

- Architecture: `purring-inventing-pine-revised.md`
- Implementation plan: `.omx/plans/aml-dd-mvp-implementation-plan.md`
