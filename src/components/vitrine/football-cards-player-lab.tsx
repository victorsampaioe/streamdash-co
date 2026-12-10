import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { FootballMatch, FootballPlayer } from "@/lib/vitrine-football.functions";
import { getVitrineSpotlightRoster, getVitrineSpotlightCutout } from "@/lib/vitrine-football.functions";
import { footballTeamNamePtBR } from "@/lib/vitrine-football-ptbr";
import { renderCardsPlayerPoster, CARDS_MAX_GAMES } from "@/lib/vitrine-football-cards-poster";
import { pickSpotlightMatches } from "@/components/vitrine/football-player-spotlight-lab";

/**
 * ADMIN LAB — card list ("league · time" tab, red card with crests, dark channel block)
 * plus a player cutout (TheSportsDB) from the day's main game. Not shown to resellers.
 */
type Props = { matches: FootballMatch[]; day: string; logo: string; contact: string; accent: string; crestImages: Record<string, string> };

export function FootballCardsPlayerLab({ matches, day, logo, contact, accent, crestImages }: Props) {
  const rosterFn = useServerFn(getVitrineSpotlightRoster);
  const cutoutFn = useServerFn(getVitrineSpotlightCutout);
  const ordered = useMemo(() => pickSpotlightMatches(matches), [matches]);
  const [featuredId, setFeaturedId] = useState("");
  const featured = ordered.find((m) => m.id === featuredId) || ordered[0];
  const games = useMemo(() => {
    const rest = ordered.filter((m) => m.id !== featured?.id);
    return (featured ? [featured, ...rest] : rest).slice(0, CARDS_MAX_GAMES).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  }, [ordered, featured]);
  const [players, setPlayers] = useState<FootballPlayer[]>([]);
  const [playerId, setPlayerId] = useState("");
  const [premium, setPremium] = useState<boolean | null>(null);
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [useBg, setUseBg] = useState(true);

  useEffect(() => {
    if (!featured) return;
    let off = false;
    setPlayers([]); setPlayerId(""); setImage(""); setMsg("Buscando jogadores…");
    rosterFn({ data: { teams: [featured.home, featured.away] } }).then((r) => {
      if (off) return;
      const list = [...(r.players[featured.home] || []), ...(r.players[featured.away] || [])];
      setPremium(Boolean((r as { premium?: boolean }).premium));
      setPlayers(list); setPlayerId(list[0]?.id || "");
      setMsg(list.length ? "" : "Nenhum jogador com PNG encontrado para esse jogo. A arte sai sem jogador.");
    }).catch(() => !off && setMsg("Não consegui consultar o TheSportsDB agora."));
    return () => { off = true; };
  }, [featured?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function generate() {
    setBusy(true); setMsg("");
    try {
      const p = players.find((x) => x.id === playerId);
      const cut = p ? await cutoutFn({ data: { url: p.image } }).then((r) => r.dataUrl).catch(() => "") : "";
      setImage(await renderCardsPlayerPoster({ games, day, accent, logo, contact, crestImages, featured, background: useBg ? "/arts/cards-bg-red.jpg" : undefined,
        player: cut && p ? { image: cut, name: p.name, team: p.team || "" } : null }));
      if (p && !cut) setMsg("A foto do jogador não carregou; arte gerada sem ele.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falha ao gerar."); }
    finally { setBusy(false); }
  }

  if (!ordered.length) return null;
  return <Card className="space-y-4 border-fuchsia-500/40 p-4">
    <div>
      <h2 className="font-bold text-fuchsia-400">🧪 Teste (só admin) · Cards com jogador</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Modelo em cards com o jogador em PNG do jogo principal (TheSportsDB). Revendas não veem este bloco.
        {premium === false && " Usando a chave grátis: só ~10 jogadores por time (ordem alfabética), então o craque pode não aparecer."}
      </p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Jogo principal
        <select className="mt-1 w-full rounded-md border bg-background p-2" value={featured?.id || ""} onChange={(e) => setFeaturedId(e.target.value)}>
          {ordered.map((m) => <option key={m.id} value={m.id}>{footballTeamNamePtBR(m.home)} x {footballTeamNamePtBR(m.away)} · {m.time}</option>)}
        </select>
      </label>
      <label className="text-sm">Jogador
        <select className="mt-1 w-full rounded-md border bg-background p-2" value={playerId} onChange={(e) => setPlayerId(e.target.value)} disabled={!players.length}>
          {!players.length && <option value="">Sem jogador</option>}
          {players.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.team} · {p.position}</option>)}
        </select>
      </label>
    </div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={useBg} onChange={(e) => setUseBg(e.target.checked)} /> Fundo de estádio vermelho</label>
    <Button onClick={generate} disabled={busy}>{busy ? "Gerando…" : "Gerar arte de teste"}</Button>
    {msg && <p className="text-sm text-amber-400">{msg}</p>}
    {image && <div className="space-y-2">
      <img src={image} alt="Prévia da arte em cards com jogador" className="w-full max-w-md rounded-lg border" />
      <a href={image} download={`jogos-cards-${day}.jpg`} className="text-sm text-sky-400 underline">Baixar JPG</a>
    </div>}
  </Card>;
}
