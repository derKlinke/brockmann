import assert from "node:assert/strict";
import test from "node:test";
import { solve } from "../src/vendor/good-rag/solver.ts";

function pieces(widths) {
    let x = 0;
    return widths.map((width, i) => {
        const left = x;
        x += width + 5;
        return { word: "sample", left, right: left + width, letters: 6, start: i * 7, end: i * 7 + 6, hyphen: false };
    });
}

test("fits neighboring paragraphs to the same grid edge within spacing limits", () => {
    for (const width of [56, 57, 58, 59, 60, 61]) {
        const words = pieces(Array(26).fill(width));
        const lines = solve(words, 632, 18, 0, 6, {});
        assert.equal(lines.length, 3);
        for (const line of lines.slice(0, -1)) {
            const fitted = width * 10 + 5 * 9 + line.letter * 69 + line.word * 9;
            assert.ok(fitted >= 628 && fitted < 632);
            assert.ok(Math.abs(line.letter) <= 0.36 && Math.abs(line.word) <= 1);
        }
        assert.equal(lines.at(-1).letter, 0);
        assert.equal(lines.at(-1).word, 0);
    }
});

test("keeps an explicit break and never expands the final line", () => {
    const words = pieces([40, 40, 40, 40]);
    const lines = solve(words, 200, 18, 0, 6, { breaks: [words[2].start] });
    assert.deepEqual(
        lines.map((line) => line.end),
        [words[1].end, words[3].end]
    );
    assert.equal(lines[1].letter, 0);
});

test("leaves an oversized inline object to the browser", () => {
    const words = pieces([25, 350, 30]);
    words[1].letters = 0;
    assert.deepEqual(solve(words, 320, 18, 0, 6, {}), []);
});

test("keeps citation copy with trailing source and backlink controls", () => {
    const words = pieces([40, 40, 40, 40, 40, 40, 35, 20]);
    for (const link of words.slice(-2)) {
        link.word = "\ufffc";
        link.letters = 0;
        link.fixedLink = true;
    }
    const lines = solve(words, 140, 16, 0, 5, {});
    assert.equal(lines.length, 3);
    assert.ok(lines[1].end < words[5].end);
});

test("counts the words in a nonbreaking phrase when evaluating a widow", () => {
    const words = pieces([40, 40, 40, 40, 60]);
    words[4].word = "in\u00a0Berlin\u00a0Mitte";
    const lines = solve(words, 180, 18, 0, 5, {});
    assert.equal(lines[0].end, words[3].end);
});

test("prefers a whole word over a hyphenated suffix before source links", () => {
    const words = pieces([50, 40, 35, 25, 45]);
    words[2].hyphen = true;
    words[4].fixedLink = true;
    const lines = solve(words, 145, 16, 0, 5, {});
    assert.equal(lines[0].end, words[1].end);
});
