import {eligible} from "./consent.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const uuid=v=>typeof v==="string"&&UUID.test(v);
const text=(v,n,min=0)=>typeof v==="string"&&v.trim().length>=min&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
const host=v=>typeof v==="string"&&v.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+test$/i.test(v);
export function writeEnabled(env,owner){return uuid(owner)&&env.MIGRATION_MCP_DNS_WRITE_PILOT==="true"&&String(env.MIGRATION_MCP_DNS_WRITE_TEST_OWNERS||"").split(",").includes(owner);}
const props={name:{type:"string",minLength:2,maxLength:80},host:{type:"string",description:"Somente domínios reservados .test; nenhuma sondagem real."},description:{type:"string",maxLength:500}};
const id={type:"string",format:"uuid"},revision={type:"integer",minimum:1},request_id={...id,description:"UUID único por operação, reutilizado em retentativas."};
const tool=(name,description,properties,required,destructive=false)=>({name,description,inputSchema:{type:"object",properties,required,additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:destructive,idempotentHint:true,openWorldHint:false}});
export const writeTools=[
 tool("create_dns","Cadastra apenas um servidor sintético na área de testes, sem monitoramento real.",{...props,request_id},["name","host","request_id"]),
 tool("update_dns","Edita somente um servidor sintético próprio; exige revisão atual.",{...props,id,revision,request_id},["id","revision","request_id"]),
 tool("delete_dns","Retira somente um servidor sintético próprio, com confirmação e revisão atual. Não exclui servidores reais.",{id,revision,request_id,confirm:{type:"boolean",const:true}},["id","revision","request_id","confirm"],true)
];
const failure=message=>({content:[{type:"text",text:message}],isError:true});
const output=result=>({content:[{type:"text",text:JSON.stringify(result)}],structuredContent:result});
function validate(name,a){
 if(!a||typeof a!=="object"||Array.isArray(a)||!uuid(a.request_id))return null;
 const fields=name==="create_dns"?["name","host","description","request_id"]:name==="update_dns"?["id","revision","name","host","description","request_id"]:name==="delete_dns"?["id","revision","request_id","confirm"]:null;
 if(!fields||Object.keys(a).some(k=>!fields.includes(k)))return null;
 if(name!=="create_dns"&&(!uuid(a.id)||!Number.isSafeInteger(a.revision)||a.revision<1))return null;
 if(name==="delete_dns")return a.confirm===true?{id:a.id,revision:a.revision,confirm:true}:null;
 if(name==="create_dns"&&(!("name" in a)||!("host" in a)))return null;
 if(name==="update_dns"&&!["name","host","description"].some(k=>k in a))return null;
 if("name" in a&&!text(a.name,80,2)||"host" in a&&!host(a.host)||"description" in a&&!text(a.description,500))return null;
 const normalized={};if(name==="update_dns"){normalized.id=a.id;normalized.revision=a.revision;}
 if("name" in a)normalized.name=a.name.trim();
 if("host" in a)normalized.host=a.host.toLowerCase();
 if("description" in a)normalized.description=a.description.trim();
 return normalized;
}
async function hash(v){return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v))))].map(x=>x.toString(16).padStart(2,"0")).join("");}
export async function readPilotRegistry(env,owner,id){
 if(!writeEnabled(env,owner))throw Error("pilot_disabled");
 const q=env.MIGRATION_DB.prepare("SELECT id,name,host,description,revision,created_at,updated_at FROM migration_mcp_dns_pilot WHERE owner_id=? AND deleted_at IS NULL"+(id?" AND id=?":"")+" ORDER BY name,id LIMIT 21");
 const r=await q.bind(owner,...(id?[id]:[])).all();
 if(!r.success||r.results.length>20)throw Error("pilot_unavailable");
 return r.results.map(x=>({...x,current_status:"unknown",monitoring_enabled:false,mode:"STAGING_SYNTHETIC"}));
}
export async function runWriteTool(env,owner,name,args,scopes,check=eligible){
 if(!writeEnabled(env,owner)||!Array.isArray(scopes)||!scopes.includes("mcp:write")||!await check(env,owner))return failure("Permissão de alteração não disponível.");
 const a=validate(name,args);if(!a)return failure("Parâmetros inválidos; utilize somente domínios .test, UUID de operação e revisão quando exigida.");
 const db=env.MIGRATION_DB,requestId=args.request_id,inputHash=await hash({name,a});
 const lookup=db.prepare("SELECT action,input_hash,result_json FROM migration_mcp_dns_actions_pilot WHERE owner_id=? AND request_id=?").bind(owner,requestId);
 function replay(r){if(!r)return failure("Servidor de teste não encontrado, revisão desatualizada ou limite atingido.");return r.action===name&&r.input_hash===inputHash?output(JSON.parse(r.result_json)):failure("UUID de operação já utilizado com outros parâmetros.");}
 try{
  const old=await lookup.first();if(old)return replay(old);
  const attempt=crypto.randomUUID(),now=new Date().toISOString();
  let result,insert,mutate;
  const guard="EXISTS(SELECT 1 FROM migration_mcp_dns_actions_pilot a WHERE a.owner_id=? AND a.request_id=? AND a.attempt_id=?)";
  const gate="EXISTS(SELECT 1 FROM migration_cutover_control WHERE id=1 AND enabled=0)";
  const audit="INSERT INTO migration_mcp_dns_actions_pilot(owner_id,request_id,action,input_hash,attempt_id,result_json,created_at) SELECT ?,?,?,?,?,?,? WHERE "+gate+" AND ";
  if(name==="create_dns"){
   const id=crypto.randomUUID();result={id,name:a.name,host:a.host,description:a.description??null,revision:1,monitoring_enabled:false,mode:"STAGING_SYNTHETIC"};
   insert=db.prepare(audit+"(SELECT COUNT(*) FROM migration_mcp_dns_pilot WHERE owner_id=? AND deleted_at IS NULL)<20 ON CONFLICT(owner_id,request_id) DO NOTHING").bind(owner,requestId,name,inputHash,attempt,JSON.stringify(result),now,owner);
   mutate=db.prepare("INSERT INTO migration_mcp_dns_pilot(id,owner_id,name,host,description,revision,created_at,updated_at) SELECT ?,?,?,?,?,1,?,? WHERE "+guard).bind(id,owner,a.name,a.host,a.description??null,now,now,owner,requestId,attempt);
  }else{
   const current=await db.prepare("SELECT id,name,host,description,revision FROM migration_mcp_dns_pilot WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL").bind(a.id,owner,a.revision).first();
   if(!current)return replay(await lookup.first());
   result=name==="delete_dns"?{id:a.id,deleted:true,revision:a.revision+1,mode:"STAGING_SYNTHETIC"}:{...current,name:a.name??current.name,host:a.host??current.host,description:a.description??current.description,revision:a.revision+1,monitoring_enabled:false,mode:"STAGING_SYNTHETIC"};
   insert=db.prepare(audit+"EXISTS(SELECT 1 FROM migration_mcp_dns_pilot WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL) ON CONFLICT(owner_id,request_id) DO NOTHING").bind(owner,requestId,name,inputHash,attempt,JSON.stringify(result),now,a.id,owner,a.revision);
   const suffix=" WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL AND "+guard;
   mutate=name==="delete_dns"?db.prepare("UPDATE migration_mcp_dns_pilot SET deleted_at=?,updated_at=?,revision=revision+1"+suffix).bind(now,now,a.id,owner,a.revision,owner,requestId,attempt):db.prepare("UPDATE migration_mcp_dns_pilot SET name=?,host=?,description=?,updated_at=?,revision=revision+1"+suffix).bind(result.name,result.host,result.description,now,a.id,owner,a.revision,owner,requestId,attempt);
  }
  const rows=await db.batch([insert,mutate,lookup]);
  if(rows.length!==3||rows.some(r=>!r.success)||rows[0].meta.changes!==rows[1].meta.changes)return failure("Operação de teste não confirmada.");
  return replay(rows[2].results?.[0]);
 }catch{return failure("Operação de teste indisponível.");}
}
