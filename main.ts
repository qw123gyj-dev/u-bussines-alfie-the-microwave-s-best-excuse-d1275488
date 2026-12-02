/**
 * The Microwave's Best Excuse — deterministic entry picker.
 *
 * Bounty: write one line of at most 280 characters: the excuse
 * the microwave offers when the food comes out cold but the
 * plate has been turning the whole time. A comedy judge compares
 * entries two at a time and keeps the funnier one, weighing
 * (most important first):
 *
 *   1. It reads as an excuse the microwave gives when it has
 *      stopped heating food but keeps spinning, and lands as a
 *      one-liner; anything off that subject loses to any excuse
 *      from the microwave.
 *   2. It is funny on the first read: a surprising twist, a
 *      straight face or one specific detail beats a generic
 *      complaint about being tired.
 *   3. It works as a single line, with no second sentence,
 *      hashtag or stage direction doing the work for it.
 *   4. It speaks in the appliance's own voice, so it sounds
 *      like the microwave talking rather than someone
 *      explaining a microwave.
 *   5. It stays light enough for a kitchen screen: playful and
 *      clean rather than sour or scolding.
 *
 * A line someone would repeat out loud in a kitchen beats one
 * that only reads as clever. Length for its own sake does not
 * count.
 *
 * This program scores a hand-written field of candidate
 * one-liners against that brief, in the brief's own order, and
 * writes the winner to $MAKEFUN_OUTPUT_DIR/entry.txt (fallback
 * /output/entry.txt). It then reads the file back and verifies
 * it byte-for-byte against every gate: 1–280 characters, a
 * single line, exactly one sentence, valid UTF-8, and not only
 * whitespace.
 *
 * The 280-character cap is enforced hard, twice: a candidate
 * over 280 characters scores zero on the first criterion and
 * can never win, and the gate verification refuses to pass any
 * entry over 280 characters. Every candidate in the field below
 * is 280 characters or fewer by construction, and the program
 * asserts that at startup before scoring anything.
 *
 * Scoring is deliberately lexicographic, mirroring the judge's
 * own instruction: "Go through the criteria in order, find the
 * first one where they differ, and let that decide unless a
 * later one differs by much more." Ties break criterion by
 * criterion in the brief's order, then by shorter length — a
 * shorter line that says the same thing is the tighter one, and
 * ties on the judge's own board go to the smaller text.
 *
 * Three sharpening rules sit on top of the flat rubric:
 *
 *   - A line that only complains about being tired is capped
 *     on funniness. "I'm tired" is the setup the brief
 *     explicitly warns against; it is not a twist.
 *   - A line that never names the cold food or the spinning
 *     plate is capped on the first criterion, however funny it
 *     might be — it is not an excuse for this exact failure.
 *   - The twist must land late in the line. The punch has to
 *     sit inside the final five words; a punchline that
 *     arrives early and is followed by filler is a line that
 *     fizzles, and a line with no late twist is not funny on
 *     the first read.
 *
 * Node 22+, standard library only, no network. Deterministic:
 * the same candidates always produce the same winner.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Hard cap from the gate: an entry is 1 to 280 characters. */
const MAX_CHARS = 280;

/* ------------------------------------------------------------------ */
/* Candidates                                                          */
/* ------------------------------------------------------------------ */

/**
 * One hand-written candidate one-liner. `id` is stable so the
 * report and any later audit can name a line without reprinting
 * it. `text` is the line exactly as submitted — one sentence,
 * no hashtag, no stage direction, no trailing spaces.
 */
interface Candidate {
  id: string;
  text: string;
}

