// Depois do `vite build`: põe a landing já renderizada na raiz (SEO) e cria o app.html, o casco vazio e com noindex
// servido para as demais rotas (navigationFallback do Static Web Apps).
import { readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = `${root}dist`;
const ssrOut = `${root}dist-ssr`;

await build({
  root,
  logLevel: "warn",
  build: { ssr: "src/prerender.tsx", outDir: ssrOut, emptyOutDir: true },
  // Os pacotes do monorepo são TypeScript: precisam entrar no bundle.
  ssr: { noExternal: [/^@compasso\//] },
});
const { renderLanding, structuredData } = await import(pathToFileURL(`${ssrOut}/prerender.js`).href);

const html = await readFile(`${dist}/index.html`, "utf8");
const must = (s, marker) => {
  if (!s.includes(marker)) throw new Error(`index.html sem o marcador ${marker}`);
  return s;
};

// JSON-LD: "<" escapado para o texto nunca fechar o <script>.
const jsonLd = structuredData()
  .map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\u003c")}</script>`)
  .join("\n    ");

const landing = must(must(html, "<!--seo-head-->"), "<!--prerender-->")
  .replace("<!--seo-head-->", jsonLd)
  .replace("<!--prerender-->", `<div id="prerender">${renderLanding()}</div>`);

const app = html
  .replace("<!--seo-head-->", '<meta name="robots" content="noindex" />')
  .replace(/\s*<link rel="canonical"[^>]*>/, "")
  .replace("<!--prerender-->", "");

await writeFile(`${dist}/index.html`, landing);
await writeFile(`${dist}/app.html`, app);
await rm(ssrOut, { recursive: true, force: true });
console.log("prerender: index.html (landing) e app.html gerados");
