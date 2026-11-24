const BACKUP="isolated-backup/database_export_19_11_26/293ac9bcc67da8a73b070da9e6c4a8339e63cf7b9c0707f891c585e1d2050e8b/streamdash-co_261119.backup";
const SQL="migration-drills/2026-11-24/d1-migration-pilot-full-v2.sql";
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function audit(env){
 const db=env.LAB;
 const report=async(kind,status,bytes,digest,detail)=>db.prepare("INSERT OR REPLACE INTO restore_archive_audit(kind,status,bytes,digest,detail,checked_at) VALUES(?,?,?,?,?,?)").bind(kind,status,bytes,digest,detail,new Date().toISOString()).run();
 const prev=await db.prepare("SELECT status FROM restore_archive_audit WHERE kind='postgres_archive'").first();
 if(!prev||prev.status!=="read_verified"){
 try{
 const object=await env.BACKUP_BUCKET.get(BACKUP);
 if(!object||object.size!==456503697)throw Error("backup_size_mismatch");
 const ds=new crypto.DigestStream("SHA-256");const reader=object.body.getReader(),writer=ds.getWriter();let count=0,first;
 while(true){const {done,value}=await reader.read();if(done)break;if(!first)first=value.slice(0,8);count+=value.byteLength;await writer.write(value);}
 await writer.close();const digest=hex(await ds.digest);const magic=new TextDecoder().decode(first.slice(0,5));
 if(count!==object.size)throw Error("archive_truncated");
 await report("postgres_archive","read_verified",count,digest,magic==="PGDMP"?"postgres_custom_archive":"format_unconfirmed");
 }catch{await report("postgres_archive","failed",0,null,"archive_read_failed")}
 }
 const done=await db.prepare("SELECT status FROM restore_archive_audit WHERE kind='d1_sql'").first();
 if(done?.status==="read_verified")return;
 try{
 const r=await fetch(env.EXPORT_URL,{redirect:"error",cache:"no-store"});
 if(!r.ok)throw Error("export_http_"+r.status);
 const b=await r.arrayBuffer();if(b.byteLength===0||b.byteLength>20000000)throw Error("export_size");
 const sha=hex(await crypto.subtle.digest("SHA-256",b));
 const md5=hex(await crypto.subtle.digest("MD5",b));
 await env.BACKUP_BUCKET.put(SQL,b,{httpMetadata:{contentType:"application/octet-stream"},customMetadata:{sha256:sha,md5}});
 const result=await env.BACKUP_BUCKET.get(SQL);if(!result||result.size!==b.byteLength)throw Error("readback_size");
 const read=await result.arrayBuffer();if(hex(await crypto.subtle.digest("SHA-256",read))!==sha)throw Error("readback_hash");
 await report("d1_sql","read_verified",b.byteLength,sha,md5);
 }catch(e){const reason=String(e?.message||"");await report("d1_sql","failed",0,null,/^export_http_\d{3}$/.test(reason)?reason:"export_read_failed")}
}
export default {async fetch(){return new Response("Not found",{status:404})},async scheduled(_e,env,ctx){ctx.waitUntil(audit(env))}};