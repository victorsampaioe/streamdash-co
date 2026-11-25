import {compare,hashSync} from "./bcrypt.mjs";
import {WorkerEntrypoint} from "cloudflare:workers";
const DUMMY="$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";
const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
const validHash=s=>typeof s==="string"&&/^\$2a\$10\$[./A-Za-z0-9]{53}$/.test(s);
const eligibleSql="SELECT s.user_id,s.source_version,s.ciphertext_b64 FROM migration_auth_rsa_stage s JOIN migration_auth_accounts_stage a ON a.user_id=s.user_id JOIN migration_auth_pilot_allowlist l ON l.user_id=a.user_id WHERE a.email=? COLLATE NOCASE AND a.email_confirmed=1 AND a.disabled=0 AND s.verification_status='verified' AND s.recipient_key_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=a.user_id) AND (SELECT count(*) FROM migration_module_audit WHERE module IN ('auto_shadow_auth_users','auto_shadow_profiles','auto_shadow_roles') AND status='metadata_synced' AND last_checked_at>=datetime('now','-30 minutes'))=3 AND EXISTS(SELECT 1 FROM migration_cutover_control WHERE id=1 AND enabled=0) AND EXISTS(SELECT 1 FROM migration_auth_staging_control WHERE id=1 AND enabled=1) AND EXISTS(SELECT 1 FROM migration_password_pilot_control WHERE id=1 AND enabled=1 AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
export class PasswordVerifier extends WorkerEntrypoint{
 async check(email,password){
  if(typeof email!=="string"||email.length>254||typeof password!=="string"||!password||enc.encode(password).length>72)return {ok:false};
  const db=this.env.PILOT_DB;let row,pt,stored=DUMMY,valid=false;
  try{
   row=await db.prepare(eligibleSql).bind(email,this.env.KEY_ID).first();
   if(row){
    const key=await crypto.subtle.importKey("jwk",{...JSON.parse(this.env.MIGRATION_RSA_PRIVATE_JWK),key_ops:["decrypt"]},{name:"RSA-OAEP",hash:"SHA-256"},false,["decrypt"]);
    pt=new Uint8Array(await crypto.subtle.decrypt({name:"RSA-OAEP"},key,Uint8Array.from(atob(row.ciphertext_b64),c=>c.charCodeAt(0))));
    const prefix="sm-auth-v1|"+row.user_id+"|"+row.source_version+"|",payload=dec.decode(pt);
    if(payload.startsWith(prefix)&&validHash(payload.slice(prefix.length))){stored=payload.slice(prefix.length);valid=true}
   }
   const matches=await compare(password,stored);
   return valid&&matches?{ok:true,userId:row.user_id,sourceVersion:row.source_version}:{ok:false};
  }catch{return {ok:false}}finally{pt?.fill(0)}
 }
}
export async function bcryptSelfTest(env){
 const db=env.PILOT_DB;const previous=await db.prepare("SELECT status FROM migration_password_crypto_test WHERE id=1").first();if(previous?.status==="passed")return;
 const phrase="synthetic-fixture-only-2026";
 const fixture=hashSync(phrase,"$2a$10$N9qo8uLOickgx2ZMRZoMye");
 const checks={format:validHash(fixture),correct:await compare(phrase,fixture),incorrect:!await compare("wrong-fixture",fixture),differentSalt:fixture!==hashSync(phrase,"$2a$10$abcdefghijklmnopqrstuu")};
 const status=Object.values(checks).every(Boolean)?"passed":"failed";
 await db.prepare("INSERT OR REPLACE INTO migration_password_crypto_test(id,status,evidence,checked_at) VALUES(1,?,?,?)").bind(status,JSON.stringify(checks),new Date().toISOString()).run();
}