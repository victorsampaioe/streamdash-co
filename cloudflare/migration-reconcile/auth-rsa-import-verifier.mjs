// Private migration verification. No public API, no plaintext credential persistence.
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const decoder=new TextDecoder("utf-8",{fatal:true});
export async function verifyAuthImport(env){
 const db=env.PILOT_DB;
 if(!db)return;
 const cfg=await db.prepare("SELECT * FROM migration_auth_rsa_import_control WHERE id=1").first();
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(!cfg||gate?.enabled!==0||cfg.key_id!==env.KEY_ID)return;
 const key=await crypto.subtle.importKey("jwk",{...JSON.parse(env.MIGRATION_RSA_PRIVATE_JWK),key_ops:["decrypt"]},{name:"RSA-OAEP",hash:"SHA-256"},false,["decrypt"]);
 const open=async ciphertext=>new Uint8Array(await crypto.subtle.decrypt({name:"RSA-OAEP"},key,bytes(ciphertext)));
 if(cfg.synthetic_status!=="passed"){
  let pass=false,pt;
  try{pt=await open(cfg.synthetic_ciphertext_b64);pass=decoder.decode(pt)==="sm-auth-migration-self-test-v1";}catch{}finally{pt?.fill(0)}
  await db.prepare("UPDATE migration_auth_rsa_import_control SET synthetic_status=?,checked_at=? WHERE id=1").bind(pass?"passed":"failed",new Date().toISOString()).run();
  if(!pass)return;
 }
 if(cfg.enabled!==1)return;
 const rows=await db.prepare("SELECT s.user_id,s.source_version,s.ciphertext_b64,s.recipient_key_id FROM migration_auth_rsa_stage s JOIN migration_auth_accounts_stage a ON a.user_id=s.user_id WHERE s.verification_status='pending' AND s.recipient_key_id=? AND a.disabled=0 AND a.email_confirmed=1 AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=s.user_id) ORDER BY s.user_id LIMIT 100").bind(env.KEY_ID).all();
 for(const r of rows.results||[]){
  let ok=false,pt;
  try{
   pt=await open(r.ciphertext_b64);
   const payload=decoder.decode(pt);
   const prefix="sm-auth-v1|"+r.user_id+"|"+r.source_version+"|";
   ok=payload.startsWith(prefix)&&/^\$2a\$(?:0[4-9]|[12][0-9]|3[01])\$[./A-Za-z0-9]{53}$/.test(payload.slice(prefix.length));
  }catch{}finally{pt?.fill(0)}
  await db.prepare("UPDATE migration_auth_rsa_stage SET verification_status=?,verified_at=? WHERE user_id=? AND source_version=? AND ciphertext_b64=? AND verification_status='pending'").bind(ok?"verified":"failed",new Date().toISOString(),r.user_id,r.source_version,r.ciphertext_b64).run();
 }
}