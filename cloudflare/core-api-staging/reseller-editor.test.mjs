import {describe,it,expect,vi} from "vitest";
import {validateEditor,validateServerPatch,handleResellerEditor} from "./reseller-editor.mjs";
const owner="11111111-2222-4333-8444-555555555555",server="22222222-3333-4444-8555-666666666666";
describe("native reseller editor",()=>{
 it("allows only the display fields, not server credentials or owner changes",()=>{
 expect(validateServerPatch({show_on_reseller_page:false,public_display_name:"TV"})).toEqual({show_on_reseller_page:false,public_display_name:"TV"});
 expect(()=>validateServerPatch({owner_id:owner})).toThrow("invalid_patch");
 expect(()=>validateServerPatch({host:"private"})).toThrow("invalid_patch");
 });
 it("rejects duplicate and invalid help memberships, strips caller ownership",()=>{
 const p={slug:"minha-revenda",display_name:"Minha Revenda",tagline:"Ajuda",logo_url:null,whatsapp:null,enabled:true,selected:[server],owner_id:owner};
 expect(validateEditor("help",p)).not.toHaveProperty("owner_id");
 expect(()=>validateEditor("help",{...p,selected:[server,server]})).toThrow("invalid_settings");
 expect(()=>validateEditor("help",{...p,logo_url:"javascript:alert(1)"})).toThrow("invalid_logo");
 });
 it("preserves explicit public status settings and validates slugs",()=>{
 const p={slug:"minha-revenda",display_name:"Minha Revenda",description:"Status",is_public:false};
 expect(validateEditor("status",p)).toEqual(p);
 expect(()=>validateEditor("status",{...p,slug:"../admin"})).toThrow("invalid_settings");
 });
 it("rejects anonymous requests and caller-provided tenant filters",async()=>{
 const u=new URL("https://staging.streammonitor.site/cf-api/v1/reseller-editor/help");
 const env={CORE:{fetch:vi.fn(async()=>new Response(null,{status:401}))},MIGRATION_DB:{prepare:vi.fn()}};
 expect((await handleResellerEditor(new Request(u),env,u)).status).toBe(401);
 expect(env.MIGRATION_DB.prepare).not.toHaveBeenCalled();
 const q=new URL(u+"?owner_id="+owner);
 expect((await handleResellerEditor(new Request(q),env,q)).status).toBe(400);
 });
});
