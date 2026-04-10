export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { CaseDetailClient } from "@/components/cases/case-detail-client";

export default async function CaseDetailPage(props: {
  params: Promise<{ caseId: string }>;
}) {
  const { caseId } = await props.params;
  return <CaseDetailClient caseId={caseId} />;
}
