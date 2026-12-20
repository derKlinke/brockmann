/** Keep display words whole by descending the active scale within their actual column. */
export function observeDisplay(root: ParentNode, prepaint?: (height: number, row: number) => number) {
    // The inline script and the hydrated module run in separate scopes. Keep the
    // pending fit on its heading without changing React's markup.
    const pending = Symbol.for("brockmann.display.pending");
    const owner = Symbol();
    type Heading = HTMLElement & { [pending]?: symbol };
    const headings = root.querySelectorAll<Heading>(
        ".typo-heading:is(.typo-display, .typo-poster):not([data-typo-rag=off] *)"
    );
    if (!headings.length) return () => {};

    // Measure plain text so inserted rag breaks and tracking cannot feed back into sizing.
    const probe = document.createElement("span");
    probe.style.cssText =
        "position:fixed;visibility:hidden;inset:0 auto auto 0;width:min-content;white-space:normal;overflow-wrap:normal;word-break:normal;hyphens:manual";
    const narrow = matchMedia("(max-width: 48rem)");
    const previous = new Map<HTMLElement, string>();
    function fit(heading: HTMLElement) {
        const css = getComputedStyle(heading);
        const width = heading.clientWidth - parseFloat(css.paddingInlineStart) - parseFloat(css.paddingInlineEnd);
        const max = parseFloat(
            css.getPropertyValue(narrow.matches ? "--typo-heading-size-mobile" : "--typo-heading-size")
        );
        const ratio = parseFloat(css.getPropertyValue(narrow.matches ? "--typo-heading-r-mobile" : "--typo-r"));
        const base = parseFloat(css.getPropertyValue("--typo-base-size"));
        if (!(width > 0 && max > 0 && ratio > 1 && base > 0)) return;
        const key = [width, max, ratio, css.fontFamily, css.fontWeight, css.textTransform, heading.textContent].join(
            "|"
        );
        if (previous.get(heading) === key) return;
        previous.set(heading, key);
        Object.assign(probe.style, {
            fontFamily: css.fontFamily,
            fontWeight: css.fontWeight,
            fontStyle: css.fontStyle,
            fontSizeAdjust: css.fontSizeAdjust,
            textTransform: css.textTransform,
            letterSpacing: css.letterSpacing,
        });
        probe.textContent = heading.textContent;
        document.body.append(probe);
        let size = max;
        // At most twelve steps separate the poster role from the base.
        for (let i = 0; i < 12 && size > base; i++) {
            probe.style.fontSize = size + "px";
            if (probe.getBoundingClientRect().width <= width) break;
            size = Math.max(base, size / ratio);
        }
        probe.remove();
        // A zero-duration effect leaves React's server attributes and text untouched.
        const id = "brockmann-prepaint";
        for (const effect of heading.getAnimations()) {
            if (effect.id === id) effect.cancel();
        }
        if (prepaint) {
            const options = { id, duration: 0, fill: "forwards" } as const;
            const row = parseFloat(css.getPropertyValue("--typo-baseline-grid"));
            if (size < max) {
                // WebKit can resolve the heading's 1em leading before the font-size
                // effect. Give it the fitted size in the same half-row rule.
                const fontSize = size + "px";
                const lineHeight = `round(up, ${fontSize}, ${row / 2}px)`;
                heading.animate({ fontSize, lineHeight }, options);
            }
            if (row > 0 && heading.closest('[data-brockmann-rhythm=""]')) {
                const height = heading.getBoundingClientRect().height;
                const extra = prepaint(height + parseFloat(css.marginBottom), row);
                if (extra) heading.animate({ minHeight: height + extra + "px" }, options);
            }
        } else {
            heading.style.setProperty("--typo-display-fit", size + "px");
        }
        return css;
    }
    async function watchFace(heading: Heading, css: CSSStyleDeclaration) {
        // A different family or weight can keep the page-wide loadingdone event
        // waiting. Use the matching face and unicode ranges for just this title.
        const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
        const text = heading.textContent || " ";
        let faces: FontFace[] = [];
        try {
            if (document.fonts.check(font, text)) return;
            heading[pending] = owner;
            faces = await document.fonts.load(font, text);
        } catch {
            // An unavailable face or unsupported shorthand keeps the fallback fit.
        }
        if (heading[pending] !== owner) return;
        delete heading[pending];
        if (!faces.length || !heading.isConnected) return;
        previous.delete(heading);
        fit(heading);
    }
    function start(heading: Heading) {
        // Later streamed scripts must leave already hydrated headings alone.
        if (prepaint && heading.style.getPropertyValue("--typo-display-fit")) return;
        delete heading[pending];
        const css = fit(heading);
        if (css && document.fonts) void watchFace(heading, css);
    }
    function refresh() {
        previous.clear();
        headings.forEach(fit);
    }
    if (prepaint) {
        headings.forEach(start);
        return () => {};
    }
    const observer = new ResizeObserver((entries) => entries.forEach(({ target }) => fit(target as HTMLElement)));
    headings.forEach((heading) => {
        start(heading);
        observer.observe(heading);
    });
    narrow.addEventListener("change", refresh);
    document.fonts.addEventListener("loadingdone", refresh);
    return () => {
        observer.disconnect();
        document.fonts.removeEventListener("loadingdone", refresh);
        narrow.removeEventListener("change", refresh);
        headings.forEach((heading) => {
            if (heading[pending] === owner) delete heading[pending];
            heading.style.removeProperty("--typo-display-fit");
        });
    };
}
