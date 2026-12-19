/*! Adapted from good-rag 0.4.2, Copyright (c) 2026 Jean Chen. MIT, see LICENSE.good-rag. */
import { solve, type Options, type Piece } from "./solver";

type Hyphenator = (word: string, minSide: number) => number[];
interface Run {
    node: Text | Element;
    start: number;
    end: number;
}

// Preserve inline elements and event handlers. An object occupies one position in
// the measurement string, regardless of how many text nodes its markup contains.
function collect(el: HTMLElement) {
    const runs: Run[] = [];
    let text = "";
    function visit(parent: Element) {
        parent.childNodes.forEach((node) => {
            const start = text.length;
            if (node instanceof Text) text += node.data;
            else if (node instanceof Element) {
                const fixedLink = node.matches("a") && getComputedStyle(node).whiteSpace === "nowrap";
                if (!fixedLink && !node.matches(".katex, code")) return visit(node);
                text += "\ufffc";
            } else return;
            if (text.length > start) runs.push({ node, start, end: text.length });
        });
    }
    visit(el);
    return { runs, text };
}

function measure(el: HTMLElement, runs: Run[], text: string, hyphenate?: Hyphenator) {
    const range = document.createRange();
    const pieces: Piece[] = [];
    let cursor = 0;
    const previous = el.style.whiteSpace;
    el.style.whiteSpace = "nowrap";
    const dash = document.createTextNode("-");
    if (hyphenate) el.append(dash);
    try {
        range.selectNodeContents(dash);
        const hyphenWidth = hyphenate ? range.getBoundingClientRect().width : 0;
        for (const match of text.matchAll(/[^ \t\r\n\f]+/g)) {
            const word = match[0];
            const core = hyphenate && /^([^a-zA-Z]*)([A-Za-z][a-z]{7,})([^a-zA-Z]*)$/.exec(word);
            const cuts = core && hyphenate ? hyphenate(core[2].toLowerCase(), 3).map((n) => n + core[1].length) : [];
            for (const join of word.matchAll(/[A-Za-z]-(?=[A-Za-z])/g)) cuts.push(join.index + 2);
            let start = match.index;
            for (const cut of [...cuts, word.length]) {
                const end = match.index + cut;
                while (runs[cursor].end <= start) cursor++;
                const first = runs[cursor];
                if (first.node instanceof Text) range.setStart(first.node, start - first.start);
                else range.setStartBefore(first.node);
                while (runs[cursor].end < end) cursor++;
                const last = runs[cursor];
                if (last.node instanceof Text) range.setEnd(last.node, end - last.start);
                else range.setEndAfter(last.node);
                const { left, right } = range.getBoundingClientRect();
                pieces.push({
                    word,
                    start,
                    end,
                    left,
                    right,
                    letters: text.slice(start, end).replaceAll("\ufffc", "").length,
                    fixedLink: first.node instanceof HTMLAnchorElement && !/[^\ufffc\s]/.test(word),
                    compound: cut < word.length && word[cut - 1] === "-",
                    hyphen: cut < word.length && word[cut - 1] !== "-",
                });
                start = end;
            }
        }
        return { pieces, hyphenWidth };
    } finally {
        dash.remove();
        el.style.whiteSpace = previous;
    }
}

export function compose(el: HTMLElement, options: Options, hyphenate?: Hyphenator) {
    const css = getComputedStyle(el);
    const width = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const em = parseFloat(css.fontSize);
    const indent = parseFloat(css.textIndent) || 0;
    const { runs, text } = collect(el);
    const { pieces, hyphenWidth } = measure(el, runs, text, hyphenate);
    const lines = solve(pieces, width, em, indent, hyphenWidth, options);
    if (!lines.length) return;

    const edits: { node: Text; replacements: ChildNode[] }[] = [];
    let i = 0;
    for (const { node, start, end } of runs) {
        if (!(node instanceof Text)) continue;
        const fragment = document.createDocumentFragment();
        const style = getComputedStyle(node.parentElement!);
        const tracking = parseFloat(style.letterSpacing) || 0;
        const spacing = parseFloat(style.wordSpacing) || 0;
        let pos = start;
        while (pos < end) {
            const line = lines[i];
            if (i + 1 < lines.length && line.end <= pos) {
                if (line.hyphen) {
                    const hy = document.createElement("span");
                    hy.className = "ar-hy";
                    hy.setAttribute("aria-hidden", "true");
                    fragment.append(hy);
                }
                const br = document.createElement("br");
                br.className = "ar-br";
                fragment.append(br);
                i++;
                continue;
            }
            let until = i + 1 === lines.length ? end : Math.min(end, line.end);
            let letter = tracking + line.letter;
            let word = spacing + line.word;
            for (const [from, to, value, kind] of options.hand ?? []) {
                if (pos < from) until = Math.min(until, from);
                else if (pos < to) {
                    until = Math.min(until, to);
                    if (kind === "w") word += value * em * 0.0025;
                    else letter += (value * em) / 1000;
                }
            }
            const span = document.createElement("span");
            span.className = "ar-fit";
            span.style.letterSpacing = letter + "px";
            span.style.wordSpacing = word + "px";
            span.textContent = text.slice(pos, until);
            fragment.append(span);
            pos = until;
        }
        edits.push({ node, replacements: Array.from(fragment.childNodes) });
    }

    for (const { node, replacements } of edits) node.replaceWith(...replacements);
    return () => {
        for (const { node, replacements } of edits) {
            replacements[0].before(node);
            replacements.forEach((child) => child.remove());
        }
    };
}
