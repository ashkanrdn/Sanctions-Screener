export function isFinalReportReady(status: string) {
  return status === "ready_for_final_review" || status === "finalized";
}

export function getFinalHtmlReportApiPath(caseId: string) {
  return `/api/cases/${caseId}/final-html-report`;
}

export function getFinalReportPath(
  caseId: string,
  options: { download?: boolean } = {}
) {
  const url = new URL(`/cases/${caseId}/final-report`, "http://localhost");
  if (options.download) {
    url.searchParams.set("download", "1");
  }
  return `${url.pathname}${url.search}`;
}

export function openFinalReportWindow(
  windowLike: Pick<Window, "open">,
  caseId: string
) {
  windowLike.open(getFinalReportPath(caseId), "_blank", "noopener,noreferrer");
}
