// Runs as part of `npm version`: gives the extension manifest the same version and renews the changelog.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const version = process.env.npm_package_version;
const manifest = readFileSync("vss-extension.json", "utf8");
writeFileSync("vss-extension.json", manifest.replace(/"version": "[^"]*"/, `"version": "${version}"`));
const changelog = execFileSync("git", ["cliff", "--tag", `v${version}`], { encoding: "utf8" });
writeFileSync("CHANGELOG.md", `${changelog.trimEnd()}\n`);
