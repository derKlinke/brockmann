// Exercise the archive in isolation. No workspace aliases or symlinked sources.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

const dir = await mkdtemp(path.join(tmpdir(), "brockmann-"));
try {
    const [{ filename, files }] = JSON.parse(
        execFileSync("npm", ["pack", "./dist", "--pack-destination", dir, "--json"], { encoding: "utf8" })
    );
    for (const { path: file } of files) {
        assert.match(
            file,
            /^(?:LICENSE(?:\.good-rag)?|(?:README|CHANGELOG|GOOD-RAG)\.md|package\.json|(?:browser|core|index|paint|rag|rehype)\.js|chunks\/[\w-]+\.js|[\w/-]+\.d\.ts|styles\/[\w/-]+\.css)$/
        );
    }
    const { devDependencies } = JSON.parse(await readFile("package.json", "utf8"));
    const deps = Object.fromEntries(
        ["react", "react-dom", "@types/react", "@types/react-dom"].map((name) => [name, devDependencies[name]])
    );
    await writeFile(
        path.join(dir, "package.json"),
        JSON.stringify({ private: true, type: "module", dependencies: deps })
    );
    await copyFile("examples/article.tsx", path.join(dir, "article.tsx"));
    const options = { cwd: dir, stdio: "inherit" };
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "./" + filename], options);
    const name = "@derklinke/brockmann";
    const imports = ["core", "browser", "paint", "rag", "rehype"]
        .map((entry) => `import "${name}/${entry}";`)
        .join("\n");
    await writeFile(path.join(dir, "consumer.ts"), imports + '\nimport "./article.js";\n');
    const tsc = createRequire(import.meta.url)
        .resolve("typescript7/package.json")
        .replace(/package\.json$/, "bin/tsc");
    execFileSync(
        process.execPath,
        [
            tsc,
            "--noEmit",
            "--strict",
            "--module",
            "nodenext",
            "--target",
            "es2022",
            "--jsx",
            "react-jsx",
            "consumer.ts",
        ],
        options
    );
    await build({
        absWorkingDir: dir,
        stdin: { contents: `import "${name}/styles.css"; import "${name}/browser";`, resolveDir: dir },
        bundle: true,
        outfile: "app.js",
        format: "esm",
    });
    const css = await readFile(path.join(dir, "app.css"), "utf8");
    assert.match(css, /--typo-baseline-grid: 25px/);
    assert.doesNotMatch(css, /@apply|@utility|@font-face/);
    await build({
        absWorkingDir: dir,
        entryPoints: ["article.tsx"],
        bundle: true,
        format: "esm",
        platform: "node",
        packages: "external",
        outfile: "article.js",
    });
    execFileSync(
        process.execPath,
        [
            "--input-type=module",
            "-e",
            `
        import { Article } from "./article.js";
        import { renderToStaticMarkup } from "react-dom/server";
        import { createElement } from "react";
        import assert from "node:assert/strict";
        assert.match(renderToStaticMarkup(createElement(Article)), /brockmann-grid-item/);
    `,
        ],
        options
    );
    console.log(`Verified ${filename} (${files.length} files) in a clean consumer.`);
} finally {
    await rm(dir, { recursive: true, force: true });
}
