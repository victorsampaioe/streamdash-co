import { createFileRoute } from "@tanstack/react-router";
import { PAGE_PATHS } from "@/lib/i18n/public-pages";

const LOCALIZED_PATHS = [PAGE_PATHS.home, PAGE_PATHS.apps].flatMap((p) => [p.es, p.en]);

/**
 * Sitemap com páginas públicas que existem no projeto.
 * Não anunciar URLs inexistentes, nem datas de atualização inventadas.
 */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const paths = [
          "/",
          "/ativacao-de-aplicativos",
          "/ativar-ibo-player",
          "/ativar-smartone",
          "/ativar-bob-player",
          "/ativar-9xtream",
          "/ativar-fun-play",
          "/ativar-ibo-smarters",
          "/ativar-fusion-pro-player",
          "/ativacao-aplicativos-telegram",
          "/aplicativos",
          ...LOCALIZED_PATHS,
        ];
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(path => `  <url>
    <loc>https://streammonitor.site${path}</loc>
  </url>`).join("\n")}
</urlset>`;
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
