/** Keep display words whole by descending the active scale within their actual column. */
export function observeDisplay(root: ParentNode) {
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
        heading.style.setProperty("--typo-display-fit", size + "px");
    }
    function refresh() {
        previous.clear();
        headings.forEach(fit);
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
