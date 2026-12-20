import { observeDisplay } from "./typo/display";
import { compose } from "./vendor/good-rag/browser";
import type { Options } from "./vendor/good-rag/solver";

export type RagSettings = Options;
type Hyphenator = typeof import("./vendor/good-rag/hyphen").GoodHyph;

const captions = ".typo-caption, .typo-meta, .typo-figure-caption";
const candidates = `.typo-heading, .typo-body, .typo-list-item, ${captions}`;
const excluded =
    "nav, button, label, pre, table, astro-island, [contenteditable], [data-typo-rag=off], [data-good-rag]";

// Preserve controls, authored breaks and rich embeds.
function eligible(el: HTMLElement): boolean {
    return (
        !el.closest(`a, code, ${excluded}`) &&
        !el.querySelector(
            `${excluded}, ${candidates}, ul, ol, br, img, svg:not(.katex *), video, iframe, math:not(.katex *), .katex-display, input, [role=button], a:not([href])`
        ) &&
        /\S\s+\S/.test(el.textContent ?? "")
    );
}

function settings(el: HTMLElement): RagSettings {
    const defaults = el.matches(".typo-list-item") ? { track: 30, space: 25 } : { hyph: el.matches(captions) };
    if (!el.dataset.typoRag) return defaults;
    try {
        return { ...defaults, ...JSON.parse(el.dataset.typoRag) };
    } catch {
        return defaults;
    }
}

function visible(el: HTMLElement, margin = 0) {
    const box = el.getBoundingClientRect();
    return box.height > 0 && box.bottom > 0 && box.top < window.innerHeight + margin;
}

// An inline formula or a code span can change width without resizing its paragraph.
function loadingFonts(el: HTMLElement, family: string): Promise<unknown>[] {
    if (document.fonts.status !== "loading") return [];
    const families = new Set([family]);
    el.querySelectorAll("code, .katex, .katex .mord").forEach((run) => families.add(getComputedStyle(run).fontFamily));
    const names = [...families];
    return Array.from(document.fonts)
        .filter((face) => face.status === "loading" && names.some((name) => name.includes(face.family)))
        .map((face) => face.loaded);
}

/** Observe a static page or subtree after rendering. Call the returned function before replacing it. */
export function observeRag(root: ParentNode = document): () => void {
    if (typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined") return () => {};

    const stopDisplay = observeDisplay(root);
    const nearby = new Set<HTMLElement>();
    const pending = new Set<HTMLElement>();
    const measured = new Map<HTMLElement, string>();
    const restore = new Map<HTMLElement, () => void>();
    let frame = 0;
    let hyphenator: Hyphenator | undefined;
    let patterns: Promise<void> | undefined;

    function schedule() {
        if (!frame && pending.size) frame = requestAnimationFrame(next);
    }

    // Work ahead of scrolling one block at a time after the initial viewport.
    function next() {
        frame = 0;
        const el = pending.values().next().value;
        if (!el) return;
        pending.delete(el);
        schedule();
        fit(el);
    }

    function fit(el: HTMLElement) {
        if (!el.isConnected || !el.clientWidth) return;

        const css = getComputedStyle(el);
        const key = [
            el.getBoundingClientRect().width,
            css.fontFamily,
            css.fontSize,
            css.fontWeight,
            css.lineHeight,
            css.letterSpacing,
            css.textTransform,
        ].join("|");
        if (measured.get(el) === key) return;
        restore.get(el)?.();
        restore.delete(el);
        measured.delete(el);

        const boxHeight = el.clientHeight;
        const height = boxHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
        if (css.whiteSpace === "nowrap" || height <= parseFloat(css.lineHeight) * 1.2) return;

        measured.set(el, key);
        const resources = loadingFonts(el, css.fontFamily);
        const options = settings(el);
        if (options.hyph && !hyphenator) {
            patterns ??= import("./vendor/good-rag/hyphen.js")
                .then((module) => {
                    hyphenator = module.GoodHyph;
                })
                .catch(() => {
                    hyphenator = { points: () => [] };
                });
            resources.push(patterns);
        }
        if (resources.length) {
            // Fit visible text now. Only this block needs another look when
            // its own font or optional hyphenation patterns finish loading.
            Promise.allSettled(resources).then(() => {
                if (measured.get(el) !== key) return;
                measured.delete(el);
                if (!nearby.has(el)) return;
                if (visible(el)) fit(el);
                else enqueue(el);
            });
            if (!visible(el)) return;
        }
        const undo = compose(el, options, options.hyph ? hyphenator?.points : undefined);
        if (undo) {
            // Keep the rows reserved for display titles when fitting individual lines.
            const changedRows = el.matches(".typo-display, .typo-poster") && el.clientHeight !== boxHeight;
            if (changedRows || el.scrollWidth > el.clientWidth + 1) undo();
            else restore.set(el, undo);
        }
    }

    function enqueue(el: HTMLElement) {
        if (!nearby.has(el)) return;
        pending.add(el);
        schedule();
    }

    const sizes = new ResizeObserver((entries) => {
        for (const { target, contentRect } of entries) {
            const el = target as HTMLElement;
            if (!contentRect.width) continue;
            if (!measured.has(el) && contentRect.height <= parseFloat(getComputedStyle(el).lineHeight) * 1.2) continue;
            enqueue(el);
        }
    });
    const viewport = new IntersectionObserver(
        (entries) => {
            for (const { target, isIntersecting } of entries) {
                const el = target as HTMLElement;
                if (isIntersecting) {
                    nearby.add(el);
                    sizes.observe(el);
                } else {
                    sizes.unobserve(el);
                    nearby.delete(el);
                    pending.delete(el);
                }
            }
        },
        { rootMargin: "400px 0px" }
    );

    // Fit the opening screen together. Bound synchronous layout reads even for
    // long catalogues, then let IntersectionObserver discover the rest.
    const opening: HTMLElement[] = [];
    root.querySelectorAll<HTMLElement>(candidates).forEach((el) => {
        if (!eligible(el)) return;
        viewport.observe(el);
        if (opening.length < 32) opening.push(el);
    });
    // Tall inline formulas can extend above a line box just below the fold.
    const row = parseFloat(getComputedStyle(document.body).getPropertyValue("--typo-baseline-grid")) || 0;
    for (const el of opening) {
        if (!visible(el, 2 * row)) continue;
        nearby.add(el);
        fit(el);
    }
    return () => {
        stopDisplay();
        viewport.disconnect();
        sizes.disconnect();
        cancelAnimationFrame(frame);
        pending.clear();
        nearby.clear();
        restore.forEach((undo) => undo());
        restore.clear();
        measured.clear();
    };
}
