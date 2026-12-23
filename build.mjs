import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
cpSync("static", "dist", { recursive: true });
await build({
  entryPoints: ["src/widget.ts", "src/settings-panel.ts", "src/page.ts", "src/style.css"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  loader: { ".woff2": "file" },
  assetNames: "fonts/[name]",
  outdir: "dist",
});
for (const font of ["bricolage-grotesque", "hanken-grotesk"]) {
  cpSync(`node_modules/@fontsource-variable/${font}/LICENSE`, `dist/fonts/${font}-license.txt`);
}
cpSync("node_modules/azure-devops-extension-sdk/LICENSE", "dist/azure-devops-extension-sdk-license.txt");
