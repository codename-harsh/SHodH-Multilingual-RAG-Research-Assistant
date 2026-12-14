import type { Passage } from "./library";

const common = new Set(
  "is was are to a an of and this that for how what where which who why in it do does did some on by from show me tell about the with as at can you".split(
    " ",
  ),
);
function words(s: string) {
  return (
    s
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}]+/gu) || []
  ).filter((word) => !common.has(word));
}

// Extractive answers remain verbatim, including for the bundled sample.
export function search(passages: Passage[], question: string) {
  const terms = [...new Set(words(question))];
  const overview =
    /^(summari[sz]e|summary|give (me )?an overview|key findings|main points)\b/i.test(
      question,
    );
  const ranked = passages
    .map((p) => {
      const text = p.text_snippet;
      const tokens = new Set(words(text));
      const score = terms.reduce((n, t) => n + Number(tokens.has(t)), 0);
      const sentences = text.split(/(?<=[.!?。।])\s+/u);
      const best = sentences
        .map((sentence, index) => {
          const w = new Set(words(sentence));
          return {
            sentence,
            index,
            score: terms.filter((t) => w.has(t)).length,
          };
        })
        .sort((a, b) => b.score - a.score)[0];
      const excerpt =
        best.index > 0 && /^(these|this|they|it|those)\b/i.test(best.sentence)
          ? sentences[best.index - 1] + " " + best.sentence
          : best.sentence;
      return { p, score, sentence: overview ? sentences[0] : excerpt };
    })
    .filter((x) => overview || x.score > 0);
  if (!overview) ranked.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const matches = [];
  for (const match of ranked) {
    if (!overview && match.score < ranked[0].score) break;
    if (seen.has(match.sentence)) continue;
    seen.add(match.sentence);
    matches.push(match);
    if (matches.length === 4) break;
  }
  const answer = matches
    .map(
      ({ p, sentence }) =>
        sentence + " [page " + p.page + ", chunk " + p.chunk_id + "]",
    )
    .join("\n\n");
  return {
    answer:
      answer ||
      "No matching passage found. Try words from the PDF or connect to AI for multilingual questions.",
    citations: matches.map((m) => m.p),
    model: "Browser · exact excerpts",
  };
}
