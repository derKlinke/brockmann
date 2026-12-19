/** Ignore subpixel layout noise at exact multiples of the baseline. */
export function rowRemainder(height: number, row: number, tolerance = 0.1) {
    return Math.max(0, Math.ceil((height - tolerance) / row) * row - height);
}

/** Fill the last partial row of an auto-height wrapper, leaving its children untouched. */
export function observeBlocks(root: HTMLElement) {
    const blocks = Array.from(root.querySelectorAll<HTMLElement>(".brockmann-block"));
    if (root.matches(".brockmann-block")) blocks.unshift(root);
    if (!blocks.length) return () => {};

    function measure(block: HTMLElement, height: number) {
        const row = parseFloat(getComputedStyle(block).getPropertyValue("--typo-baseline-grid"));
        if (!(row > 0)) return;
        const remainder = rowRemainder(height, row, 0.01);
        return () => block.style.setProperty("--brockmann-remainder", remainder + "px");
    }

    // Padding is outside the observed content box. Read all sizes before writing.
    const observer = new ResizeObserver((entries) => {
        const updates = entries.map(({ target, contentRect }) => measure(target as HTMLElement, contentRect.height));
        updates.forEach((apply) => apply?.());
    });
    const initial = Array.from(blocks, (block) => {
        observer.observe(block);
        return measure(block, block.getBoundingClientRect().height - parseFloat(getComputedStyle(block).paddingBottom));
    });
    initial.forEach((apply) => apply?.());
    return () => {
        observer.disconnect();
        blocks.forEach((block) => block.style.removeProperty("--brockmann-remainder"));
    };
}

/** Center a single stack on a baseline without changing its size or the parent's height. */
export function observeCenters(root: HTMLElement) {
    const centers = Array.from(root.querySelectorAll<HTMLElement>(".brockmann-center"));
    if (root.matches(".brockmann-center")) centers.unshift(root);
    if (!centers.length) return () => {};

    const parents = new Map<Element, HTMLElement>();
    function measure(center: HTMLElement) {
        const child = center.firstElementChild;
        if (!child) return;
        const row = parseFloat(getComputedStyle(center).getPropertyValue("--typo-baseline-grid"));
        if (!(row > 0)) return;
        const free = Math.max(0, center.getBoundingClientRect().height - child.getBoundingClientRect().height);
        const shift = Math.round(free / (2 * row)) * row - free / 2;
        return () => center.style.setProperty("--brockmann-center-shift", shift + "px");
    }
    const observer = new ResizeObserver((entries) => {
        const changed = new Set(entries.map(({ target }) => parents.get(target)!));
        Array.from(changed, measure).forEach((apply) => apply?.());
    });
    for (const center of centers) {
        for (const element of [center, center.firstElementChild]) {
            if (!element) continue;
            parents.set(element, center);
            observer.observe(element);
        }
    }
    Array.from(centers, measure).forEach((apply) => apply?.());
    return () => {
        observer.disconnect();
        centers.forEach((center) => center.style.removeProperty("--brockmann-center-shift"));
    };
}
