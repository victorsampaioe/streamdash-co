import {supabase} from "@/integrations/supabase/client";
import type {OAuthClient} from "@/lib/oauth-consent-contract";
export const legacyOAuthAvailable=true;
export async function hasOAuthSession(){const {data}=await supabase.auth.getSession();return Boolean(data.session);}
export function oauth():OAuthClient{return (supabase.auth as unknown as {oauth:OAuthClient}).oauth;}
