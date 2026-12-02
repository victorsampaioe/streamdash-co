// Route-level runtime dependency inventory and Cloudflare-mode browser guard.
// Walks each route's local import graph and records which legacy backend entry
// points it reaches. Records module names only — never values or credentials.
//   node scripts/migration/route-runtime-inventory.mjs <out.json> [--md out.md] [--check-cloudflare]
// With --check-cloudflare it exits 1 while any route still reaches the legacy
// browser SDK, so a Cloudflare-mode build cannot ship with direct browser calls.
import ts from "typescript";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { backendEntryAliases } from "./backend-entry-aliases.mjs";

const BROWSER_SDK = "src/integrations/supabase/client.ts";
const SERVER_ADMIN = "src/integrations/supabase/client.server.ts";
const AUTH_MW = "src/integrations/supabase/auth-middleware.ts";

export function importsOf(source, file) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      // Type-only imports are erased and never reach the runtime bundle.
      if (!(ts.isImportDeclaration(node) && node.importClause?.isTypeOnly) && !(ts.isExportDeclaration(node) && node.isTypeOnly))
        out.push({ spec: node.moduleSpecifier.text, dynamic: false });
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0]))
      out.push({ spec: node.arguments[0].text, dynamic: true });
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return out;
}

function resolveSpec(root, from, spec, aliases = {}) {
  if (Object.hasOwn(aliases,spec)) {
    const target=resolve(root,aliases[spec]);
    if(!existsSync(target)||!statSync(target).isFile())throw Error("Missing selected backend entry: "+aliases[spec]);
    return target;
  }
  let base;
  if (spec.startsWith("@/")) base = resolve(root, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`])
    if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

/** Only explicit server-only modules are excluded; lazy browser imports still count. */
const serverOnly = (file) => /\.server\.(t|j)sx?$/.test(file);

export function analyzeRoute(root, routeFile, mode="legacy") {
  const aliases=backendEntryAliases(mode);
  const browser = new Set(), server = new Set();
  const walk = (file, set, browserSide) => {
    if (set.has(file)) return;
    set.add(file);
    for (const { spec, dynamic } of importsOf(readFileSync(file, "utf8"), file)) {
      const target = resolveSpec(root, file, spec, aliases);
      if (!target) continue;
      const rel = relative(root, target);
      if (browserSide && serverOnly(rel)) walk(target, server, false);
      else walk(target, set, browserSide);
    }
  };
  walk(routeFile, browser, true);
  const rel = (s) => [...s].map((f) => relative(root, f));
  const b = rel(browser), s = rel(server);
  const source = readFileSync(routeFile, "utf8");
  return {
    route: relative(root, routeFile),
    serverHandlers: /server:\s*\{[\s\S]*handlers/.test(source),
    browserSdk: b.includes(BROWSER_SDK),
    browserSdkVia: b.filter((f) => f !== BROWSER_SDK && importsOf(readFileSync(resolve(root, f), "utf8"), f)
      .some(({ spec }) => resolveSpec(root, resolve(root, f), spec, aliases) === resolve(root, BROWSER_SDK))).sort(),
    serverAdmin: b.includes(SERVER_ADMIN) || s.includes(SERVER_ADMIN),
    authMiddleware: b.includes(AUTH_MW) || s.includes(AUTH_MW),
  };
}

export function inventory(root,mode="legacy") {
  const routesDir = resolve(root, "src/routes");
  const files = [];
  const scan = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = resolve(d, e.name);
    if (e.isDirectory()) scan(p); else if (/\.(tsx?)$/.test(e.name) && !/\.test\./.test(e.name)) files.push(p);
  } };
  scan(routesDir);
  const routes = files.sort().map((f) => analyzeRoute(root, f,mode));
  // Entries loaded on every page: if any reaches the SDK, every page does in the browser.
  const globalEntries = ["src/start.ts", "src/router.tsx", "src/routes/__root.tsx"]
    .filter((f) => existsSync(resolve(root, f))).map((f) => analyzeRoute(root, resolve(root, f),mode));
  return {
    globalBrowserSdk: globalEntries.filter((e) => e.browserSdk).map((e) => e.route),
    generatedAt: new Date().toISOString(),
    totals: {
      routes: routes.length,
      browserSdk: routes.filter((r) => r.browserSdk).length,
      serverAdmin: routes.filter((r) => r.serverAdmin).length,
      authMiddleware: routes.filter((r) => r.authMiddleware).length,
      independent: routes.filter((r) => !r.browserSdk && !r.serverAdmin && !r.authMiddleware).length,
    },
    routes,
  };
}

function markdown(report) {
  const t = report.totals;
  const lines = [
    "# Inventário de dependências de runtime por rota", "",
    `Gerado por \`scripts/migration/route-runtime-inventory.mjs\` em ${report.generatedAt}. Somente nomes de módulos; nenhum valor ou credencial.`, "",
    `- Rotas analisadas: **${t.routes}**`,
    `- Rotas que carregam o SDK do backend atual no navegador: **${t.browserSdk}**`,
    `- Rotas com acesso administrativo ao backend atual no servidor: **${t.serverAdmin}**`,
    `- Rotas com middleware de sessão do backend atual: **${t.authMiddleware}**`,
    `- Rotas já sem dependência própria do backend atual: **${t.independent}**`,
    `- Entradas globais (carregadas em toda página) que ainda usam o SDK no navegador: ${report.globalBrowserSdk.map((x) => `\`${x}\``).join(", ") || "nenhuma"}`,
    "  → enquanto houver entrada global, **todas** as páginas ainda carregam o SDK no navegador.", "",
    "Substitutos: SDK no navegador → `src/lib/backend/cloudflare-client.ts` (sessão por cookie HttpOnly, CSRF, escopo de tenant pela sessão); acesso administrativo no servidor → Worker Cloudflare com D1/R2 (`cloudflare/auth-staging`, `cloudflare/finance-staging`, `cloudflare/core-api-staging`).", "",
    "| Rota | Navegador (SDK) | Servidor (admin) | Middleware sessão | Via módulos |", "|---|---|---|---|---|",
    ...report.routes.map((r) => `| \`${r.route}\` | ${r.browserSdk ? "sim" : "—"} | ${r.serverAdmin ? "sim" : "—"} | ${r.authMiddleware ? "sim" : "—"} | ${r.browserSdkVia.slice(0, 4).map((x) => `\`${x}\``).join(", ")}${r.browserSdkVia.length > 4 ? ` +${r.browserSdkVia.length - 4}` : ""} |`),
    "",
  ];
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  // Default destination keeps `node <script> --check-cloudflare` usable; the gate itself is unchanged.
  const out = args[0] && !args[0].startsWith("--") ? args[0] : "/tmp/route-runtime-inventory.json";
  const report = inventory(process.cwd(),args.includes("--check-cloudflare")?"cloudflare":"legacy");
  writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
  const md = args.indexOf("--md");
  if (md >= 0 && args[md + 1]) writeFileSync(args[md + 1], markdown(report));
  console.log(JSON.stringify(report.totals));
  if (args.includes("--check-cloudflare") && (report.totals.browserSdk > 0 || report.globalBrowserSdk.length > 0)) {
    for(const r of report.routes.filter(r=>r.browserSdk))console.error("Legacy route:",r.route,"via",r.browserSdkVia.join(", "));
    console.error("Legacy global entries:",report.globalBrowserSdk.join(", "));
    console.error(`Cloudflare mode blocked: ${report.totals.browserSdk} routes and ${report.globalBrowserSdk.length} global entries still load the legacy browser SDK.`);
    process.exit(1);
  }
}
