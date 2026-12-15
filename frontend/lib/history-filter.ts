import type { Entry, Paper } from "./library";

// Logs are newest first. Keep the most recent matching turn, so searching for
// an older question still leads to the full conversation.
export function filterHistory(rows: Entry[], documents: Paper[], text: string) {
  const filenames = new Map(documents.map((d) => [d.id, d.filename]));
  const query = text.trim().toLowerCase();
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (
      query &&
      ![row.question, row.answer, filenames.get(row.doc_id)].some((value) =>
        value?.toLowerCase().includes(query),
      )
    )
      return false;
    if (!row.conversation) return true;
    const key = JSON.stringify([row.doc_id, row.conversation]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
