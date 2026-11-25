// Private credential envelope verifier. Never logs or stores decrypted credentials.
const dec=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const enc=new TextEncoder();
async function run(env){
 const db=env.PILOT_DB,at=new Date().toISOString();
 const row=await db.prepare("SELECT key_id,public_jwk,status FROM migration_rsa_recipient_readiness WHERE key_id=?").bind(env.KEY_ID).first();
 if(!row)throw Error("missing_recipient");
 let priv;
 try{
  const subtle=crypto.subtle;
  priv=await subtle.importKey("jwk",JSON.parse(env.MIGRATION_RSA_PRIVATE_JWK),{name:"RSA-OAEP",hash:"SHA-256"},false,["unwrapKey"]);
  if(row.status!=="crypto_passed"){
   const pub=await subtle.importKey("jwk",JSON.parse(row.public_jwk),{name:"RSA-OAEP",hash:"SHA-256"},false,["wrapKey"]);
   const aes=await subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt"]);
   const wrapped=await subtle.wrapKey("raw",aes,pub,{name:"RSA-OAEP"});
   const key=await subtle.unwrapKey("raw",wrapped,priv,{name:"RSA-OAEP"},{name:"AES-GCM",length:256},false,["decrypt"]);
   const iv=crypto.getRandomValues(new Uint8Array(12)),aad=enc.encode("streammonitor:synthetic:v1");
   const ct=await subtle.encrypt({name:"AES-GCM",iv,additionalData:aad},aes,enc.encode("synthetic-credential-test"));
   const pt=new Uint8Array(await subtle.decrypt({name:"AES-GCM",iv,additionalData:aad},key,ct));
   let rejected=false;try{await subtle.decrypt({name:"AES-GCM",iv,additionalData:enc.encode("wrong-context")},key,ct)}catch{rejected=true}
   const ok=new TextDecoder().decode(pt)==="synthetic-credential-test"&&rejected;pt.fill(0);
   if(!ok)throw Error("self_test_failed");
   await db.prepare("UPDATE migration_rsa_recipient_readiness SET status='crypto_passed',tested_at=? WHERE key_id=?").bind(at,env.KEY_ID).run();
  }
 }catch(e){await db.prepare("UPDATE migration_rsa_recipient_readiness SET status='crypto_failed',tested_at=? WHERE key_id=?").bind(at,env.KEY_ID).run();return {status:"crypto_failed"}}
 const flags=await db.prepare("SELECT (SELECT enabled FROM migration_cutover_control WHERE id=1) cutover,(SELECT enabled FROM migration_rsa_export_control WHERE id=1) enabled").first();
 if(flags?.cutover!==0||flags?.enabled!==1)return {status:"disabled"};
 const rows=await db.prepare("SELECT server_id,source_updated_at,sealed_json FROM migration_rsa_export_stage WHERE recipient_key_id=? AND verification_status='pending' ORDER BY server_id LIMIT 50").bind(env.KEY_ID).all();
 let verified=0,failed=0;
 for(const r of rows.results||[]){
  let ok=false;
  try{
   const x=JSON.parse(r.sealed_json);
   if(x.server_id!==r.server_id||x.algorithm!=="RSA-OAEP-256+A256GCM"||(!x.username&&!x.password))throw Error("envelope_invalid");
   const key=await crypto.subtle.unwrapKey("raw",dec(x.wrapped_key_b64),priv,{name:"RSA-OAEP"},{name:"AES-GCM",length:256},false,["decrypt"]);
   for(const field of ["username","password"]){
    if(x[field]===null)continue;
    const iv=dec(x[field].iv_b64);if(iv.length!==12)throw Error("invalid_iv");
    const pt=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:enc.encode("streammonitor:export:server:"+r.server_id+":"+field+":v1")},key,dec(x[field].ciphertext_b64)));
    try{new TextDecoder("utf-8",{fatal:true}).decode(pt)}finally{pt.fill(0)}
   }
   ok=true;
  }catch{}
  await db.prepare("UPDATE migration_rsa_export_stage SET verification_status=?,verified_at=? WHERE server_id=? AND source_updated_at=? AND recipient_key_id=? AND verification_status='pending'").bind(ok?"verified":"failed",at,r.server_id,r.source_updated_at,env.KEY_ID).run();
  if(ok)verified++;else failed++;
 }
 return {status:"completed",verified,failed};
}
export default {async fetch(){return new Response("Not found",{status:404});},async scheduled(_e,env,ctx){ctx.waitUntil(run(env).catch(()=>{}));}};