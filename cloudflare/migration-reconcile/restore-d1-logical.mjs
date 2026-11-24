// Private logical D1 snapshot and restore drill; data never leaves Cloudflare.
const KEY="migration-drills/2026-11-24/d1-pilot-logical-snapshot-v1.json";
const enc=new TextEncoder();
const sha=async x=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(x)))].map(n=>n.toString(16).padStart(2,"0")).join("");
const qi=x=>'"'+x.replace(/"/g,'""')+'"';
const schemaSQL="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type,name";
const schema=async db=>(await db.prepare(schemaSQL).all()).results;
const rowsSQL=(t,cols)=>"SELECT '('||"+cols.map(c=>{const q=qi(c);return "(CASE typeof("+q+") WHEN 'text' THEN 'CAST(X'''||hex("+q+")||''' AS TEXT)' ELSE quote("+q+") END)"}).join("||','||")+"||')' AS v FROM "+qi(t)+" ORDER BY v";
const checked=xs=>{if(xs.some(x=>!x.success))throw Error("batch_failed");return xs};
async function snapshot(db){
 const s=await schema(db),tables=s.filter(x=>x.type==="table");
 if(!tables.length||tables.some(x=>/CREATE\s+VIRTUAL\s+TABLE/i.test(x.sql)))throw Error("schema_unsupported");
 const cols=checked(await db.batch(tables.map(t=>db.prepare("PRAGMA table_xinfo("+qi(t.name)+")")))).map(x=>x.results.filter(c=>c.hidden===0).map(c=>c.name));
 if(cols.some(c=>!c.length))throw Error("column_inventory");
 const hasSeq=tables.some(t=>/\bAUTOINCREMENT\b/i.test(t.sql));
 const all=checked(await db.batch([db.prepare(schemaSQL),...tables.map((t,i)=>db.prepare(rowsSQL(t.name,cols[i]))),...(hasSeq?[db.prepare("SELECT name,CAST(seq AS TEXT) seq FROM sqlite_sequence ORDER BY name")]:[])]));
 if(JSON.stringify(all[0].results)!==JSON.stringify(s))throw Error("schema_changed");
 return {version:1,schema:s,tables:tables.map((t,i)=>({name:t.name,columns:cols[i],rows:all[i+1].results.map(r=>r.v)})),sequence:hasSeq?all[all.length-1].results:[]};
}
async function restore(db,snap){
 if((await schema(db)).length)throw Error("target_not_empty");
 const sql=["PRAGMA defer_foreign_keys=ON",...snap.schema.filter(x=>x.type==="table").map(x=>x.sql)];
 for(const t of snap.tables){
  const prefix="INSERT INTO "+qi(t.name)+"("+t.columns.map(qi).join(",")+") VALUES ";
  let chunk=prefix;for(const row of t.rows){if(row.length+prefix.length>90000)throw Error("row_too_large");if(chunk.length+row.length+1>90000){sql.push(chunk);chunk=prefix}chunk+=(chunk===prefix?"":",")+row;}if(chunk!==prefix)sql.push(chunk);
 }
 if(snap.sequence.length){sql.push("DELETE FROM sqlite_sequence");for(const x of snap.sequence){if(!/^\d+$/.test(x.seq))throw Error("sequence_invalid");sql.push("INSERT INTO sqlite_sequence(name,seq) VALUES('"+x.name.replace(/'/g,"''")+"',"+x.seq+")")}}
 for(const type of ["index","view","trigger"])sql.push(...snap.schema.filter(x=>x.type===type).map(x=>x.sql));
 if(sql.length>900)throw Error("statement_budget");
 checked(await db.batch(sql.map(x=>db.prepare(x))));
}
async function run(env){
 const report=(status,bytes,digest,detail)=>env.LAB.prepare("INSERT OR REPLACE INTO restore_archive_audit(kind,status,bytes,digest,detail,checked_at) VALUES('d1_logical',?,?,?,?,?)").bind(status,bytes,digest,detail,new Date().toISOString()).run();
 const prev=await env.LAB.prepare("SELECT status FROM restore_archive_audit WHERE kind='d1_logical'").first();
 if(prev?.status==="restore_verified")return;
 let stage="snapshot";
 try{
  let obj=await env.BACKUP_BUCKET.get(KEY),raw;
  if(obj){raw=await obj.text();if(await sha(raw)!==obj.customMetadata?.sha256)throw Error("backup_hash_mismatch")}
  else{const snap=await snapshot(env.SOURCE);raw=JSON.stringify(snap);const digest=await sha(raw);await env.BACKUP_BUCKET.put(KEY,raw,{httpMetadata:{contentType:"application/json"},customMetadata:{sha256:digest}});obj=await env.BACKUP_BUCKET.get(KEY);if(!obj||await sha(await obj.text())!==digest)throw Error("readback_failed")}
  const snap=JSON.parse(raw),digest=await sha(raw),size=enc.encode(raw).byteLength;
  await report("backup_verified",size,digest,JSON.stringify({tables:snap.tables.length,rows:snap.tables.reduce((a,t)=>a+t.rows.length,0)}));
  stage="restore";if(!(await schema(env.TARGET)).length)await restore(env.TARGET,snap);
  stage="verify";const recovered=await snapshot(env.TARGET);
  if(await sha(JSON.stringify(recovered))!==digest)throw Error("restored_content_mismatch");
  const fk=await env.TARGET.prepare("PRAGMA foreign_key_check").all();
  if(!fk.success||fk.results.length)throw Error("foreign_key_check_failed");
  await report("restore_verified",size,digest,JSON.stringify({tables:snap.tables.length,rows:snap.tables.reduce((a,t)=>a+t.rows.length,0),indexes:snap.schema.filter(x=>x.type==="index").length,views:snap.schema.filter(x=>x.type==="view").length,triggers:snap.schema.filter(x=>x.type==="trigger").length,foreign_key_violations:0}));
 }catch(e){const code=String(e?.message||"");const safe=/^[a-z_]{3,50}$/.test(code)?code:"database_or_storage_error";await report("failed",0,null,stage+":"+safe)}
}
export default {async fetch(){return new Response("Not found",{status:404})},async scheduled(_e,env,ctx){ctx.waitUntil(run(env))}};