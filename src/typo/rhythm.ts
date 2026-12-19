import { observeBlocks, observeCenters } from "./block";
import { observeImages } from "./image";

/** Measure each face once. Keep probes outside composed text so line breaks and selections survive. */
export function observeRhythm(root: HTMLElement = document.body) {
    const stopImages = observeImages(root);
    const stopBlocks = observeBlocks(root);
    const selector = "[data-brockmann-rhythm] .typo-heading:not([data-brockmann-rhythm=local] *)";
    const headings = () => root.querySelectorAll<HTMLElement>(selector);
    const formulas = root.querySelectorAll<HTMLElement>("[data-brockmann-rhythm] .katex-display > .katex");
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;inset:0 auto auto 0;white-space:nowrap";
    const marker = document.createElement("span");
    marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    probe.append("Hg", marker);
    const phases = new Map<string, number>();
    function phase(css: CSSStyleDeclaration, fontSize = css.fontSize, lineHeight = css.lineHeight) {
        const key = [css.fontFamily, fontSize, css.fontWeight, lineHeight, css.fontSizeAdjust].join("|");
        const cached = phases.get(key);
        if (cached !== undefined) return cached;
        Object.assign(probe.style, {
            fontFamily: css.fontFamily,
            fontSize,
            fontWeight: css.fontWeight,
            lineHeight,
            fontSizeAdjust: css.fontSizeAdjust,
        });
        root.append(probe);
        const value = marker.getBoundingClientRect().top - probe.getBoundingClientRect().top;
        probe.remove();
        phases.set(key, value);
        return value;
    }

    function measure(el: HTMLElement, height: number) {
        if (!height) return;
        const css = getComputedStyle(el);
        const b = parseFloat(css.getPropertyValue("--typo-baseline-grid"));
        const leading = parseFloat(css.lineHeight);
        if (!b || !leading) return;
        const block = height + parseFloat(css.marginBottom);
        const extra = Math.max(0, Math.ceil((block - 0.1) / b) * b - block);
        const ink = height - leading + phase(css);
        // A bottom-aligned title ends on the last grid line inside its box.
        // Different font ascents can put the nearest line a whole row earlier.
        const row = el.classList.contains("typo-heading-snap-grid-bottom")
            ? Math.floor((height + extra + 0.1) / b)
            : Math.round((extra + ink) / b);
        return () => {
            // Reserve the remainder after the lines and move their ink as one.
            // Fractional top padding can change WebKit's measured line height
            // and feed a second resize back into the line fitter.
            el.style.setProperty("--typo-remainder", extra + "px");
            el.style.setProperty("--typo-shift", row * b - ink + "px");
        };
    }

    function calibrate(event?: FontFaceSetLoadEvent) {
        // A font used only in a formula or an unrelated control cannot change these baselines.
        if (event && !event.fontfaces.some((face) => [...phases.keys()].some((key) => key.includes(face.family))))
            return;
        phases.clear();
        // Base-size rows can arrive after calibration in asynchronous catalogues.
        const css = getComputedStyle(root);
        const size = css.getPropertyValue("--typo-base-size").trim();
        const row = css.getPropertyValue("--typo-baseline-grid").trim();
        const offsets: [string, number][] = [];
        if (size && row) offsets.push(["--base-row-phase", phase(css, size, row)]);
        for (const [selector, variable] of [
            [":is(.typo-body:not(.typo-lead), .typo-list-item)", "--body-phase"],
            [".typo-lead", "--lead-phase"],
            [":is(.typo-caption-row, .typo-figure-caption)", "--caption-row-phase"],
            [".typo-nav", "--nav-phase"],
            [".typo-code-block-pre", "--mono-phase"],
        ] as const) {
            const el = root.querySelector(selector + ":not([data-brockmann-rhythm=local] *)");
            if (el) offsets.push([variable, phase(getComputedStyle(el))]);
        }
        const updates = Array.from(headings(), (el) =>
            measure(el, el.getBoundingClientRect().height - parseFloat(getComputedStyle(el).paddingBottom))
        );
        if (!event) formulas.forEach((el) => updates.push(measureMath(el, el.getBoundingClientRect().height)));
        offsets.forEach(([variable, value]) => root.style.setProperty(variable, value + "px"));
        updates.forEach((apply) => apply?.());
    }

    // KaTeX exposes the alphabetic baseline through the depth of its first strut.
    // Pad the outer block, never the observed formula or its scrollable width.
    function measureMath(formula: HTMLElement, height: number) {
        const block = formula.parentElement;
        const strut = formula.querySelector<HTMLElement>(".katex-base > .katex-strut, .base > .strut");
        if (!block || !strut || !height) return;
        const row = parseFloat(getComputedStyle(block).getPropertyValue("--typo-baseline-grid"));
        if (!row) return;
        const depth = parseFloat(getComputedStyle(strut).verticalAlign) || 0;
        const baseline = strut.getBoundingClientRect().bottom + depth - formula.getBoundingClientRect().top;
        const before = Math.ceil(baseline / row) * row - baseline;
        const after = Math.ceil((height + before) / row) * row - height - before;
        return () => {
            block.style.setProperty("--math-before", before + "px");
            block.style.setProperty("--math-after", after + "px");
        };
    }

    // Measure before paint. Only change padding outside the observed content
    // boxes, and batch the reads so one adjustment cannot affect the next.
    const observer = new ResizeObserver((entries) => {
        const updates = entries.map(({ target, contentRect }) =>
            target.matches(".katex")
                ? measureMath(target as HTMLElement, contentRect.height)
                : measure(target as HTMLElement, contentRect.height)
        );
        updates.forEach((apply) => apply?.());
    });
    headings().forEach((el) => observer.observe(el));
    formulas.forEach((el) => observer.observe(el));

    // Catalogues can insert whole rows after the initial render. Only watch grid
    // children so inline changes from line fitting never retrigger discovery.
    const rows = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (!(node instanceof HTMLElement)) continue;
                if (node.matches(selector)) observer.observe(node);
                node.querySelectorAll<HTMLElement>(selector).forEach((el) => observer.observe(el));
            }
        }
    });
    root.querySelectorAll(".brockmann-grid").forEach((grid) => rows.observe(grid, { childList: true }));
    calibrate();
    const stopCenters = observeCenters(root);
    document.fonts.addEventListener("loadingdone", calibrate);
    return () => {
        stopCenters();
        stopBlocks();
        stopImages();
        rows.disconnect();
        observer.disconnect();
        document.fonts.removeEventListener("loadingdone", calibrate);
    };
}
