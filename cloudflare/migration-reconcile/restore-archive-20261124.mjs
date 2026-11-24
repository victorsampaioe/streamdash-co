const KEY="isolated-backup/database_export_24_11_26/6191a1d0a2c33fcbfcd8720cb0b3060b3fa3322015f0d1d1f4327b334a53d7b5/streamdash-co_261124.backup";
async function verify(env){
 const db=env.LAB,kind="postgres_archive_20261124";
 const existing=await db.prepare("SELECT status FROM restore_archive_audit WHERE kind=?").bind(kind).first();
 if(existing?.status==="read_verified")return;
 const report=(status,bytes,digest,detail)=>db.prepare("INSERT OR REPLACE INTO restore_archive_audit(kind,status,bytes,digest,detail,checked_at) VALUES(?,?,?,?,?,?)").bind(kind,status,bytes,digest,detail,new Date().toISOString()).run();
 try{
  const o=await env.BACKUP_BUCKET.get(KEY);
  if(!o||o.size!==553655849)throw Error("size_mismatch");
  const ds=new crypto.DigestStream("SHA-256"),reader=o.body.getReader(),writer=ds.getWriter();let count=0,first;
  while(true){const {done,value}=await reader.read();if(done)break;if(!first)first=value.slice(0,8);count+=value.byteLength;await writer.write(value);}
  await writer.close();
  if(count!==o.size||!first||new TextDecoder().decode(first.slice(0,5))!=="PGDMP")throw Error("archive_format_or_size_mismatch");
  const digest=[...new Uint8Array(await ds.digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
  await report("read_verified",count,digest,"postgres_custom_archive; full R2 read, not a PostgreSQL restore");
 }catch(e){await report("failed",0,null,"archive_verification_failed")}
}
export default {async fetch(){return new Response("Not found",{status:404})},async scheduled(_e,env,ctx){ctx.waitUntil(verify(env))}};