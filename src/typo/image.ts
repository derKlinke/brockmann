// At fixed width, rounding down trims height. Rounding up scales both
// dimensions by upper / height, so the visible fraction is height / upper.
// Retention decreases monotonically beyond these two neighboring rows.
export function imageRows(height: number, baseline: number) {
    if (!(height > 0 && baseline > 0 && Number.isFinite(height) && Number.isFinite(baseline))) {
        throw new RangeError("Expected positive finite image height and baseline.");
    }
    const below = Math.floor(height / baseline);
    const above = below + 1;
    const down = (below * baseline) / height;
    const up = height / (above * baseline);
    return down >= up ? below : above;
}

export function observeImages(root: HTMLElement) {
    const selector = "img.typo-image, img.typo-figure-image";
    function measure(image: HTMLImageElement) {
        const css = getComputedStyle(image);
        const baseline = parseFloat(css.getPropertyValue("--typo-baseline-grid"));
        const width = parseFloat(css.width);
        // The attributes reserve the frame before lazy sources arrive.
        const w = image.naturalWidth || Number(image.getAttribute("width"));
        const h = image.naturalHeight || Number(image.getAttribute("height"));
        if (!(width > 0 && baseline > 0 && w > 0 && h > 0)) return;
        const rows = imageRows((width * h) / w, baseline);
        return () => image.style.setProperty("--typo-image-rows", String(rows));
    }

    const pending = new Set<HTMLImageElement>();
    let frame = 0;
    function schedule(image: HTMLImageElement) {
        pending.add(image);
        // Changing the frame height also resizes the observed image. Defer
        // writes outside observer delivery and always derive from source size.
        if (!frame)
            frame = requestAnimationFrame(() => {
                frame = 0;
                const updates = Array.from(pending, measure);
                pending.clear();
                updates.forEach((apply) => apply?.());
            });
    }
    const observer = new ResizeObserver((entries) => {
        for (const entry of entries) schedule(entry.target as HTMLImageElement);
    });
    function loaded(event: Event) {
        if (event.target instanceof HTMLImageElement && event.target.matches(selector)) {
            observer.observe(event.target);
            schedule(event.target);
        }
    }
    const initial = Array.from(root.querySelectorAll<HTMLImageElement>(selector), (image) => {
        observer.observe(image);
        return measure(image);
    });
    initial.forEach((apply) => apply?.());
    root.addEventListener("load", loaded, true);
    return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        root.removeEventListener("load", loaded, true);
    };
}
