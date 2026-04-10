export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CasesListClient } from "@/components/cases/cases-list-client";

export default function CasesPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-6 py-12">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Case management</p>
          <h1 className="text-3xl font-semibold tracking-tight">Open cases</h1>
        </div>
        <Button asChild>
          <Link href="/cases/new">New case</Link>
        </Button>
      </div>
      <CasesListClient />
    </main>
  );
}
