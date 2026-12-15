export function intent(q: string) {
  const s = q.toLowerCase();
  if (/\b(mind[ -]?map|concept (map|graph)|knowledge graph)\b|माइंड मैप/.test(s))
    return "map";
  if (/\b(flash[ -]?cards?)\b|फ्लैशकार्ड/.test(s)) return "cards";
  if (/\b(mcqs?|quiz|quizzes)\b|क्विज/.test(s)) return "quiz";
  if (/\b(revision chart)\b/.test(s)) return "revision";
  if (
    /\b(diagram|graph|chart|figure|equation)\b/.test(s) &&
    /describe|explain|interpret|समझा/.test(s)
  )
    return "visual";
  if (
    /\b(presentation|slide deck|slides|pptx?)\b/.test(s) &&
    /make|generate|create|prepare|draft|give|build|बना/.test(s)
  )
    return "slides";
  if (
    /\b(revision sheet|cheat sheet|study notes|exam questions|important questions|revision notes)\b/.test(
      s,
    )
  )
    return "sheet";
  if (/\bcompare\b|comparison table|तुलना/.test(s)) return "compare";
  if (/literature review/.test(s)) return "review";
  if (/research report/.test(s)) return "report";
  if (/\b(summary|summari[sz]e)\b|सारांश/.test(s)) return "summary";
  return "chat";
}
export function selectChapter<T extends { text_snippet: string }>(
  q: string,
  rows: T[],
) {
  const n = q
    .toLowerCase()
    .match(
      /\bchapter\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/,
    )?.[1];
  if (!n) return rows;
  const names = "zero one two three four five six seven eight nine ten".split(
    " ",
  );
  const num = Number(n) || names.indexOf(n);
  const match = new RegExp(
    "\\bchapter\\s+(?:" + num + "|" + (names[num] || num) + ")\\b",
    "i",
  );
  const start = rows.findIndex((r) => match.test(r.text_snippet));
  if (start < 0) return [];
  const end = rows.findIndex(
    (r, i) =>
      i > start &&
      /\bchapter\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(
        r.text_snippet,
      ) &&
      !match.test(r.text_snippet),
  );
  return rows.slice(start, end < 0 ? undefined : end);
}
export function quizRows<T extends { text_snippet: string }>(
  rows: T[],
  make: (p: T) => { key: string; quiz: string },
) {
  const pool = Array.from(new Set(rows.map((p) => make(p).key)));
  return rows.slice(0, 12).map((row, i) => {
    const { key, quiz } = make(row);
    const options = pool.filter((x) => x !== key).slice(0, 3);
    options.splice((i * 7 + 1) % (options.length + 1), 0, key);
    return { row, key, quiz, options };
  });
}
