"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";

export function CreateCaseForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const formData = new FormData(event.currentTarget);
    const payload = {
      name: String(formData.get("name") ?? ""),
      jurisdiction: String(formData.get("jurisdiction") ?? "GB"),
      website: String(formData.get("website") ?? ""),
      mode: String(formData.get("mode") ?? "quick_screen")
    };

    const response = await fetch("/api/cases", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      setSubmitting(false);
      setError("Could not create the case.");
      return;
    }

    const result = (await response.json()) as {
      caseRecord: { id: string };
    };

    router.push(`/cases/${result.caseRecord.id}`);
    router.refresh();
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Create a case</h1>
        <p className="text-sm text-muted-foreground">
          Start a new entity screening and review workflow.
        </p>
      </div>

      <label className="block space-y-2">
        <span className="text-sm font-medium">Company name</span>
        <input
          name="name"
          required
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="AI Solutions"
        />
      </label>

      <label className="block space-y-2">
        <span className="text-sm font-medium">Jurisdiction</span>
        <input
          name="jurisdiction"
          defaultValue="GB"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>

      <label className="block space-y-2">
        <span className="text-sm font-medium">Website</span>
        <input
          name="website"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="https://example.com"
        />
      </label>

      <label className="block space-y-2">
        <span className="text-sm font-medium">Mode</span>
        <select
          name="mode"
          defaultValue="quick_screen"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="quick_screen">Quick screen</option>
          <option value="enhanced_dd">Enhanced DD</option>
        </select>
      </label>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Creating..." : "Create case"}
        </Button>
      </div>
    </form>
  );
}
