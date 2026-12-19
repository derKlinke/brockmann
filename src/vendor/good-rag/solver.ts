/*! Adapted from good-rag 0.4.2, Copyright (c) 2026 Jean Chen. MIT, see LICENSE.good-rag. */
// words after which a break splits a phrase
const strongAfter = " a an the this these those every each no mr mrs ms dr st mt vs p pp no. fig ";
const prepAfter =
    " my your his her its our their of to in on at by for with from into onto upon about over under than via per like ";
const mediumAfter =
    " and or but nor as if so i we you he she it they is am are was were be been not very more most such ";

const clean = function (w: string) {
    // lower-case, strip surrounding quotes and brackets
    let s = w.toLowerCase();
    s = s.replace(/^[\(\[\"\'\u2018\u201C]+/, "");
    s = s.replace(/[\)\]\"\'\u2019\u201D]+$/, "");
    return s;
};

const isNumber = function (w: string) {
    return /^[\(\$\u00A3\u20AC]?[0-9][0-9.,:\/%]*$/.test(w);
};
const isCap = function (w: string) {
    return /^[\"\'\u2018\u201C\(]?[A-Z]/.test(w);
};
const endsSentence = function (w: string) {
    return /[.!?][\"\'\u2019\u201D\)]?$/.test(w);
};
const endsClause = function (w: string) {
    return /[,;:][\"\'\u2019\u201D\)]?$/.test(w);
};
const isDash = function (w: string) {
    return /^[\u2013\u2014\-]/.test(w);
};

// penalty for breaking the line after token i (between words[i] and words[i+1])
function breakPenalty(words: string[], i: number) {
    const w = words[i],
        nx = words[i + 1];
    if (nx === undefined) return 0;
    const c = clean(w);
    const hasPunct = /[,;:.!?]$/.test(c);
    if (isDash(nx)) return 24; // never start a line with a dash
    if (!hasPunct && strongAfter.indexOf(" " + c + " ") >= 0) return 24;
    if (/^(mr|mrs|ms|dr|st|mt|no|p|pp|fig)\.$/.test(c)) return 24;
    if (isNumber(w) && !hasPunct) return 24; // "12 pt", "1839 painting"
    if (w.length === 1 && /[A-Za-z&]/.test(w)) return 24; // any lone letter / ampersand
    if (!hasPunct && prepAfter.indexOf(" " + c + " ") >= 0) return 5;
    if (!hasPunct && mediumAfter.indexOf(" " + c + " ") >= 0) return 1;
    if (endsSentence(w)) return -1;
    if (endsClause(w)) return -0.5;
    if (i > 0 && isCap(w) && isCap(nx) && !endsSentence(words[i - 1])) return 4;
    return 0;
}

export interface Piece {
    word: string;
    start: number;
    end: number;
    left: number;
    right: number;
    letters: number;
    fixedLink?: boolean;
    // A break after an existing hyphen needs neither a space nor an inserted dash.
    compound?: boolean;
    hyphen: boolean;
}

interface Line {
    end: number;
    letter: number;
    word: number;
    hyphen: boolean;
}

interface Path extends Line {
    cost: number;
    adjustment: number;
    previous?: Path;
}

export interface Options {
    level?: "natural" | "meticulous";
    track?: number;
    space?: number;
    softBreaks?: boolean;
    hyph?: boolean;
    breaks?: number[];
    hand?: Array<[number, number, number, "w"?]>;
}

// Good Rag's even() recurrence, with one edge shared by every paragraph.
// Keep one best predecessor per candidate line since spacing jumps depend on the previous line.
export function solve(
    pieces: Piece[],
    width: number,
    em: number,
    indent: number,
    hyphenWidth: number,
    options: Options
): Line[] {
    const n = pieces.length;
    const limit = options.level === "natural" ? 10 : 20;
    const track = (Math.max(0, Math.min(30, options.track ?? limit)) * em) / 1000;
    const space = Math.max(0, Math.min(25, options.space ?? limit)) / 100;
    const words = pieces.map((p) => p.word);
    const penalties = pieces.map((p, i) => (p.hyphen ? 28 : breakPenalty(words, i)));
    // Keep at least one word of the entry with trailing source and return links.
    let lastText = n - 1;
    while (lastText >= 0 && pieces[lastText].fixedLink) lastText--;
    const edge = width - 1.5;
    const at: Path[][] = Array.from({ length: n + 1 }, () => []);
    at[0].push({ end: 0, letter: 0, word: 0, hyphen: false, cost: 0, adjustment: 0 });

    for (let a = 0; a < n; a++) {
        if (!at[a].length) continue;
        const room = edge - (a === 0 ? indent : 0);
        let letters = 0,
            gaps = 0,
            spaces = 0;
        for (let b = a; b < n; b++) {
            const piece = pieces[b];
            if (b > a && !pieces[b - 1].hyphen && !pieces[b - 1].compound) {
                gaps++;
                spaces += Math.max(0, piece.left - pieces[b - 1].right);
            }
            letters += piece.letters;
            const last = b === n - 1;
            const hard = !last && options.breaks?.includes(pieces[b + 1].start);
            const length = piece.right - pieces[a].left + (piece.hyphen ? hyphenWidth : 0);
            const capacity = (letters + gaps) * track + spaces * space;
            const remaining = room - length;
            if (remaining < -capacity) {
                if (piece.hyphen) continue;
                break;
            }
            if (!last && !hard && options.softBreaks === false && pieces[b + 1].right - pieces[a].left <= room)
                continue;

            // Spend only the spacing actually available. Leave a small, varying rag and never open the last line.
            const adjustment =
                capacity === 0
                    ? 0
                    : remaining < 0
                      ? remaining / capacity
                      : last || hard
                        ? 0
                        : Math.min(1, (0.93 * remaining) / capacity);
            const short = last || hard ? 0 : (Math.max(0, remaining - adjustment * capacity) / width) * 100;
            const cost =
                short ** 2 +
                8 * Math.max(0, short - 3) ** 2 +
                4 * adjustment ** 2 +
                (last
                    ? (a > 0 && a === b && !/\S\s+\S/.test(piece.word) ? 9000 : 0) + (length < width / 4 ? 60 : 0)
                    : penalties[b]);

            let previous: Path | undefined;
            let best = Infinity;
            for (const prior of at[a]) {
                if (prior.hyphen && piece.hyphen) continue;
                const jump = !a || last ? 0 : adjustment - prior.adjustment;
                const total = prior.cost + cost + 4 * jump ** 2;
                if (total < best) {
                    best = total;
                    previous = prior;
                }
            }
            if (previous)
                at[b + 1].push({
                    cost: best,
                    previous,
                    adjustment,
                    end: piece.end,
                    hyphen: piece.hyphen,
                    letter: adjustment * track,
                    word: gaps ? (adjustment * spaces * space) / gaps : 0,
                });
            if (hard) break;
        }
    }
    const lines: Line[] = [];
    // Prefer a final line containing copy whenever there is a feasible path.
    // On small screens the controls may need their own line.
    const withText =
        lastText >= 0 && lastText < n - 1
            ? at[n].filter((line) => !line.previous || line.previous.end < pieces[lastText].end)
            : [];
    let wordStart = lastText;
    while (wordStart > 0 && (pieces[wordStart - 1].hyphen || pieces[wordStart - 1].compound)) wordStart--;
    const whole = withText.filter((line) => !line.previous || line.previous.end <= pieces[wordStart].start);
    const endings = whole.length ? whole : withText.length ? withText : at[n];
    let path = endings.reduce<Path | undefined>((best, p) => (!best || p.cost < best.cost ? p : best), undefined);
    while (path?.previous) {
        lines.push({ end: path.end, letter: path.letter, word: path.word, hyphen: path.hyphen });
        path = path.previous;
    }
    return lines.reverse();
}
