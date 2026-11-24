import { describe, it, expect } from "vitest";
import { inspectSource } from "./audit-dependencies.mjs";

describe("legacy runtime dependency audit", () => {
  it("captures DB, RPC, auth, storage, edge and URL calls without recording values", () => {
    const source = `import {supabase as db} from '@/integrations/supabase/client';
db.from('servers').select('id'); db.rpc('has_role',{});
db.auth.getSession(); db.storage.from('private').download('file');
db.functions.invoke('monitor'); fetch(process.env['SUPABASE_URL']+'/rest/v1/servers');`;
    const result = inspectSource(source, "fixture.ts");
    expect(result.some(x => x.kind === "table_query" && x.operation === "servers")).toBe(true);
    expect(result.some(x => x.kind === "rpc" && x.operation === "has_role")).toBe(true);
    for (const kind of ["sdk_import", "auth", "storage", "edge_function", "legacy_fetch", "configuration"]) expect(result.some(x => x.kind === kind)).toBe(true);
    expect(JSON.stringify(result)).not.toContain("/rest/v1/servers");
  });
  it("exposes dynamic relations for manual review rather than declaring them migrated", () => {
    const result = inspectSource(`db.from(table); db.rpc(name); // db.rpc('comment-not-code')`, "dynamic.ts");
    expect(result).toHaveLength(2);
    expect(result.every(x => x.operation === "[dynamic: manual review]")).toBe(true);
  });
});