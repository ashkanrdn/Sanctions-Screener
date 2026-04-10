export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { CreateCaseForm } from "@/components/cases/create-case-form";

export default function NewCasePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-6 py-16">
      <CreateCaseForm />
    </main>
  );
}
