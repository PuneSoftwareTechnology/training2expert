/**
 * Technical score for report tables. An admin-entered score out of 10 wins
 * (set from the Evaluation dialog); otherwise it's the student's test marks.
 * Mirrors TECHNICAL_SCORE_PCT in the backend's reportScope.js.
 */
export interface TechnicalScoreSource {
  technicalScore?: number | string | null;
  technicalMarksScored: number;
  technicalTotalMarks: number;
}

export function getTechnicalScore(row: TechnicalScoreSource): {
  /** e.g. "9/10" or "18/25 (72%)" */
  text: string;
  pct: number;
} {
  // NUMERIC columns arrive as strings ("9.0")
  const manual = Number(row.technicalScore ?? 0);
  if (manual > 0) {
    return { text: `${formatScore(manual)}/10`, pct: manual * 10 };
  }
  const { technicalMarksScored: scored, technicalTotalMarks: total } = row;
  if (total > 0) {
    const pct = Math.round((scored / total) * 100);
    return { text: `${scored}/${total} (${pct}%)`, pct };
  }
  return { text: `${scored}/${total}`, pct: 0 };
}

/** 9 → "9", 8.5 → "8.5" */
export function formatScore(n: number | string) {
  return String(Number(n));
}

/** Pill colours for a 0–100 score. */
export function scorePillClass(pct: number) {
  return pct >= 70
    ? "border-green-200 bg-green-50 text-green-700"
    : pct >= 40
      ? "border-yellow-200 bg-yellow-50 text-yellow-700"
      : "border-red-200 bg-red-50 text-red-700";
}
