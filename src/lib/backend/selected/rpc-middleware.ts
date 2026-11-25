import {createMiddleware} from "@tanstack/react-start";
import {legacyBearerHeaders} from "@/lib/backend/legacy-session";
const attachSessionAuth=createMiddleware({type:"function"}).client(async({next})=>next({headers:await legacyBearerHeaders()}));
export const backendRpcMiddleware=[attachSessionAuth];
