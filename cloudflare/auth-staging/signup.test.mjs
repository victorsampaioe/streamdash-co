import {describe,it,expect,vi} from "vitest";
import {Miniflare} from "miniflare";
import {readFile} from "node:fs/promises";
import {d1Store} from "./d1-store.mjs";
import {createAuth} from "./auth-core.mjs";
import {signupEnabled,requestSignup,completeSignup} from "./signup.mjs";
const origin="https://signup.test",email="test@example.test";
describe("isolated confirmed signup",()=>{
 it("creates no account before mailbox proof, prevents duplicate identities and assigns only customer role",async()=>{
 const mf=new Miniflare({modules:true,scriptPath:new URL("./worker.mjs",import.meta.url).pathname,d1Databases:{AUTH_DB:"signup-test"}});
 try{
 const db=await mf.getD1Database("AUTH_DB"),schema=await readFile(new URL("./schema.sql",import.meta.url),"utf8");
 for(const sql of schema.replace(/--[^\n]*/g,"").split(";").filter(x=>x.trim()))await db.prepare(sql).run();
 const store=d1Store(db),env={SIGNUP_ENABLED:"true",SIGNUP_ISOLATED_DATABASE:"true",SIGNUP_ORIGIN:origin,ALLOWED_ORIGINS:origin,STAGING_ALLOWED_EMAILS:email,EMAIL:{send:vi.fn(async()=>{})}};
 const request=()=>requestSignup({env,store,origin,email,ip:"192.0.2.1"});
 expect(await request()).toEqual({status:202,body:{ok:true}});
 expect(await request()).toEqual({status:202,body:{ok:true}});
 expect(await store.getUserByEmail(email)).toBeNull();
 const tokens=env.EMAIL.send.mock.calls.map(c=>c[0].text.match(/#token=([A-Za-z0-9_-]{43})/)[1]);
 const results=await Promise.all(tokens.map(token=>completeSignup({env,store,origin,token,password:"synthetic-password"})));
 expect(results.filter(x=>x.status===200)).toHaveLength(1);
 const u=await store.getUserByEmail(email);expect(await store.getRoles(u.id)).toEqual(["customer"]);
 const profile=await store.getProfile(u.id);expect(profile.user_id).toBe(u.id);expect(profile.credits).toBe(0);expect(profile.username).toBe("cliente_"+u.id.replaceAll("-",""));
 expect((await createAuth({store,secret:"synthetic-secret".repeat(4)}).login(email,"synthetic-password")).ok).toBe(true);
 expect((await completeSignup({env,store,origin,token:tokens[0],password:"another-password"})).status).toBe(400);
 expect((await request()).status).toBe(202);expect(env.EMAIL.send).toHaveBeenCalledTimes(2);
 expect(signupEnabled({...env,TRANSFER_ENABLED:"true"},origin)).toBe(false);
 expect(signupEnabled({...env,SIGNUP_ISOLATED_DATABASE:"false"},origin)).toBe(false);
 }finally{await mf.dispose()}
 });
});
