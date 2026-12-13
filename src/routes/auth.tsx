import {createFileRoute} from "@tanstack/react-router";
import {z} from "zod";
import AuthPage from "@/lib/backend/selected/auth-page";
const searchSchema = z.object({ redirect: z.string().optional(), ref: z.string().regex(/^(?:MES-)?[A-Za-z0-9]{4,16}$/i).optional(), partner: z.string().regex(/^[a-z0-9][a-z0-9-]{1,47}$/).optional(), tab: z.enum(["signin","signup"]).optional() }).partial();

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({ meta: [
    { title: "Entrar ou criar conta — StreamMonitor" },
    { name: "description", content: "Entre ou crie sua conta no StreamMonitor." },
    { property: "og:title", content: "Acesso — StreamMonitor" },
    { property: "og:description", content: "Entre ou crie sua conta no StreamMonitor." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AuthPage,
});
