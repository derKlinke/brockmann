/** Keep display words whole by descending the active scale within their actual column. */
export function observeDisplay(root: ParentNode, prepaint?: (height: number, row: number) => number) {
    const headings = root.querySelectorAll<HTMLElement>(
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
            if (size < max) heading.animate({ fontSize: size + "px" }, options);
            const row = parseFloat(css.getPropertyValue("--typo-baseline-grid"));
            if (row > 0 && heading.closest('[data-brockmann-rhythm=""]')) {
                const height = heading.getBoundingClientRect().height + parseFloat(css.marginBottom);
                const extra = prepaint(height, row);
                if (extra) heading.animate({ paddingBottom: extra + "px" }, options);
            }
        } else {
            heading.style.setProperty("--typo-display-fit", size + "px");
        }
    }
    function refresh() {
        previous.clear();
        headings.forEach(fit);
    }
    if (prepaint) {
        refresh();
        return () => {};
    }
    const observer = new ResizeObserver((entries) => entries.forEach(({ target }) => fit(target as HTMLElement)));
    headings.forEach((heading) => {
        fit(heading);
        observer.observe(heading);
    });
    narrow.addEventListener("change", refresh);
    document.fonts.addEventListener("loadingdone", refresh);
    return () => {
        observer.disconnect();
        document.fonts.removeEventListener("loadingdone", refresh);
        narrow.removeEventListener("change", refresh);
        headings.forEach((heading) => heading.style.removeProperty("--typo-display-fit"));
    };
}
