// Daily reminders use the subscriber's Fortaleza calendar date, not elapsed 24h.
export function reminderPhase(days:number):string|null {
 if(!Number.isInteger(days)||days>7||days< -7)return null;
 return days>0?"due-"+days:days===0?"due-today":"expired-"+Math.abs(days);
}
export function paidReminderKey(subscription:{id:string;expires_at:string},phase:string,chatId:string){
 return "billing:sub:"+subscription.id+":"+new Date(subscription.expires_at).toISOString()+":"+phase+":chat-"+chatId;
}
export function isPaidReminderPhase(phase:unknown):boolean{
 return typeof phase==="string"&&/^(?:due-(?:[1-7]|today)|expired-[1-7])$/.test(phase);
}
export function billingReminderKeyboard(){
 return {inline_keyboard:[
  [{text:"💠 Renovar pelo Telegram (Pix)",callback_data:"billing:pix"}],
  [{text:"🧾 Minha fatura",callback_data:"billing:invoice"},{text:"🌐 Pagar pelo site (opcional)",url:"https://streammonitor.site/app/subscription"}]
 ]};
}
