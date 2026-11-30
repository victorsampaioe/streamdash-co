import {supabase} from "@/integrations/supabase/client";
type SupabaseOAuthAuthorizationDetails = {
  redirect_url?: string | null;
  redirect_to?: string | null;
  client?: { name?: string | null } | null;
  scope?: string[] | null;
};

type SupabaseOAuthResult = {
  data: SupabaseOAuthAuthorizationDetails | null;
  error: { message: string } | null;
};

type SupabaseOAuthClient = {
  getAuthorizationDetails: (authorizationId: string) => Promise<SupabaseOAuthResult>;
  approveAuthorization: (authorizationId: string) => Promise<SupabaseOAuthResult>;
  denyAuthorization: (authorizationId: string) => Promise<SupabaseOAuthResult>;
};

function oauth(): SupabaseOAuthClient {
  return (supabase.auth as unknown as { oauth: SupabaseOAuthClient }).oauth;
}


export const nativeOAuth=false;
export async function hasConsentSession(){const {data}=await supabase.auth.getSession();return !!data.session;}
export async function readConsent(id:string){const {data,error}=await oauth().getAuthorizationDetails(id);if(error)throw error;return data;}
export async function decideConsent(id:string,approve:boolean){return approve?oauth().approveAuthorization(id):oauth().denyAuthorization(id);}
