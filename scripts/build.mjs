import { build } from "esbuild";
import { readFile, mkdir, copyFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const manifest = JSON.parse(await readFile("package.json", "utf8"));
const entries = Object.entries(manifest.exports).filter(([, file]) => file.endsWith(".ts"));
const exports = {};
const entryPoints = {};
for (const [key, file] of entries) {
    const name = key === "." ? "index" : key.slice(2);
    entryPoints[name] = file;
    exports[key] = { types: file.replace("./src/", "./").replace(/\.ts$/, ".d.ts"), import: `./${name}.js` };
}

await build({
    entryPoints,
    outdir: "dist",
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "neutral",
    external: ["react"],
    chunkNames: "chunks/[name]-[hash]",
});
// Freeze inline scripts before a consumer bundler can rewrite function bodies.
const paint = await import("../dist/paint.js");
await writeFile(
    "dist/paint.js",
    Object.entries(paint)
        .map(([name, script]) => `export const ${name} = ${JSON.stringify(script)};\n`)
        .join("")
);
await import("./generate-presets.mjs");
for (const [key, file] of Object.entries(manifest.exports)) {
    if (!file.endsWith(".css")) continue;
    exports[key] = file;
    await mkdir(path.dirname("dist/" + file), { recursive: true });
    await copyFile(file, "dist/" + file);
}

// Bundler resolution accepts extensionless imports. NodeNext consumers need explicit suffixes.
for (const file of await readdir("dist", { recursive: true })) {
    if (!file.endsWith(".d.ts")) continue;
    const target = "dist/" + file;
    const source = await readFile(target, "utf8");
    await writeFile(target, source.replace(/(from |import\()"(\.\.?\/[^"]+?)(?<!\.js)"/g, '$1"$2.js"'));
}

for (const file of ["README.md", "LICENSE", "CHANGELOG.md"]) await copyFile(file, "dist/" + file);
await copyFile("src/vendor/good-rag/LICENSE", "dist/LICENSE.good-rag");
await copyFile("src/vendor/good-rag/README.md", "dist/GOOD-RAG.md");
const { name, version, description, repository, license, type, engines, peerDependencies, publishConfig } = manifest;
await writeFile(
    "dist/package.json",
    JSON.stringify(
        {
            name,
            version,
            description,
            repository,
            license,
            type,
            engines,
            peerDependencies,
            publishConfig,
            main: "./index.js",
            types: "./index.d.ts",
            exports,
            files: [
                ...Object.keys(entryPoints).map((name) => name + ".js"),
                "chunks/*.js",
                "**/*.d.ts",
                "styles/**/*.css",
                "LICENSE.good-rag",
                "GOOD-RAG.md",
                "CHANGELOG.md",
            ],
        },
        null,
        4
    ) + "\n"
);
