import { search } from "./search";

// Verbatim text from public/alpine-lakes.pdf. The demo can respond to a
// first question without importing a PDF engine or creating a library item.
export const guide = [
  {
    title: "Why lakes look blue",
    text: "Clear water absorbs more red light than blue light. In a deep lake, the light returning to the surface can look intensely blue. A reflection of the sky adds another layer of color. Glaciers grind rock into fine particles called glacial flour. These suspended grains scatter sunlight, giving some lakes a milky turquoise appearance. Look at the water from several angles to separate reflections from the color below the surface.",
    question: "Why are some lakes turquoise?",
    challenge: "What scatters sunlight in turquoise glacial lakes?",
    options: ["Air bubbles", "Glacial flour", "Salt crystals"],
    correct: 1,
    keywords: /turquoise|glacial flour|फ़िरोज़ी|फिरोजी|फिरोज़ी|ग्लेशियर/i,
    term: "turquoise",
  },
  {
    title: "Layers beneath the surface",
    text: "In summer, sunlight warms the surface of a lake. The warmer water is less dense than the cold water below, so the layers resist mixing. The thermocline is the zone where temperature falls rapidly with depth. In autumn the surface cools. As the density difference shrinks, wind can mix the layers and carry oxygen into deeper water. Record water temperature at several depths. A single surface reading can miss the cold layer.",
    question: "What is a thermocline?",
    challenge: "Where does temperature fall rapidly with depth?",
    options: ["Thermocline", "Shoreline", "Surface layer"],
    correct: 0,
    keywords: /thermocline|थर्मोक्लाइन|तापमान/i,
    term: "thermocline",
  },
  {
    title: "Reading the shoreline",
    text: "A dark band on a pale rock can mark an earlier water level. Compare it with the current shoreline and note the distance between the two. Repeat the observation from the same point after snowmelt. For a simple clarity measurement, lower a black and white Secchi disk into the lake. Record the depth at which the disk disappears from view. Use the same observation point and similar lighting for each reading. Keep a log of dates, depths and weather.",
    question: "How is water clarity measured?",
    challenge: "Which instrument measures water clarity?",
    options: ["Thermometer", "Rain gauge", "Secchi disk"],
    correct: 2,
    keywords: /clarity|secchi|transparen|पारदर्शिता|सेकी/i,
    term: "clarity",
  },
];
const pages = guide.map(({ text }, i) => ({
  page: i + 1,
  chunk_id: "guide-" + (i + 1),
  text_snippet: text,
  filename: "Alpine Lakes.pdf",
}));
export function findEvidence(query: string) {
  const q = query.trim();
  if (!q) return [];
  const key = guide.find((row) => row.keywords.test(q))?.term;
  const term = key || (/नील|neel|blue/i.test(q) ? "blue" : q);
  const matches = search(pages, term);
  return matches.citations.map((p, i) => {
    const page = p.page - 1;
    const sentence = matches.answer.split("\n\n")[i].replace(/ \[page .+$/, "");
    const next = p.text_snippet
      .slice(p.text_snippet.indexOf(sentence) + sentence.length)
      .trim()
      .split(/(?<=\.) /)[0];
    const quote =
      sentence +
      ((term === "clarity" || term === "blue") && next ? " " + next : "");
    return { page, quote };
  });
}
