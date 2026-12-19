import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

// Resolve from this package in both standalone and hoisted workspaces.
const tsc = createRequire(import.meta.url)
    .resolve("typescript7/package.json")
    .replace(/package\.json$/, "bin/tsc");
execFileSync(process.execPath, [tsc, "-p", "tsconfig.json", ...process.argv.slice(2)], { stdio: "inherit" });
