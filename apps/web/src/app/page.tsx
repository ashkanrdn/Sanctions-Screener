import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center gap-8 px-6 py-16">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">AML / Sanctions Due Diligence</p>
        <h1 className="text-4xl font-semibold tracking-tight">M0 + M1 are ready</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          The workspace now has the monorepo foundation, shadcn/ui wired into the
          Next app, and the first database-contract layer in place with Prisma
          configured for the next ORM migration steps.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/cases/new">Create a case</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/cases">Review open cases</Link>
        </Button>
      </div>
    </main>
  );
}
