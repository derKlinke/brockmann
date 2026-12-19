import { rowRemainder } from "./typo/block";
import { observeDisplay } from "./typo/display";

/** Static inline scripts for server templates. See README for placement and CSP. */
export const headScript = `const faces = Array.from(document.querySelectorAll("link[data-faces]")).flatMap((link) =>
    link.dataset.faces.split("|")
);
if (faces.length) await Promise.allSettled(faces.map((face) => document.fonts.load(face)));
document.getElementById("type-ready")?.dispatchEvent(new Event("typeset"));`;
export const bodyScript = `// Asynchronous font loads can outlast native render blocking.
// Bound both waits even when scripts or fonts fail to arrive.
{
    const gate = document.getElementById("type-ready");
    if (gate) {
        if (!("blocking" in gate) || document.querySelector("link[data-faces]")) {
            document.body.setAttribute("data-type-pending", "");
        }
        // A long parse can leave both the timer and the module queued.
        // Give the module one turn before showing the fallback.
        const release = () => gate.dispatchEvent(new Event("typeset"));
        let timer = setTimeout(() => {
            timer = setTimeout(release, 20);
        }, 100);
        gate.addEventListener(
            "typeset",
            () => {
                clearTimeout(timer);
                gate.remove();
                document.body.removeAttribute("data-type-pending");
            },
            { once: true }
        );
    }
}`;

/** Run immediately after SSR display headings, before hydration. */
export const displayScript: string = `(${observeDisplay.toString()})(document, ${rowRemainder.toString()});`;
