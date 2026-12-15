type Style = "plain" | "strong" | "em";
type Part = { text: string; style: Style };

// Keep model output as text. Source markers must stay interactive even inside
// formatted headings, so split them out before rendering inline styles.
export function answerParts(answer: string) {
  const parts: Part[] = [];
  const append = (value: string, style: Style) => {
    for (const text of value.split(
      /(\[S\d+\]|\[[ \t]*page[ \t]+\d+[ \t]*,[ \t]*chunk[ \t]+[^\]\r\n]+\])/gi,
    )) {
      if (text) parts.push({ text, style });
    }
  };
  for (const [index, raw] of answer.split(/\r?\n/).entries()) {
    if (index) append("\n", "plain");
    const heading = /^#{1,6}[ \t]+/.test(raw);
    let line = raw.replace(/^#{1,6}[ \t]+/, "");
    if (/^[ \t]*>+[ \t]*$/.test(line)) {
      // A blank line inside a Markdown quote can contain just the quote marker.
      line = "";
    } else if (/^[ \t]*>[ \t]+[^\d\s>]/.test(line)) {
      line = line
        .replace(/^[ \t]*>[ \t]+/, "")
        .replace(/[ \t]+>(?:[ \t]*>)+[ \t]*/g, "\n");
    }
    line = line.replace(/^([ \t]*)[*-][ \t]+/, "$1• ");
    const emphasis =
      /\*\*([^*]+)\*\*|(?<![\w*])\*(?!\s)([^*]+?)(?<!\s)\*(?![\w*])/g;
    let cursor = 0;
    const base = heading ? "strong" : "plain";
    for (const match of line.matchAll(emphasis)) {
      append(line.slice(cursor, match.index), base);
      append(match[1] ?? match[2], heading || match[1] ? "strong" : "em");
      cursor = match.index + match[0].length;
    }
    append(line.slice(cursor), base);
  }
  return parts;
}
