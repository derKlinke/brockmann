import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
    Grid,
    GridItem,
    Spacer,
    MediumSpace,
    LargeSpace,
    renderTypoPresetVarsCss,
    SITE_TYPO_PRESET_CONFIG,
    SITE_TYPO_PRESET_SELECTOR,
    TypoBody,
    TypoCaption,
    TypoEditorialLink,
    TypoH1,
    TypoLead,
    TypoLinkList,
    TypoLinkListItem,
    TypoListItem,
    TypoMeta,
    TypoRoot,
    createTypoConfig,
    DEFAULT_TYPO_BASE_SIZE,
    ensureGridDebug,
} from "../dist/index.js";
import fs from "node:fs";

function normalizeNumericCss(source) {
    return source
        .replace(/-?\d+(?:\.\d+)?/g, (match) => Number.parseFloat(Number(match).toPrecision(12)).toString())
        .replace(/\s+/g, " ")
        .trim();
}

class MockElement {
    constructor(tagName) {
        this.tagName = tagName.toUpperCase();
        this.id = "";
        this.className = "";
        this.dataset = {};
        this.style = {};
        this.children = [];
        this.parentElement = null;
        this.attributes = new Map();
        this.listeners = new Map();
    }

    append(...nodes) {
        for (const node of nodes) {
            node.parentElement = this;
            this.children.push(node);
        }
    }

    appendChild(node) {
        this.append(node);
        return node;
    }

    replaceChildren(...nodes) {
        this.children = [];
        this.append(...nodes);
    }

    setAttribute(name, value) {
        if (name === "id") {
            this.id = value;
            return;
        }

        if (name === "class") {
            this.className = value;
            return;
        }

        this.attributes.set(name, value);
    }

    getAttribute(name) {
        if (name === "id") return this.id || null;
        if (name === "class") return this.className || null;
        return this.attributes.get(name) ?? null;
    }

    hasAttribute(name) {
        if (name === "id") return this.id.length > 0;
        if (name === "class") return this.className.length > 0;
        return this.attributes.has(name);
    }

    removeAttribute(name) {
        if (name === "id") {
            this.id = "";
            return;
        }

        if (name === "class") {
            this.className = "";
            return;
        }

        this.attributes.delete(name);
    }

    toggleAttribute(name, force) {
        const shouldSet = force ?? !this.hasAttribute(name);
        if (shouldSet) {
            this.setAttribute(name, "");
            return;
        }

        this.removeAttribute(name);
    }

    addEventListener(type, listener) {
        const listeners = this.listeners.get(type) ?? [];
        listeners.push(listener);
        this.listeners.set(type, listeners);
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] ?? null;
    }

    querySelectorAll(selector) {
        const matches = [];

        for (const child of this.children) {
            if (matchesSelector(child, selector)) {
                matches.push(child);
            }

            matches.push(...child.querySelectorAll(selector));
        }

        return matches;
    }
}

class MockDocument {
    constructor() {
        this.body = new MockElement("body");
        this.documentElement = new MockElement("html");
        this.documentElement.append(this.body);
        this.fonts = { ready: { then() {} } };
        this.listeners = new Map();
        this.cookies = new Map();
    }

    createElement(tagName) {
        return new MockElement(tagName);
    }

    getElementById(id) {
        return findById(this.documentElement, id);
    }

    querySelector(selector) {
        return this.documentElement.querySelector(selector);
    }

    querySelectorAll(selector) {
        return this.documentElement.querySelectorAll(selector);
    }

    addEventListener(type, listener) {
        const listeners = this.listeners.get(type) ?? [];
        listeners.push(listener);
        this.listeners.set(type, listeners);
    }

    get cookie() {
        return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
    }

    set cookie(value) {
        const [pair = "", ...parts] = value.split(";").map((part) => part.trim());
        const [name = "", rawValue = ""] = pair.split("=");
        if (!name) return;

        const shouldDelete = parts.some((part) => part === "Max-Age=0");
        if (shouldDelete) {
            this.cookies.delete(name);
            return;
        }

        this.cookies.set(name, rawValue);
    }
}

