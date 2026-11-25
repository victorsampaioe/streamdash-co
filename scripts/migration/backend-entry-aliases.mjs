/** Shared build-time backend selection: the inventory and Vite use the SAME concrete paths. */
export function backendEntryAliases(mode) {
  if(mode!=="cloudflare")return {};
  return Object.fromEntries(["rpc-middleware","root-session","dashboard","servers","subscription","auth-page","auth-layout","app-layout","server-detail","admin","alerts","reseller","permissions","telegram-guard","failures","operations","observability","core-logs","evidence","activations","activation-admin","tvplus","radar","public-dns","subscription-hook","reset-password","verify-email"].map(name=>["@/lib/backend/selected/"+name,"src/lib/backend/selected/"+name+".cloudflare"+(["dashboard","servers","subscription","auth-page","auth-layout","app-layout","server-detail","admin","alerts","reseller","telegram-guard","failures","operations","observability","core-logs","evidence","activations","activation-admin","tvplus","radar","public-dns","reset-password","verify-email"].includes(name)?".tsx":".ts")]));
}
