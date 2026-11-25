import {createFileRoute} from "@tanstack/react-router";
import PublicDnsList from "@/lib/backend/selected/public-dns";

export const Route = createFileRoute("/dns")({
  head: () => ({
    meta: [
      { title: "DNS Monitoradas | StreamMonitor" },
      { name: "description", content: "Lista pública das DNS monitoradas em tempo real pelo StreamMonitor." },
      { property: "og:title", content: "DNS Monitoradas | StreamMonitor" },
      { property: "og:description", content: "Lista pública das DNS monitoradas em tempo real pelo StreamMonitor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicDnsList,
});