class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
}

class MockMutationObserver {
    constructor(callback) {
        this.callback = callback;
    }

    observe() {
        this.callback();
    }

    disconnect() {}
}

function matchesSelector(node, selector) {
    if (selector.startsWith("#")) {
        return node.id === selector.slice(1);
    }

    const attributeMatch = selector.match(/^\[(.+?)(?:="(.*)")?\]$/u);
    if (attributeMatch) {
        const [, name, expected] = attributeMatch;
        const value = node.getAttribute(name);
        if (expected == null) return value != null;
        return value === expected;
    }

    return node.tagName.toLowerCase() === selector.toLowerCase();
}

function findById(node, id) {
    if (node.id === id) return node;

    for (const child of node.children) {
        const match = findById(child, id);
        if (match) return match;
    }

    return null;
}

function setupRuntime(cookieValue = "") {
    const document = new MockDocument();
    const toggle = document.createElement("button");
    toggle.setAttribute("data-grid-debug-toggle", "");
    document.body.append(toggle);
    if (cookieValue) {
        document.cookie = cookieValue;
    }

    const rafCalls = [];
    const window = {
        innerWidth: 1280,
        innerHeight: 720,
        scrollY: 0,
        addEventListener() {},
    };

    globalThis.HTMLElement = MockElement;
    globalThis.MutationObserver = MockMutationObserver;
    globalThis.ResizeObserver = MockResizeObserver;
    globalThis.cancelAnimationFrame = () => {};
    globalThis.document = document;
    globalThis.requestAnimationFrame = () => {
        rafCalls.push(1);
        return rafCalls.length;
    };
    globalThis.window = window;
    window.__brockmannGridDebugInit = undefined;
    window.__brockmannGridDebug = undefined;

    return { document, rafCalls, toggle };
}

function cleanupRuntime() {
    delete globalThis.HTMLElement;
    delete globalThis.MutationObserver;
    delete globalThis.ResizeObserver;
    delete globalThis.cancelAnimationFrame;
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.window;
}

test("derives grid gutters from the baseline grid", () => {
    const config = createTypoConfig({ baseSize: 14, r: 1.33 });

    assert.equal(config.vars["--grid-gutter"], `calc(${config.baselineGrid}px * 1)`);
    assert.equal(config.vars["--grid-gutter-wide"], `calc(${config.baselineGrid}px * 1)`);
    assert.equal(config.vars["--typo-heading-text-transform"], "lowercase");
    assert.equal(config.vars["--typo-heading-r-mobile"], `${config.mobileHeadingR}`);
    assert.equal(config.headings[1].size, config.steps[6]);
    assert.equal(config.headings[2].size, config.steps[4]);
    assert.equal(config.headings[6].size, config.steps[0]);
    assert.ok(config.mobileHeadingR > 1);
    assert.ok(config.mobileHeadingR < config.r);
    assert.ok(config.mobileHeadings[1].size < config.headings[1].size);
    assert.equal(config.vars["--typo-heading-1-size-mobile"], `${config.mobileHeadings[1].size}px`);
    assert.equal(config.vars["--typo-step-0"], `${config.steps[0]}px`);
    assert.equal(config.vars["--typo-meta-size"], `${config.metaSize}px`);
    assert.equal(config.vars["--typo-editorial-link-size"], `${config.editorialLinkSize}px`);
});

test("uses 16px as the default Brockmann base size", () => {
    const markup = renderToStaticMarkup(
        React.createElement(TypoRoot, null, React.createElement(TypoH1, null, "title"))
    );

    assert.equal(DEFAULT_TYPO_BASE_SIZE, 16);
    assert.match(markup, /--typo-base-size:16px/);
});

test("renders a lead as a paragraph", () => {
    const markup = renderToStaticMarkup(React.createElement(TypoLead, { id: "intro" }, "Introduction"));

    assert.match(markup, /<p class="typo-body typo-lead" id="intro">Introduction<\/p>/);
});

