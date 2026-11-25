import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
export const backendRpcMiddleware=[attachSupabaseAuth];
