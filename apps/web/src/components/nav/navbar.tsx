import Link from "next/link";

import { Button } from "@/components/ui/button";

export function Navbar() {
  return (
    <nav className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-11 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="font-heading text-[11px] font-medium uppercase tracking-[0.2em] text-foreground"
          >
            AML·DD
          </Link>
          <Link
            href="/cases"
            className="text-xs uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
          >
            Cases
          </Link>
        </div>
        <Button asChild size="sm" variant="outline" className="h-7 rounded px-3 text-xs">
          <Link href="/cases/new">+ New case</Link>
        </Button>
      </div>
    </nav>
  );
}
