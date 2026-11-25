import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { analyzeRoute, importsOf } from "./route-runtime-inventory.mjs";

function project(files) {
  const root = mkdtempSync(join(tmpdir(), "inv-"));
  for (const [p, c] of Object.entries(files)) { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), c); }
  return root;
}

describe("route runtime inventory", () => {
  it("uses the same explicit native alias as the build, but never hides another route's SDK",()=>{
    const root=project({
      "src/integrations/supabase/client.ts":"export const sdk=1;",
      "src/lib/backend/selected/rpc-middleware.ts":'import "@/integrations/supabase/client";',
      "src/lib/backend/selected/rpc-middleware.cloudflare.ts":"export const backendRpcMiddleware=[];",
      "src/routes/a.tsx":'import "@/lib/backend/selected/rpc-middleware";',
      "src/routes/b.tsx":'export const load=()=>import("@/integrations/supabase/client");',
    });
    expect(analyzeRoute(root,join(root,"src/routes/a.tsx"),"legacy").browserSdk).toBe(true);
    expect(analyzeRoute(root,join(root,"src/routes/a.tsx"),"cloudflare").browserSdk).toBe(false);
    expect(analyzeRoute(root,join(root,"src/routes/b.tsx"),"cloudflare").browserSdk).toBe(true);
  });
  it("ignores type-only imports", () => {
    expect(importsOf('import type { X } from "@/a"; import { y } from "@/b";', "f.ts").map((x) => x.spec)).toEqual(["@/b"]);
  });
  it("flags a route that reaches the browser SDK through a component", () => {
    const root = project({
      "src/integrations/supabase/client.ts": "export const supabase = 1;",
      "src/components/w.tsx": 'import { supabase } from "@/integrations/supabase/client"; export const W = supabase;',
      "src/routes/a.tsx": 'import { W } from "@/components/w"; export const R = W;',
    });
    const r = analyzeRoute(root, join(root, "src/routes/a.tsx"));
    expect(r.browserSdk).toBe(true);
    expect(r.browserSdkVia).toEqual(["src/components/w.tsx"]);
  });
  it("keeps server-only and dynamically imported admin access out of the browser graph", () => {
    const root = project({
      "src/integrations/supabase/client.server.ts": "export const supabaseAdmin = 1;",
      "src/lib/x.server.ts": 'import { supabaseAdmin } from "@/integrations/supabase/client.server"; export const x = supabaseAdmin;',
      "src/routes/api.ts": 'import { x } from "@/lib/x.server"; export const handler = async () => (await import("@/integrations/supabase/client.server"), x);',
    });
    const r = analyzeRoute(root, join(root, "src/routes/api.ts"));
    expect(r.browserSdk).toBe(false);
    expect(r.serverAdmin).toBe(true);
  });
});