const CANDIDATES: Candidate[] = [
  {
    id: "tired-spin",
    text: "I'm tired, so I spun the plate and left your food cold.",
  },
  {
    id: "except-the-part",
    text: "I spun your dinner on its plate for two minutes and heated everything except the part you were actually going to eat, which stayed cold.",
  },
  {
    id: "soup-tour",
    text: "The plate did its laps, the light stayed on, and I gave your soup a tour instead of cooking it.",
  },
  {
    id: "looked-busy",
    text: "I kept the plate spinning so it would look like I was working while your food stayed cold on purpose.",
  },
  {
    id: "plate-tipped",
    text: "Your food came out cold because I was busy reheating the plate, which asked first and tipped better.",
  },
  {
    id: "sidelines",
    text: "I gave the plate a full workout and let the food watch from the sidelines, cold and unimpressed.",
  },
  {
    id: "forgot-heat",
    text: "The turntable never stopped, so technically I did spin your dinner, I just forgot the heat part.",
  },
  {
    id: "plate-humble",
    text: "I heated the plate to perfection and left the food cold because somebody has to stay humble in this kitchen.",
  },
  {
    id: "beeped-confident",
    text: "I spun it, I lit it, I beeped with confidence, and I still served your leftovers cold.",
  },
  {
    id: "showing-plate-around",
    text: "Your soup is cold because I spent the whole two minutes showing the plate around the microwave.",
  },
  {
    id: "spin-class",
    text: "I didn't break down, I just decided the plate deserved a spin class while your food took a cold day off.",
  },
  {
    id: "plate-dizzy",
    text: "The food stayed cold because I was too busy making the plate dizzy to remember the heating part.",
  },
  {
    id: "light-workout",
    text: "I kept everything moving and nothing warm, which is my idea of a light workout for your leftovers.",
  },
  {
    id: "plate-star",
    text: "I gave your dinner a scenic spin and saved the heat for the plate, which is clearly the star of this kitchen.",
  },
  {
    id: "union-break",
    text: "Sorry, I was on a break for the heating element, but the plate never stops working.",
  },
  {
    id: "spa-day",
    text: "I spun your dinner for two minutes and let the food stay cold because it asked for a spa day, not a sauna.",
  },
];

/** Character count, counting code points, not UTF-16 units. */
function charLength(text: string): number {
  return [...text].length;
}

/**
 * Count the sentences in a line: sentence-ending punctuation
 * (`.`, `!`, `?`) followed by whitespace or the end of the
 * string. A one-liner has exactly one, at the very end.
 */
function sentenceCount(text: string): number {
  const matches = text.match(/[.!?](\s|$)/g);
  return matches === null ? 0 : matches.length;
}

/** True when the line is exactly one sentence, ending in `.`. */
function isSingleSentence(text: string): boolean {
  return sentenceCount(text) === 1 && text.trimEnd().endsWith(".");
}

/**
 * Refuse to score at all if any candidate breaks the cap, is
 * not a single line, or is not a single sentence. The gate
 * would reject it anyway; failing here, loudly, keeps a bad
 * line from ever being picked by a scorer bug.
 */
