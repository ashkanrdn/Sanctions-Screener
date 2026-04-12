/**
 * Maps a risk label string to Tailwind badge classes.
 * Used consistently across case header, cases list, and candidate cards.
 */
export function riskBadgeClass(label: string): string {
  const normalized = label.toLowerCase().replace(/[\s_]+/g, "_");

  if (normalized === "critical" || normalized === "high") {
    return "border-red-200 bg-red-50 text-red-700";
  }
  if (normalized === "medium" || normalized === "incomplete") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  if (normalized === "low") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  return "border-border text-muted-foreground";
}
