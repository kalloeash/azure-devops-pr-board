// npm run preview                                    sample data
// npm run preview -- --org name [--tenant id]        your own organisation, read-only, through "az login"
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { parseArgs } from "node:util";
import { build } from "esbuild";
import "../build.mjs";
import { sampleAnswer, SAMPLE_USER } from "./sample.mjs";

const PORT = Number(process.env.PORT ?? 4173);
const AZURE_DEVOPS = "499b84ac-1321-427f-aa17-267ca6975798";
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const { org, tenant } = parseArgs({ options: { org: { type: "string" }, tenant: { type: "string" } } }).values;
const token =
  org &&
  execFileSync(
    "az",
    [
      "account",
      "get-access-token",
      "--resource",
      AZURE_DEVOPS,
      "--query",
      "accessToken",
      "-o",
      "tsv",
      ...(tenant ? ["--tenant", tenant] : []),
    ],
    { encoding: "utf8" },
  ).trim();

const host = await build({
  entryPoints: ["preview/host.ts"],
  bundle: true,
  write: false,
  format: "esm",
  target: "es2022",
});

async function userId() {
  if (!org) return SAMPLE_USER;
  const response = await fetch(`https://dev.azure.com/${org}/_apis/connectionData`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return (await response.json()).authenticatedUser.id;
}

async function answer(url) {
  if (url.pathname.startsWith("/ado/")) {
    const target = `https://dev.azure.com/${org}${url.pathname.slice(4)}${url.search}`;
    if (url.pathname.includes("/_git/")) {
      return org ? { status: 302, headers: { location: target } } : { body: "This pull request is sample data." };
    }
    if (!org) {
      const value = sampleAnswer(url);
      return value ? { type: "application/json", body: JSON.stringify({ value }) } : { status: 404 };
    }
    const response = await fetch(target, { headers: { Authorization: `Bearer ${token}` } });
    return { status: response.status, type: "application/json", body: await response.text() };
  }
  if (url.pathname === "/source") return { body: org ? `live data of ${org}, read-only` : "sample data" };
  if (url.pathname === "/user") return { body: await userId() };
  if (url.pathname === "/host.js") return { type: TYPES[".js"], body: host.outputFiles[0].contents };
  if (!extname(url.pathname)) return { type: TYPES[".html"], body: await readFile("preview/host.html") };
  const file = join(url.pathname.startsWith("/dist/") ? "." : "preview", normalize(url.pathname));
  return { type: TYPES[extname(file)], body: await readFile(file) };
}

createServer(async (request, response) => {
  // Checking the host name keeps other websites from reaching the signed-in proxy through DNS.
  if (request.method !== "GET" || request.headers.host !== `localhost:${PORT}`) return response.writeHead(403).end();
  try {
    const {
      status = 200,
      type = "text/plain",
      headers,
      body,
    } = await answer(new URL(request.url, `http://localhost:${PORT}`));
    response.writeHead(status, { "content-type": type, ...headers }).end(body);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 502).end(error.message);
  }
}).listen(PORT, "localhost", () => console.log(`http://localhost:${PORT} (${org ?? "sample data"})`));
