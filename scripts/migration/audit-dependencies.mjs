// Local source audit only. Records names/locations, never values, credentials or full fetch URLs.
import ts from "typescript";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative } from "node:path";
import { pathToFileURL } from "node:url";

export function inspectSource(source, file) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const findings = [];
  const add = (node, kind, operation) => findings.push({ file, line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1, kind, operation });
  const chain = (node) => {
    if (ts.isPropertyAccessExpression(node)) return `${chain(node.expression)}.${node.name.text}`;
    if (ts.isIdentifier(node)) return node.text;
    if (ts.isCallExpression(node)) return chain(node.expression);
    return "";
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && /supabase|lovable\.dev/.test(node.moduleSpecifier.text)) add(node, "sdk_import", node.moduleSpecifier.text);
    if (ts.isCallExpression(node)) {
      const name = chain(node.expression), last = name.split(".").at(-1);
      const first = node.arguments[0];
      if (last === "from" || last === "rpc") add(node, last === "from" ? "table_query" : "rpc", first && ts.isStringLiteral(first) ? first.text : "[dynamic: manual review]");
      if (/\.auth\./.test(name)) add(node, "auth", name.split(".auth.")[1]);
      if (/\.storage\./.test(name)) add(node, "storage", last);
      if (/\.functions\.invoke$/.test(name)) add(node, "edge_function", first && ts.isStringLiteral(first) ? first.text : "[dynamic: manual review]");
      if (last === "fetch" && first && /supabase|SUPABASE|\/rest\/v1|\/auth\/v1|\/storage\/v1|\/functions\/v1/.test(first.getText(ast))) add(node, "legacy_fetch", "legacy backend URL expression");
    }
    if (ts.isPropertyAccessExpression(node) && /^VITE_SUPABASE_|^SUPABASE_/.test(node.name.text)) add(node, "configuration", node.name.text);
    if (ts.isElementAccessExpression(node) && node.argumentExpression && ts.isStringLiteral(node.argumentExpression) && /^VITE_SUPABASE_|^SUPABASE_/.test(node.argumentExpression.text)) add(node, "configuration", node.argumentExpression.text);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return findings;
}

export async function audit(root) {
  const findings = [];
  const scan = async (dir) => {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      if (item.name.startsWith(".") || ["node_modules", "dist", "build", "backups"].includes(item.name)) continue;
      const path = resolve(dir, item.name);
      if (item.isDirectory()) await scan(path);
      else if (/\.(tsx?|jsx?|mjs)$/.test(item.name) && !/\.test\.|\.spec\.|\.gen\.|\/integrations\/supabase\/types\.ts$/.test(path)) findings.push(...inspectSource(await readFile(path, "utf8"), relative(root, path)));
    }
  };
  for (const dir of ["src", "cloudflare", "workers", "vps-agent"]) await scan(resolve(root, dir));
  return { generatedAt: new Date().toISOString(), scope: ["src", "cloudflare", "workers", "vps-agent"],
    excludes: ["tests", "generated route tree and DB types", "dependencies", "archives", "SQL: audited separately against source"],
    files: new Set(findings.map(x => x.file)).size,
    counts: Object.fromEntries([...new Set(findings.map(x => x.kind))].sort().map(kind => [kind, findings.filter(x => x.kind === kind).length])),
    tables: [...new Set(findings.filter(x => x.kind === "table_query").map(x => x.operation))].sort(),
    rpcs: [...new Set(findings.filter(x => x.kind === "rpc").map(x => x.operation))].sort(), findings };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const report = await audit(process.cwd());
  const output = process.argv[2];
  if (!output) throw new Error("Provide a report destination inside the project");
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ files: report.files, counts: report.counts, distinctTables: report.tables.length, distinctRpcs: report.rpcs.length }));
}