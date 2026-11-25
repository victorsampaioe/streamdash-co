import { createFileRoute } from "@tanstack/react-router";
import VerifyEmail from "@/lib/backend/selected/verify-email";
import { z } from "zod";

const search = z.object({ email: z.string().email().optional() }).partial();

export const Route = createFileRoute("/verify-email")({
  validateSearch: search,
  head: () => ({
    meta: [
      { title: "Verifique seu e-mail — StreamMonitor" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerifyEmail,
});
