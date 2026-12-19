import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
    createTypoConfig,
    getGridItemStyle,
    imageRows,
    serializeGridStyle,
    SITE_TYPO_PRESET_CONFIG,
} from "../dist/core.js";
import { rehypeTypoClasses } from "../dist/rehype.js";

test("reading, display and small roles follow one scale", () => {
    for (const input of [SITE_TYPO_PRESET_CONFIG, { baseSize: 15, r: 1.2 }, { baseSize: 17.25, r: 1.32 }]) {
        const { baseSize: s, r } = input;
        const { vars, baselineGrid: row } = createTypoConfig(input);
        assert.equal(row, s * r ** 2);
        assert.equal(vars["--typo-prose-size"], s * Math.sqrt(r) + "px");
        assert.equal(vars["--typo-poster-size"], s * r ** 12 + "px");
        assert.equal(vars["--typo-display-size-mobile"], s * (r ** 0.75) ** 7 + "px");
        for (const role of ["small", "micro"]) {
            const leading = parseFloat(vars[`--typo-${role}-leading`]);
            const ideal = parseFloat(vars[`--typo-${role}-size`]) * r;
            assert.ok(leading >= ideal - 1e-8 && leading < ideal + row / 8);
        }
    }
    for (const [baseSize, r] of [
        [0, 1.25],
        [16, 1],
        [NaN, 1.2],
        [16, Infinity],
    ]) {
        assert.throws(() => createTypoConfig({ baseSize, r }), RangeError);
    }
});

test("responsive placement retains the other axis and static span", () => {
    const style = getGridItemStyle({ columnStart: { base: 1, md: 3 }, columnSpan: 2, rowStart: 2 });
    assert.equal(style["--brockmann-grid-column-md"], "3 / span 2");
    assert.equal(style["--brockmann-grid-row-base"], "2");
    assert.equal(serializeGridStyle({ gridColumn: "1 / -1", "--tracks": 3 }), "grid-column: 1 / -1; --tracks: 3");
});

test("image frames maximize retained area, including very short images", () => {
    for (const row of [25, 21.6]) {
        for (let height = 1; height < 800; height += 3) {
            const retention = (n) => Math.min((n * row) / height, height / (n * row));
            const selected = imageRows(height, row);
            assert.ok(selected >= 1 && Number.isInteger(selected));
            for (let n = 1; n <= 40; n++) assert.ok(retention(selected) >= retention(n));
        }
    }
    assert.throws(() => imageRows(100, 0), RangeError);
});

test("rehype wraps a table once and preserves existing classes", () => {
    const table = { type: "element", tagName: "table", properties: { className: ["prices"] }, children: [] };
    const tree = { type: "root", children: [table] };
    const apply = rehypeTypoClasses();
    apply(tree);
    apply(tree);
    assert.equal(tree.children[0].children[0], table);
    assert.deepEqual(table.properties.className, ["prices", "typo-table"]);
});

test("distribution has complete entry points, CSS and upstream notices", async () => {
    const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
    const manifest = JSON.parse(read("../dist/package.json"));
    assert.deepEqual(
        Object.keys(manifest.exports).sort(),
        Object.keys(JSON.parse(read("../package.json")).exports).sort()
    );
    for (const entry of Object.values(manifest.exports)) {
        if (typeof entry === "string") {
            const css = read("../dist/" + entry);
            if (!/tailwind|spacing/.test(entry)) assert.doesNotMatch(css, /@(?:apply|utility|font-face)/);
        } else {
            assert.ok(read("../dist/" + entry.types));
            assert.ok(await import("../dist/" + entry.import));
        }
    }
    assert.equal(read("../dist/LICENSE.good-rag"), read("../src/vendor/good-rag/LICENSE"));
    assert.match(read("../dist/LICENSE.good-rag"), /Jean Chen[\s\S]*Gerard D.C. Kuiken/);
});

test("server paint scripts arrive as static browser code", async () => {
    const { displayScript, bodyScript, headScript } = await import("../dist/paint.js");
    for (const source of [displayScript, bodyScript, headScript]) assert.doesNotMatch(source, /<\/script/i);
    const document = { querySelectorAll: () => [] };
    Function("document", displayScript)(document);
});
