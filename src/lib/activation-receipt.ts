export type ActivationReceiptData={appName:string;mac:string;createdAt:number;expiresAt:string|null;status:string};
/** Expiry is supplied by the license provider, never inferred from the Pix or purchase date. */
export function activationExpiryLabel(value:string|null):string{
 if(!value)return "Não informada pelo fornecedor";
 const raw=value.trim();
 const iso=/^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(raw);
 const br=/^(\d{2})\/(\d{2})\/(\d{4})(?:$|[T\s])/.exec(raw);
 const parts=iso?[iso[1],iso[2],iso[3]]:br?[br[3],br[2],br[1]]:null;
 if(!parts)return "Não informada pelo fornecedor";
 const [y,m,d]=parts.map(Number),date=new Date(Date.UTC(y,m-1,d));
 if(date.getUTCFullYear()!==y||date.getUTCMonth()+1!==m||date.getUTCDate()!==d)return "Não informada pelo fornecedor";
 return parts[2]+"/"+parts[1]+"/"+parts[0];
}
export function activationRequestedLabel(value:number):string{
 return Number.isFinite(value)&&Number.isFinite(new Date(value).getTime())
 ?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Fortaleza",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})
 :"Não informado";
}
export function activationReceiptText(item:ActivationReceiptData):string|null{
 if(item.status!=="activated")return null;
 return ["Aplicativo ativado com sucesso!","","App ativado: "+item.appName,(item.mac.includes("@")?"Gmail: ":"MAC: ")+item.mac,"Solicitado em: "+activationRequestedLabel(item.createdAt),"Data de expiração: "+activationExpiryLabel(item.expiresAt)].join("\n");
}
