// Raw HTML can bypass rehype. Only upgrade explicitly marked, static Markdown.
export function enhanceMarkdown(root: HTMLElement) {
    const articles = root.matches("[data-markdown-root]") ? [root] : root.querySelectorAll("[data-markdown-root]");
    for (const article of articles) {
        article.querySelectorAll(":scope > p:not([class])").forEach((p) => p.classList.add("typo-body"));
        for (const table of article.querySelectorAll("table")) {
            table.classList.add("typo-table");
            for (const [tag, role] of Object.entries({
                thead: "header",
                tbody: "body",
                tfoot: "footer",
                tr: "row",
                th: "head",
                td: "cell",
                caption: "caption",
            })) {
                table.querySelectorAll(tag).forEach((node) => node.classList.add("typo-table-" + role));
            }
            table.caption?.classList.add("typo-caption");
            if (table.parentElement?.classList.contains("typo-table-scroll")) continue;
            const wrapper = document.createElement("div");
            wrapper.className = "typo-table-scroll";
            table.before(wrapper);
            wrapper.append(table);
        }
        for (const code of article.querySelectorAll<HTMLElement>("pre > code:first-child")) {
            const pre = code.parentElement!;
            const language = languageOf(pre) || languageOf(code);
            let figure = pre.closest<HTMLElement>(".typo-code-block");
            if (!figure) {
                figure = document.createElement("figure");
                figure.className = "typo-figure typo-code-block";
                pre.before(figure);
                figure.append(pre);
            }
            pre.classList.add("typo-code-block-pre");
            code.classList.add("typo-code-block-code");
            if (language) {
                for (const node of [figure, pre, code]) node.dataset.codeLanguage ??= language;
            }
            figure.dataset.codeRaw ??= code.textContent ?? "";
            if (figure.querySelector(".typo-code-block-toolbar")) continue;
            const toolbar = document.createElement("div");
            toolbar.className = "typo-code-block-toolbar";
            if (language) {
                const label = document.createElement("span");
                label.className = "typo-code-block-language";
                label.setAttribute("aria-hidden", "true");
                label.textContent = language;
                toolbar.append(label);
            }
            const copy = document.createElement("button");
            copy.type = "button";
            copy.className = "typo-code-block-copy";
            copy.dataset.codeCopyButton = "";
            copy.setAttribute("aria-label", language ? `Copy ${language} code` : "Copy code");
            copy.textContent = "[ copy ]";
            toolbar.append(copy);
            figure.prepend(toolbar);
        }
    }
}

function languageOf(element: HTMLElement) {
    const name = Array.from(element.classList).find((name) => name.startsWith("language-"));
    return name?.slice("language-".length) ?? element.dataset.language;
}
