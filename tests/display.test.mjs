import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { displayScript } from "../dist/paint.js";
import { observeDisplay } from "../src/typo/display.ts";

// Run the distributed script and the mounted fitter in separate scopes, sharing
// only the DOM. Keep the page-wide font set busy while the title face settles.
function page() {
    const face = Promise.withResolvers();
    let loaded = false;
    const requests = [];
    const fonts = Object.assign(new EventTarget(), {
        status: "loading",
        check: () => loaded,
        load: (font, text) => {
            requests.push([font, text]);
            return face.promise;
        },
    });
    const effects = new Set();
    const inline = new Map();
    const title = {
        textContent: "NORTH",
        clientWidth: 280,
        isConnected: true,
        style: {
            getPropertyValue: (name) => inline.get(name) ?? "",
            setProperty: (name, value) => inline.set(name, value),
            removeProperty: (name) => inline.delete(name),
        },
        getAnimations: () => [...effects],
        animate(values, { id }) {
            const effect = { id, ...values, cancel: () => effects.delete(effect) };
            effects.add(effect);
        },
        closest: () => true,
        getBoundingClientRect: () => ({ height: loaded ? 87.5 : 75 }),
    };
    const vars = {
        "--typo-heading-size": "100px",
        "--typo-r": "1.25",
        "--typo-base-size": "16px",
        "--typo-baseline-grid": "25px",
    };
    const browser = {
        document: {
            fonts,
            querySelectorAll: () => [title],
            body: { append() {} },
            createElement: () => ({
                style: {},
                getBoundingClientRect() {
                    return { width: parseFloat(this.style.fontSize) * (loaded ? 3.5 : 4) };
                },
                remove() {},
            }),
        },
        matchMedia: () => new EventTarget(),
        getComputedStyle: () => ({
            fontFamily: "Example Sans, sans-serif",
            fontStyle: "normal",
            fontWeight: "700",
            fontSize: "64px",
            marginBottom: "0px",
            paddingInlineStart: "0px",
            paddingInlineEnd: "0px",
            getPropertyValue: (name) => vars[name],
        }),
        ResizeObserver: class {
            observe() {}
            disconnect() {}
        },
    };
    return {
        title,
        requests,
        paint: () => runInNewContext(displayScript, { ...browser }),
        mount: () => runInNewContext(`(${observeDisplay})(document)`, { ...browser }),
        async finish(success = true) {
            loaded = success;
            if (success) face.resolve([{}]);
            else face.reject(new Error("Unavailable face"));
            await setImmediate();
        },
    };
}

test("a late display face updates the size and row reservation before hydration", async () => {
    const { paint, title, requests, finish } = page();
    paint();
    assert.equal(title.getAnimations()[0].fontSize, "64px");
    assert.deepEqual(requests, [["normal 700 64px Example Sans, sans-serif", "NORTH"]]);
    await finish();
    const effects = title.getAnimations();
    assert.equal(effects.length, 2);
    assert.equal(effects[0].fontSize, "80px");
    assert.equal(effects[1].minHeight, "100px");
    assert.equal(title.style.getPropertyValue("--typo-display-fit"), "");
    assert.equal(title.textContent, "NORTH");
});

test("mount takes over a pending fit and later streamed scripts leave it alone", async () => {
    const { paint, title, mount, finish } = page();
    paint();
    const dispose = mount();
    assert.equal(title.style.getPropertyValue("--typo-display-fit"), "64px");
    await finish();
    paint();
    assert.equal(title.style.getPropertyValue("--typo-display-fit"), "80px");
    assert.equal(title.getAnimations().length, 0);
    dispose();
});

test("late font completion cannot undo cleanup", async () => {
    const { paint, title, mount, finish } = page();
    paint();
    const dispose = mount();
    dispose();
    await finish();
    assert.equal(title.getAnimations().length, 0);
    assert.equal(title.style.getPropertyValue("--typo-display-fit"), "");
});

test("failed fonts and detached headings leave the original fit alone", async () => {
    for (const success of [true, false]) {
        const { paint, title, finish } = page();
        paint();
        const original = title.getAnimations()[0];
        if (success) title.isConnected = false;
        await finish(success);
        assert.equal(title.getAnimations()[0], original);
    }
});
