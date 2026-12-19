export function rephraseFollowUp(q: string) {
  return /^(?:(?:isko|ise|pichla answer|previous answer)\s+(?:(?:simple|easy|hinglish|hindi|english|mein|me|words|language|aur|asaan)\s+)*(?:samjha(?:o| do| de)|batao)|(?:explain|say|rephrase|simplify|translate)\s+(?:that|it|this|the previous answer|your (?:last|previous) answer)(?:\s+(?:again|in|simpler|simple|terms|words|hinglish|hindi|english|briefly|language))*|इसे आसान भाषा में समझाओ)(?:[,.!?]|$)/i.test(
    q.trim(),
  );
}
export function intent(q: string) {
  if (rephraseFollowUp(q)) return "chat";
  const s = q.toLowerCase();
  if (/\b(mind[ -]?map|concept (map|graph)|knowledge graph)\b|माइंड मैप/.test(s))
    return "map";
  if (/\b(flash[ -]?cards?)\b|फ्लैशकार्ड/.test(s)) return "cards";
  if (/\b(mcqs?|quiz|quizzes)\b|क्विज/.test(s)) return "quiz";
  if (/\brevision[ -]?charts?\b|रिवीजन चार्ट/.test(s)) return "revision";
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
    /\b(revision sheet|cheat sheet|study notes|exam questions|(?:imp|important) questions|revision notes)\b/.test(
      s,
    )
  )
    return "sheet";
  if (/\bcompare\b|comparison table|तुलना/.test(s)) return "compare";
  if (/literature review/.test(s)) return "review";
  if (/research report/.test(s)) return "report";
  if (
    /\b(?:imp\.?|important|key|main|high[- ]yield|must[- ]study|most relevant|exam relevant)\s+(?:topics?|concepts?|chapters?|points?|units?)\b|\b(?:topics?|chapters?)\b.{0,25}\b(?:imp|important|zaroori|jaruri)\b|(?:महत्वपूर्ण|ज़रूरी|जरूरी|मुख्य)\s*(?:विषय|टॉपिक|अध्याय|बिंदु)|\bwhat (?:should|do) i (?:study|revise|focus on)\b/.test(
      s,
    )
  )
    return "topics";
  if (
    /\b(?:teach me|tutor me|walk me through|explain (?:this|the whole|everything|in detail|the pdf|chapter)|step[ -]by[ -]step|in depth|in detail|from scratch|detail (?:me|mein)|pa?d+h?a+(?:o|do|de|na)?|sa?mjha+(?:o|do|de|na)?|sikha(?:o|do|de)?)\b|पढ़ा|पढ़ा|समझा|विस्तार से|सिखाओ/.test(
      s,
    )
  )
    return "lesson";
  if (/\b(summary|summari[sz]e)\b|सारांश/.test(s)) return "summary";
  if (
    chapterSequence(s) ||
    nextChapter(s) ||
    /^chapter\s+\d+[.!?]?$/.test(s.trim())
  )
    return "lesson";
  return "chat";
}

export function studyFollowUp(q: string) {
  return (
    /^(?:ok\s+)?(?:go on|continue|next|go deeper|more detail|expand|explain (?:the )?(?:first|second|third|topic|point|\d+)|(?:topic|point) \d+|aur (?:detail|bata|samjhao)|aage|agla|pehla|dusra)\b/i.test(
      q.trim(),
    ) || /^(?:आगे|अगला|और समझा)/.test(q.trim())
  );
}
const names =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const chapterPattern = new RegExp(
  String.raw`(?:\b(?:chapter|ch\.?)|अध्याय)\s*[-:#–]?\s*(\d{1,4}|` +
    names.join("|") +
    String.raw`)\b`,
  "i",
);
export function chapterHeading(q: string) {
  return q
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .toLowerCase()
    .match(chapterPattern);
}
export function chapterNumber(q: string) {
  const n = chapterHeading(q)?.[1];
  return n === undefined
    ? undefined
    : /^\d+$/.test(n)
      ? Number(n)
      : names.indexOf(n);
}
export function nextChapter(q: string) {
  return /\b(?:next|agla|agle)\s+chapter\b|अगल[ेा]\s*अध्याय/i.test(q);
}
export function chapterSequence(q: string) {
  return /\bchapter[ -]?(?:wise|by chapter)\b|एक एक अध्याय/i.test(q);
}
type Row = { text_snippet: string; page?: number };
type Section = { num: number; start: number; end: number };
export function chapters(rows: Row[]) {
  const result: Section[] = [];
  for (const [i, row] of rows.entries()) {
    // A reference within a paragraph or a continuation chunk is not a heading.
    if (row.page != null && rows[i - 1]?.page === row.page) continue;
    const line = row.text_snippet.trim().replace(/^#{1,6}\s+/, "");
    const prev = result.at(-1);
    if (
      prev &&
      /^(?:appendix\s+[a-z0-9]\b|bibliography\b|index\s+[A-Z],)/i.test(line)
    ) {
      prev.end = i;
      break;
    }
    const match = chapterHeading(line);
    if (!match || match.index !== 0) continue;
    const tail = line.slice(match[0].length).trim();
    if (
      /^(?:is|was|discusses|covers|describes|explains|introduces|shows|contains|of|in)\b/i.test(
        tail,
      ) ||
      /\.{4,}|(?:\.\s){4}/.test(tail.slice(0, 90))
    )
      continue;
    const num = chapterNumber(match[0])!;
    if (prev && num === prev.num) continue;
    if (prev && num < prev.num) {
      if (num !== result[0].num) continue;
      result.length = 0; // Numbering restarts after a contents section.
    }
    if (prev) prev.end = i;
    result.push({ num, start: i, end: rows.length });
  }
  return result;
}
export function selectChapter<T extends Row>(q: string, rows: T[]) {
  const num = chapterNumber(q);
  if (num === undefined) return rows;
  const section = chapters(rows).find((c) => c.num === num);
  return section ? rows.slice(section.start, section.end) : [];
}
export function requestedChapter(
  q: string,
  current: number | undefined,
  sections: Section[],
) {
  const requested = chapterNumber(q);
  if (requested !== undefined) return requested;
  if (nextChapter(q)) {
    const index = sections.findIndex((s) => s.num === current);
    if (index >= 0 && !sections[index + 1])
      throw Error("This is the last detected chapter.");
    if (!sections.length)
      throw Error(
        "No numbered chapter headings found. Ask about a topic instead.",
      );
    return sections[index + 1].num;
  }
  if (chapterSequence(q)) return current ?? sections[0]?.num;
  if (
    /\b(?:whole|full|entire|complete|poori|puri|pure|poore)\s+(?:pdf|book|document)\b|\ball chapters\b/i.test(
      q,
    )
  )
    return undefined;
  return current;
}
export function quizRows<T extends { text_snippet: string }>(
  rows: T[],
  make: (p: T) => { key: string; quiz: string },
) {
  const items = rows.map((row) => ({ row, ...make(row) }));
  const pool = Array.from(new Set(items.map((item) => item.key)));
  const count = Math.min(items.length, 12);
  return Array.from({ length: count }, (_, i) => {
    const { row, key, quiz } =
      items[Math.round((i * (items.length - 1)) / Math.max(1, count - 1))];
    const options = [...pool.slice(i), ...pool.slice(0, i)]
      .filter((x) => x !== key && !quiz.toLowerCase().includes(x.toLowerCase()))
      .slice(0, 3);
    options.splice((i * 7 + 1) % (options.length + 1), 0, key);
    return { row, key, quiz, options };
  });
}
