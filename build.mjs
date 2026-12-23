import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
cpSync("static", "dist", { recursive: true });
await build({
  entryPoints: ["src/widget.tsx", "src/settings-panel.tsx", "src/page.tsx"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  loader: { ".woff": "file", ".woff2": "file" },
  assetNames: "fonts/[name]",
  outdir: "dist",
});
for (const name of ["azure-devops-ui", "react", "react-dom"]) {
  cpSync(`node_modules/${name}/LICENSE`, `dist/licenses/${name}.txt`);
}
cpSync("node_modules/azure-devops-extension-sdk/LICENSE", "dist/licenses/azure-devops-extension-sdk.txt");