test("can render a typo root without injecting computed inline vars", () => {
    const markup = renderToStaticMarkup(
        React.createElement(
            TypoRoot,
            { injectVars: false, className: "typo-preset-site" },
            React.createElement(TypoH1, null, "title")
        )
    );

    assert.doesNotMatch(markup, /style="--typo-base-size:/);
    assert.match(markup, /class="typo-root typo-preset-site"/);
});

test("keeps the site preset css generated from Brockmann math", () => {
    const presetSource = fs.readFileSync(new URL("../styles/presets/site.css", import.meta.url), "utf8");
    const computedVars = renderTypoPresetVarsCss({
        selector: SITE_TYPO_PRESET_SELECTOR,
        config: SITE_TYPO_PRESET_CONFIG,
    });

    assert.match(presetSource, /Generated from scripts\/generate-presets\.mjs\. Do not edit this file directly\./);
    assert.ok(normalizeNumericCss(presetSource).includes(normalizeNumericCss(computedVars)));
    assert.match(presetSource, /--typo-body-color:/);
});

test("exposes rag overrides without eagerly registering server-rendered text", () => {
    for (const Component of [TypoBody, TypoLead, TypoH1, TypoCaption, TypoMeta, TypoListItem]) {
        const render = (rag) => renderToStaticMarkup(React.createElement(Component, { rag }, "Original copy"));
        assert.doesNotMatch(render(undefined), /data-good-rag|data-typo-rag/);
        assert.match(render(false), /data-typo-rag="off"/);
        assert.match(render({ hyph: true }), /data-typo-rag="\{&quot;hyph&quot;:true\}"/);
        assert.match(render({ hyph: true }), />Original copy</);
    }
});

test("keeps readable browser-native typography defaults in the shared core stylesheet", () => {
    const coreSource = fs.readFileSync(new URL("../styles/core.css", import.meta.url), "utf8");

    assert.match(coreSource, /\.typo-heading[\s\S]*text-wrap: balance;/);
    assert.match(coreSource, /\.typo-heading[\s\S]*overflow-wrap: normal;/);
    assert.match(
        coreSource,
        /@media \(max-width: 48rem\)[\s\S]*font-size: var\(--typo-heading-size-mobile, var\(--typo-heading-size\)\);/
    );
    assert.match(coreSource, /\.typo-body[\s\S]*text-wrap: pretty;/);
    assert.match(coreSource, /\.typo-body[\s\S]*text-align: start;/);
    assert.match(coreSource, /\.typo-body[\s\S]*overflow-wrap: break-word;/);
    assert.match(coreSource, /\.typo-body[\s\S]*word-break: normal;/);
    assert.match(coreSource, /\.typo-body[\s\S]*line-break: auto;/);
    assert.match(coreSource, /\.typo-body[\s\S]*font-kerning: normal;/);
    assert.match(coreSource, /\.typo-body[\s\S]*font-variant-ligatures: common-ligatures contextual;/);
    assert.match(coreSource, /\.typo-body[\s\S]*letter-spacing: normal;/);
    assert.match(coreSource, /\.typo-body[\s\S]*word-spacing: normal;/);
    assert.doesNotMatch(coreSource, /\.typo-body[\s\S]*text-align: justify;/);
    assert.doesNotMatch(coreSource, /\.typo-body[\s\S]*text-justify:/);
    assert.match(coreSource, /\.typo-body[\s\S]*hyphenate-limit-chars: 5 3 2;/);
    assert.match(coreSource, /\.typo-meta[\s\S]*font-variant-numeric:/);
    assert.match(coreSource, /\.typo-hostile-string[\s\S]*overflow-wrap: anywhere;/);
    assert.match(coreSource, /padding-bottom: var\(--typo-remainder, 0px\);/);
    assert.match(coreSource, /transform: translateY\(var\(--typo-shift,/);
    assert.match(coreSource, /block-size: calc-size\(auto, round\(up, size, var\(--typo-baseline-grid\)\)\);/);
});

test("renders snap-to-grid headings and single-column row-only grids", () => {
    const heading = renderToStaticMarkup(React.createElement(TypoH1, { snapToGridBottom: true }, "title"));
    const grid = renderToStaticMarkup(
        React.createElement(Grid, { rowsOnly: true }, React.createElement(GridItem, { columnSpan: "full" }, "content"))
    );

    assert.match(heading, /typo-heading-snap-grid-bottom/);
    assert.match(grid, /--brockmann-grid-columns-md:1/);
    assert.match(grid, /data-brockmann-grid-rows-only/);
});

test("renders generic meta and editorial link primitives", () => {
    const caption = renderToStaticMarkup(React.createElement(TypoCaption, { as: "span" }, "caption"));
    const meta = renderToStaticMarkup(React.createElement(TypoMeta, { as: "span", className: "eyebrow" }, "label"));
    const link = renderToStaticMarkup(
        React.createElement(TypoEditorialLink, { href: "/notes", active: true, className: "nav-link" }, "notes")
    );

    assert.match(caption, /class="typo-caption"/);
    assert.match(meta, /typo-caption/);
    assert.match(meta, /typo-meta/);
    assert.match(meta, /eyebrow/);
    assert.match(link, /class="typo-editorial-link typo-editorial-link-active nav-link"/);
    assert.match(link, /data-active="true"/);
});

test("renders link-list primitives with indicator and active state", () => {
    const list = renderToStaticMarkup(
        React.createElement(
            TypoLinkList,
            { className: "resource-list" },
            React.createElement(
                TypoLinkListItem,
                {
                    href: "/notes",
                    active: true,
                    indicator: "[->]",
                    itemClassName: "resource-item",
                    contentClassName: "resource-copy",
                    indicatorClassName: "resource-indicator",
                    className: "resource-link",
                },
                "notes"
            )
        )
    );

    assert.match(list, /class="typo-link-list resource-list"/);
    assert.match(list, /class="typo-link-list-item resource-item"/);
    assert.match(list, /class="typo-link-list-link typo-link-list-link-active resource-link"/);
    assert.match(list, /data-active="true"/);
    assert.match(list, /class="typo-link-list-copy resource-copy"/);
    assert.match(list, /class="typo-link-list-indicator resource-indicator"/);
    assert.match(list, /\[-&gt;\]/);
});

test("section spaces span the grid and inherit the local baseline", () => {
    for (const [Component, name, multiple] of [
        [MediumSpace, "medium", 4],
        [LargeSpace, "large", 8],
    ]) {
        const html = renderToStaticMarkup(React.createElement(Component));
        assert.ok(html.includes(`data-space="${name}"`));
        assert.ok(html.includes(`--brockmann-spacer-multiple:${multiple}`));
        assert.match(html, /grid-column:1 \/ -1/);
        assert.match(html, /aria-hidden="true"/);
    }
});

test("renders spacers from baseline-grid multiples", () => {
    const spacer = renderToStaticMarkup(React.createElement(Spacer, { multiple: 3, className: "section-gap" }));

    assert.match(spacer, /class="brockmann-spacer section-gap"/);
    assert.match(spacer, /aria-hidden="true"/);
    assert.match(spacer, /--brockmann-spacer-multiple:3/);
});

test("allows opting out of lowercase headings at the root config level", () => {
    const markup = renderToStaticMarkup(
        React.createElement(TypoRoot, { lowercaseHeadings: false }, React.createElement(TypoH1, null, "Title Case"))
    );

    assert.match(markup, /--typo-heading-text-transform:none/);
});

test("restores and toggles grid debug state", () => {
    const { document, rafCalls, toggle } = setupRuntime("brockmann_grid_debug=1");
    const controller = ensureGridDebug();

    assert.ok(controller);
    assert.equal(document.documentElement.getAttribute("data-brockmann-grid-debug"), "on");
    assert.equal(toggle.getAttribute("aria-pressed"), "true");

    controller.renderAll();
    controller.toggle();

    assert.equal(document.documentElement.hasAttribute("data-brockmann-grid-debug"), false);
    assert.equal(toggle.getAttribute("aria-pressed"), "false");
    assert.ok(rafCalls.length >= 2);

    cleanupRuntime();
});
