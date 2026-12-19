import { enhanceMarkdown } from "./typo/markdown";
import { observeRag } from "./rag";
import { observeRhythm } from "./typo/rhythm";

export { ensureGridDebug, type GridDebugController } from "./grid/debug/runtime";

/** Mount on a rendered subtree. Dispose before replacing its contents. */
export function typeset(root: HTMLElement = document.body) {
    enhanceMarkdown(root);
    const stopRag = observeRag(root);
    const stopRhythm = observeRhythm(root);
    return () => {
        stopRhythm();
        stopRag();
    };
}

declare global {
    interface DocumentEventMap {
        "brockmann:ready": CustomEvent<typeof observeRag>;
    }
}

/** Entry for a deferred module paired with the optional first-paint scripts. */
export function startTypography() {
    let dispose: (() => void) | undefined;
    function start() {
        dispose = typeset();
        document.dispatchEvent(new CustomEvent("brockmann:ready", { detail: observeRag }));
        performance.mark("brockmann:ready");
    }
    const gate = document.getElementById("type-ready");
    if (gate) gate.addEventListener("typeset", start, { once: true });
    else start();
    return () => {
        gate?.removeEventListener("typeset", start);
        dispose?.();
    };
}