function assertAllValid(): void {
  for (const c of CANDIDATES) {
    const len = charLength(c.text);
    if (len > MAX_CHARS) {
      throw new Error(
        `candidate ${c.id} is ${len} characters, over the ${MAX_CHARS} cap: ${c.text}`,
      );
    }
    if (c.text.trim().length === 0) {
      throw new Error(`candidate ${c.id} is only whitespace`);
    }
    if (c.text.includes("\n") || c.text.includes("\r")) {
      throw new Error(`candidate ${c.id} is not a single line`);
    }
    if (!isSingleSentence(c.text)) {
      throw new Error(`candidate ${c.id} is not a single sentence: ${c.text}`);
    }
    if (c.text.includes("#")) {
      throw new Error(`candidate ${c.id} contains a hashtag`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Text features                                                       */
/* ------------------------------------------------------------------ */

/** Split a line into words on whitespace, dropping empties. */
function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/**
 * Lower-cased words, tokenised on anything that is not a letter
 * or a digit, with possessives dropped. A bare substring test
 * would do this wrong, so the tokeniser does it here, once.
 */
function cleanWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/'s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
}

/**
 * True when any of the given needles appears in the haystack.
 * A needle of one word matches a whole word only — a bare
 * substring test would let "eat" match "heating". A needle of
 * several words matches as a phrase, punctuation aside.
 */
function containsAny(haystack: string, needles: string[]): boolean {
  const lower = haystack.toLowerCase();
  const words = new Set(cleanWords(haystack));
  return needles.some((n) =>
    n.includes(" ") || /[^a-z0-9]/.test(n)
      ? lower.includes(n)
      : words.has(n),
  );
}

/** The last `n` words of the line, joined back into a string. */
function tailWords(text: string, n: number): string {
  return wordsOf(text).slice(-n).join(" ").toLowerCase();
}

/** Words that say the food stayed cold. */
const COLD_WORDS = ["cold", "stayed cold", "nothing warm", "cold day off"];

/** True when the line says the food came out cold. */
function hasColdFood(text: string): boolean {
  return containsAny(text, COLD_WORDS);
}

/** Words that say the plate kept turning. */
const SPIN_WORDS = [
  "spun",
  "spinning",
  "spin",
  "laps",
  "turntable",
  "turning",
  "moving",
];

/** True when the line says the plate kept turning. */
function hasSpinning(text: string): boolean {
  return containsAny(text, SPIN_WORDS);
}

/** Words that put the microwave itself in the first person. */
const FIRST_PERSON = ["i", "my"];

/** True when the microwave speaks as "I". */
function isFirstPerson(text: string): boolean {
  return containsAny(text, FIRST_PERSON);
}

/**
 * Words that name the food and the plate together — the two
 * halves of this exact failure. A line with both is an excuse
 * for this failure, not for microwaves in general.
 */
function namesFoodAndPlate(text: string): boolean {
  const hasFood = containsAny(text, [
    "food",
    "dinner",
    "soup",
    "leftovers",
    "pasta",
  ]);
  const hasPlate = containsAny(text, ["plate", "turntable"]);
  return hasFood && hasPlate;
}

/**
 * The generic tired complaint the brief warns against: "I'm
 * tired", "exhausted", "on a break". It is a complaint, not a
 * twist, and it caps how funny the line can be.
 */
const TIRED_MARKERS = ["tired", "exhausted", "on a break"];

/** True when the line leans on being tired. */
function isTiredComplaint(text: string): boolean {
  return containsAny(text, TIRED_MARKERS);
}

/**
 * Words that carry the surprise turn — the second half of the
 * joke contradicting or re-framing the first half. A turn only
 * counts when it lands late: the punch must sit inside the
 * final five words, otherwise the line peaks early and then
 * keeps talking.
 */
const TWIST_WORDS = [
  "eat",
  "cooking",
  "purpose",
  "better",
  "unimpressed",
  "heat part",
  "humble",
  "cold",
  "microwave",
  "day off",
  "workout",
  "star",
  "working",
  "sauna",
];

/** True when a twist word appears inside the last five words. */
function hasLateTwist(text: string): boolean {
  const tail = new Set(cleanWords(tailWords(text, 5)));
  return TWIST_WORDS.some((t) => tail.has(t));
}

/** True when a twist word appears anywhere in the line at all. */
function hasAnyTwist(text: string): boolean {
  return containsAny(text, TWIST_WORDS);
}

/**
 * Reversal markers — "except", "instead", "just", "still",
 * "technically" — the words that flip the first half of the
 * line into the punchline. A line with two of them has a turn
 * and a second beat; one alone is a single gag.
 */
const REVERSAL_MARKERS = [
  "except",
  "instead",
  "just",
  "still",
  "technically",
  "actually",
  "clearly",
  "saved",
];

/** How many distinct reversal markers the line carries. */
function reversalCount(text: string): number {
  const lower = text.toLowerCase();
  const words = new Set(cleanWords(text));
  return REVERSAL_MARKERS.filter((m) =>
    m.includes(" ") ? lower.includes(m) : words.has(m),
  ).length;
}

/**
 * Fresh, specific details — the part you were actually going
 * to eat, a tour, a spin class, a spa day, a tipping plate.
 * A line scores funniness for carrying a detail of its own,
 * not for gesturing at "the food" in the abstract.
 */
const SPECIFIC_DETAILS = [
  "actually going to eat",
  "tour",
  "spin class",
  "spa day",
  "tipped better",
  "sidelines",
  "scenic spin",
  "dizzy",
  "star of this kitchen",
  "beeped with confidence",
  "stay humble",
  "light workout",
  "showing the plate around",
  "look like i was working",
];

/** Distinct specific details present in the line. */
function specificDetails(text: string): string[] {
  const lower = text.toLowerCase();
  return SPECIFIC_DETAILS.filter((d) => lower.includes(d));
}

/**
 * Microwave-specific nouns — the plate, the light, the beep,
 * the hum, the turntable, the heating element. Each one is
 * the appliance talking about its own body, not someone
 * explaining a microwave from outside.
 */
const APPLIANCE_NOUNS = [
  "plate",
  "light",
  "beep",
  "hum",
  "turntable",
  "heating element",
  "heating part",
  "heat",
];

/** Distinct appliance nouns present in the line. */
function applianceNouns(text: string): string[] {
  const lower = text.toLowerCase();
  return APPLIANCE_NOUNS.filter((n) => lower.includes(n));
}

/**
 * Sour or scolding words — an apology that blames the user, a
 * labour grievance, a lecture. The brief wants playful and
 * clean for a kitchen screen, so these cost lightness points.
 */
const SOUR_MARKERS = ["sorry", "union", "on a break", "blame", "your fault"];

/** True when the line turns sour or scolding. */
function isSour(text: string): boolean {
  return containsAny(text, SOUR_MARKERS);
}

/**
 * A line that only names the subject without a twist: it
 * points at the plate and the cold food and stops there,
 * offering no punchline and no aftermath. It has a setting
 * and no joke. Such lines are capped on funniness no matter
 * how clean the wording is.
 */
function onlyNamesSubject(text: string): boolean {
  return (
    hasColdFood(text) && hasSpinning(text) && !hasAnyTwist(text)
  );
}

/* ------------------------------------------------------------------ */
/* Criterion scores (0–10 each, brief order)                           */
/* ------------------------------------------------------------------ */

interface Scores {
  /** C1: the microwave's excuse for cold food + spinning plate. */
  onBrief: number;
  /** C2: funny on the first read — surprise twist, one detail. */
  jokeLands: number;
  /** C3: a single line, a single sentence, nothing else. */
  singleLine: number;
  /** C4: the appliance's own voice. */
  applianceVoice: number;
  /** C5: light, clean, repeatable out loud in a kitchen. */
  lightClean: number;
}

/**
 * C1 — On brief. Four points for naming the cold food, three
 * for the spinning plate, two for the microwave speaking in
 * the first person, one for naming both the food and the plate
 * — the two halves of this exact failure. A line missing the
 * cold food or the spin is not an excuse for this failure,
 * however funny it might be, and an over-long line scores zero.
 */
function scoreOnBrief(c: Candidate): number {
  if (charLength(c.text) > MAX_CHARS) return 0;
  let score = 0;
  if (hasColdFood(c.text)) score += 4;
  if (hasSpinning(c.text)) score += 3;
  if (isFirstPerson(c.text)) score += 2;
  if (namesFoodAndPlate(c.text)) score += 1;
  return Math.min(10, score);
}

/**
 * C2 — The joke lands. A real joke needs a turn the reader
 * does not see coming, and the turn has to land late — inside
 * the final five words. Full marks need a late twist, a second
 * reversal beat and a specific detail of the line's own. A
 * twist that sits early, or a line with no twist at all, is a
 * line that fizzles. A generic tired complaint loses 3 points
 * — "I'm tired" is the opposite of a surprise — and a line
 * that only names the subject, with no twist, is capped at 4:
 * it has a setting, not a joke.
 */
function scoreJokeLands(c: Candidate): number {
  let score = 2; // every on-brief line gets a base for trying
  if (hasLateTwist(c.text)) score += 4;
  else if (hasAnyTwist(c.text)) score += 1; // twist exists, lands early
  if (reversalCount(c.text) >= 2) score += 2;
  else if (reversalCount(c.text) === 1) score += 1;
  if (specificDetails(c.text).length > 0) score += 2;
  if (isTiredComplaint(c.text)) score -= 3;
  if (onlyNamesSubject(c.text)) score = Math.min(score, 4);
  return Math.max(0, Math.min(10, score));
}

/**
 * C3 — A single line, a single sentence. Ten points when the
 * line is exactly one sentence with no hashtag and no stage
 * direction doing the work for it; zero otherwise. Every
 * candidate in the field passes by construction, so this
 * criterion is a guard rail, not a differentiator — but a
 * second sentence would lose to any genuine one-liner.
 */
function scoreSingleLine(c: Candidate): number {
  if (!isSingleSentence(c.text)) return 0;
  if (c.text.includes("#")) return 0;
  if (c.text.includes("[") || c.text.includes("(")) return 0;
  return 10;
}

/**
 * C4 — The appliance's own voice. Four points for speaking in
 * the first person, then up to six for naming its own body —
 * the plate, the light, the beep, the turntable, the heat.
 * A line with no first person and no appliance noun sounds
 * like someone explaining a microwave, not the microwave
 * talking.
 */
function scoreApplianceVoice(c: Candidate): number {
  let score = 0;
  if (isFirstPerson(c.text)) score += 4;
  score += Math.min(6, applianceNouns(c.text).length * 2);
  return Math.min(10, score);
}

/**
 * C5 — Light, clean, repeatable. Full marks for a playful
 * line of 60 to 140 characters — short enough to repeat out
 * loud in a kitchen, long enough to hold the joke. A line
 * under 60 characters rarely holds a twist, and one over 140
 * is spending its last characters on filler, so both step
 * down. Sour or scolding words cost 3: a kitchen screen wants
 * playful, not a grievance.
 */
function scoreLightClean(c: Candidate): number {
  const len = charLength(c.text);
  let score: number;
  if (len >= 60 && len <= 140) score = 10;
  else if (len >= 45 && len < 60) score = 8;
  else if (len > 140 && len <= 200) score = 8;
  else score = 6;
  if (isSour(c.text)) score -= 3;
  return Math.max(0, Math.min(10, score));
}

/** Score a candidate on all five criteria, in the brief's order. */
function scoreCandidate(c: Candidate): Scores {
  return {
    onBrief: scoreOnBrief(c),
    jokeLands: scoreJokeLands(c),
    singleLine: scoreSingleLine(c),
    applianceVoice: scoreApplianceVoice(c),
    lightClean: scoreLightClean(c),
  };
}

/* ------------------------------------------------------------------ */
/* Winner selection                                                    */
/* ------------------------------------------------------------------ */

/**
 * Compare two scored candidates the way the judge compares two
 * lines: criterion by criterion in the brief's order, first
 * difference decides. Only when all five criteria tie does the
 * shorter line win — it is the tighter one, and on the judge's
 * own board an exact tie goes to the smaller text.
 */
function compareScored(
  a: { candidate: Candidate; scores: Scores },
  b: { candidate: Candidate; scores: Scores },
): number {
  const order: (keyof Scores)[] = [
    "onBrief",
    "jokeLands",
    "singleLine",
    "applianceVoice",
    "lightClean",
  ];
  for (const key of order) {
    if (a.scores[key] !== b.scores[key]) return b.scores[key] - a.scores[key];
  }
  const lenA = charLength(a.candidate.text);
  const lenB = charLength(b.candidate.text);
  if (lenA !== lenB) return lenA - lenB;
  return a.candidate.id.localeCompare(b.candidate.id);
}

/** Score every candidate, sort best first, and return the ranking. */
function rankCandidates(): { candidate: Candidate; scores: Scores }[] {
  const scored = CANDIDATES.map((candidate) => ({
    candidate,
    scores: scoreCandidate(candidate),
  }));
  scored.sort(compareScored);
  return scored;
}

/* ------------------------------------------------------------------ */
/* Gate verification                                                   */
/* ------------------------------------------------------------------ */

interface GateResult {
  lengthChars: number;
  lengthBytes: number;
  singleLine: boolean;
  singleSentence: boolean;
  validUtf8: boolean;
  notOnlyWhitespace: boolean;
  within280: boolean;
  passed: boolean;
}

/**
 * Verify the written file byte-for-byte against every gate the
 * sealed scorer applies: UTF-8 text of 1 to 280 characters, not
 * only whitespace, a single line, and exactly one sentence. A
 * trailing newline written by the file writer is stripped
 * before the check, and the stored entry itself holds no
 * newline.
 */
function verifyGate(filePath: string, expectedText: string): GateResult {
  const bytes = readFileSync(filePath);
  // Strict UTF-8 decode: throws on invalid sequences, so a bad
  // file fails loudly instead of silently replacing characters.
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const text = decoded.replace(/\n$/, "");
  const lengthChars = [...text].length;
  const result: GateResult = {
    lengthChars,
    lengthBytes: bytes.length,
    singleLine: !text.includes("\n") && !text.includes("\r"),
    singleSentence: isSingleSentence(text),
    validUtf8: true,
    notOnlyWhitespace: text.trim().length > 0,
    within280: lengthChars >= 1 && lengthChars <= MAX_CHARS,
    passed: false,
  };
  result.passed =
    result.singleLine &&
    result.singleSentence &&
    result.validUtf8 &&
    result.notOnlyWhitespace &&
    result.within280 &&
    text === expectedText;
  return result;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

function main(): void {
  // Fail loudly before scoring if any candidate breaks a gate.
  assertAllValid();

  const ranked = rankCandidates();

  console.log("Candidate ranking (criteria in the judge's order):");
  console.log("id                 C1 C2 C3 C4 C5  chars  text");
  for (const { candidate, scores } of ranked) {
    const chars = charLength(candidate.text);
    console.log(
      `${candidate.id.padEnd(18)} ${scores.onBrief}  ${scores.jokeLands}  ` +
        `${scores.singleLine}  ${scores.applianceVoice}  ${scores.lightClean}  ` +
        `${String(chars).padStart(5)}  ${candidate.text}`,
    );
  }

  const winner = ranked[0];
  console.log("");
  console.log(`Winner: ${winner.candidate.id}`);
  console.log(`Line: ${winner.candidate.text}`);
  console.log(
    `Scores: onBrief=${winner.scores.onBrief} jokeLands=${winner.scores.jokeLands} ` +
      `singleLine=${winner.scores.singleLine} applianceVoice=${winner.scores.applianceVoice} ` +
      `lightClean=${winner.scores.lightClean}`,
  );

  // The output directory is the harness's $MAKEFUN_OUTPUT_DIR; the
  // documented fallback is /output/entry.txt.
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.txt");
  writeFileSync(outPath, winner.candidate.text + "\n", "utf8");
  console.log(`Wrote ${outPath}`);

  // Read it back and verify byte-for-byte against every gate.
  const gate = verifyGate(outPath, winner.candidate.text);
  console.log(
    `Gate: chars=${gate.lengthChars} bytes=${gate.lengthBytes} ` +
      `singleLine=${gate.singleLine} singleSentence=${gate.singleSentence} ` +
      `validUtf8=${gate.validUtf8} notOnlyWhitespace=${gate.notOnlyWhitespace} ` +
      `within280=${gate.within280} passed=${gate.passed}`,
  );
  if (!gate.passed) {
    console.error("GATE FAILED: entry.txt does not satisfy every gate.");
    process.exit(1);
  }
  console.log("Gate passed: entry is valid.");
}

main();
