/** Shared build-time backend selection: the inventory and Vite use the SAME concrete paths. */
export function backendEntryAliases(mode) {
  if(mode!=="cloudflare")return {};
  return Object.fromEntries(["rpc-middleware","root-session","dashboard","servers","subscription"].map(name=>["@/lib/backend/selected/"+name,"src/lib/backend/selected/"+name+".cloudflare"+(["dashboard","servers","subscription"].includes(name)?".tsx":".ts")]));
}
