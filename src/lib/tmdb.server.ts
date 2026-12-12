// Server-only: cliente da API TMDB (chave nunca vai para o browser).

const BASE = "https://api.themoviedb.org/3";

export const TMDB_IMG = "https://image.tmdb.org/t/p";

export type TmdbMediaType = "movie" | "tv";

export type TmdbCard = {
  media_type: TmdbMediaType;
  tmdb_id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  release_date: string | null;
};

export type TmdbDetail = TmdbCard & {
  genres: string[];
  runtime_minutes: number | null;
  countries: string[];
  director: string | null;
  cast: string[];
  seasons: number | null;
};

function apiKey() {
  const key = process.env["TMDB_API_KEY"];
  if (!key) throw new Error("TMDB_API_KEY não configurada. Cadastre a chave da API TMDB para usar a Inteligência de Conteúdo.");
  return key;
}

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  url.searchParams.set("api_key", apiKey());
  url.searchParams.set("language", "pt-BR");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${await res.text().catch(() => "")}`.slice(0, 300));
  return (await res.json()) as T;
}

type RawItem = {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
};

function toCard(raw: RawItem, media: TmdbMediaType): TmdbCard {
  return {
    media_type: media,
    tmdb_id: raw.id,
    title: raw.title ?? raw.name ?? "",
    original_title: raw.original_title ?? raw.original_name ?? raw.title ?? raw.name ?? "",
    overview: raw.overview ?? "",
    poster_path: raw.poster_path ?? null,
    backdrop_path: raw.backdrop_path ?? null,
    vote_average: Math.round((raw.vote_average ?? 0) * 10) / 10,
    release_date: raw.release_date || raw.first_air_date || null,
  };
}

export type TmdbFeed = "movie_recent" | "movie_upcoming" | "movie_popular" | "tv_recent" | "tv_popular" | "trending" | "movies" | "series";

const FEEDS: Record<TmdbFeed, { path: string; media: TmdbMediaType }> = {
  movie_recent: { path: "/movie/now_playing", media: "movie" },
  movie_upcoming: { path: "/movie/upcoming", media: "movie" },
  movie_popular: { path: "/movie/popular", media: "movie" },
  tv_recent: { path: "/tv/on_the_air", media: "tv" },
  tv_popular: { path: "/tv/popular", media: "tv" },
  // Compatibilidade com os feeds usados pela home e pelo Stream Play.
  trending: { path: "/trending/all/week", media: "movie" },
  movies: { path: "/movie/popular", media: "movie" },
  series: { path: "/tv/popular", media: "tv" },
};

export async function fetchFeed(feed: TmdbFeed, page = 1): Promise<TmdbCard[]> {
  const cfg = FEEDS[feed];
  const data = await tmdb<{ results: (RawItem & { media_type?: string })[] }>(
    cfg.path, { page: String(page), region: "BR" },
  );
  if (feed === "trending") {
    // /trending/all inclui pessoas; não são cartões de filme ou série.
    return (data.results ?? [])
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .map((r) => toCard(r, r.media_type as TmdbMediaType));
  }
  return (data.results ?? []).map((r) => toCard(r, cfg.media));
}

export async function searchTmdb(query: string): Promise<TmdbCard[]> {
  const data = await tmdb<{ results: (RawItem & { media_type?: string })[] }>("/search/multi", {
    query,
    page: "1",
    include_adult: "false",
  });
  return (data.results ?? [])
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .map((r) => toCard(r, r.media_type as TmdbMediaType));
}

export async function fetchDetail(media: TmdbMediaType, id: number): Promise<TmdbDetail> {
  const raw = await tmdb<
    RawItem & {
      genres?: { name: string }[];
      runtime?: number;
      episode_run_time?: number[];
      production_countries?: { name: string }[];
      origin_country?: string[];
      number_of_seasons?: number;
      credits?: {
        cast?: { name: string }[];
        crew?: { name: string; job?: string }[];
      };
      created_by?: { name: string }[];
    }
  >(`/${media}/${id}`, { append_to_response: "credits" });

  const crew = raw.credits?.crew ?? [];
  const director =
    crew.find((c) => c.job === "Director")?.name ??
    raw.created_by?.[0]?.name ??
    null;

  return {
    ...toCard(raw, media),
    genres: (raw.genres ?? []).map((g) => g.name),
    runtime_minutes: raw.runtime ?? raw.episode_run_time?.[0] ?? null,
    countries: (raw.production_countries ?? []).map((c) => c.name).concat(raw.production_countries?.length ? [] : raw.origin_country ?? []),
    director,
    cast: (raw.credits?.cast ?? []).slice(0, 8).map((c) => c.name),
    seasons: raw.number_of_seasons ?? null,
  };
}

/** Extra official TMDB media assets, Brazilian age rating and legitimate
 * YouTube trailer REFERENCES (no YouTube download or stream extraction). */
export async function fetchCinematicExtras(media: TmdbMediaType,id:number){
  if(!Number.isInteger(id)||id<=0)throw new Error("ID TMDB inválido.");
  type Video={key?:string;site?:string;type?:string;official?:boolean;iso_639_1?:string;iso_3166_1?:string;name?:string};
  type ExtraRaw={
    backdrop_path?:string|null;poster_path?:string|null;
    images?:{backdrops?:{file_path:string;vote_average?:number;width?:number;height?:number}[]};
    videos?:{results?:Video[]};
    release_dates?:{results?:{iso_3166_1:string;release_dates?:{certification?:string}[]}[]};
    content_ratings?:{results?:{iso_3166_1:string;rating?:string}[]};
  };
  const raw=await tmdb<ExtraRaw>(`/${media}/${id}`,{
    append_to_response:"images,videos,release_dates,content_ratings",
    include_image_language:"pt,null,en",
  });
  const paths=[raw.backdrop_path,...(raw.images?.backdrops??[])
    .filter(x=>typeof x.file_path==="string"&&x.file_path.startsWith("/"))
    .sort((a,b)=>(b.vote_average??0)-(a.vote_average??0))
    .map(x=>x.file_path)].filter((x):x is string=>!!x);
  const backdrops=[...new Set(paths)].slice(0,8);
  const clips=(raw.videos?.results??[])
    .filter(x=>x.site==="YouTube"&&x.type==="Trailer"&&/^[a-zA-Z0-9_-]{11}$/.test(x.key??""))
    .sort((a,b)=>{
      const rank=(x:Video)=>(x.iso_639_1==="pt"?10:0)+(x.iso_3166_1==="BR"?5:0)+(x.official?3:0);
      return rank(b)-rank(a);
    });
  const trailer=clips[0]??null;
  const certificate=media==="movie"
   ?(raw.release_dates?.results??[]).find(x=>x.iso_3166_1==="BR")?.release_dates?.find(x=>x.certification)?.certification
   :(raw.content_ratings?.results??[]).find(x=>x.iso_3166_1==="BR")?.rating;
  return {
    backdrops,
    poster_path:raw.poster_path??null,
    classification:certificate||null,
    trailer:trailer?{provider:"YouTube" as const,key:trailer.key!,official:trailer.official===true,language:trailer.iso_639_1??null,name:trailer.name??"Trailer"}:null,
    // Alternative official TMDB-referenced trailers help when a publisher
    // restricts embedding of one specific YouTube upload.
    trailers:clips.slice(0,8).map(x=>({
      provider:"YouTube" as const,
      key:x.key!,
      official:x.official===true,
      language:x.iso_639_1??null,
      name:x.name??"Trailer",
    })),
  };
}

/** Date-bounded upcoming titles, never generic popular or already released titles.
 * Movie dates are for BR when available; series first-air dates are international.
 */
export async function fetchUpcomingVitrineTitles(media:TmdbMediaType):Promise<TmdbCard[]>{
 const today=new Date().toLocaleDateString("sv-SE",{timeZone:"America/Fortaleza"});
 const future=new Date(Date.now()+90*86400000).toLocaleDateString("sv-SE",{timeZone:"America/Fortaleza"});
 const bounds:Record<string,string>=media==="movie"
 ?{region:"BR", "release_date.gte":today,"release_date.lte":future,with_release_type:"2|3|4"}
 :{"first_air_date.gte":today,"first_air_date.lte":future};
 const params:Record<string,string>={...bounds,sort_by:"popularity.desc",include_adult:"false",page:"1"};
 const data=await tmdb<{results:RawItem[]}>(`/discover/${media}`,params);
 return (data.results??[]).map(raw=>toCard(raw,media)).filter(x=>x.title&&x.release_date&&x.release_date>=today&&x.release_date<=future&&(x.backdrop_path||x.poster_path)).slice(0,12);
}


/** Official detail and cast for the admin-only Showcase template. */
export async function fetchCinematicShowcase(media:TmdbMediaType,id:number){
  type Raw=RawItem&{genres?:{name:string}[];vote_count?:number;popularity?:number;number_of_seasons?:number;number_of_episodes?:number;runtime?:number;credits?:{cast?:{name?:string;character?:string;profile_path?:string|null}[]};images?:{backdrops?:{file_path?:string}[]}};
  const raw=await tmdb<Raw>(`/${media}/${id}`,{append_to_response:"credits,images",include_image_language:"pt,null,en"});
  const path=(v:unknown)=>typeof v==="string"&&/^\/[a-z0-9/_.-]+$/i.test(v)?v:null;
  const poster=path(raw.poster_path);
  const backgrounds=[raw.backdrop_path,...(raw.images?.backdrops??[]).map(x=>x.file_path)].map(path).filter((v):v is string=>!!v&&v!==poster);
  return {id,media,poster,backdrops:[...new Set(backgrounds)].slice(0,8),title:raw.title??raw.name??"",overview:raw.overview??"",year:(raw.release_date||raw.first_air_date||"").slice(0,4),genres:(raw.genres??[]).map(x=>x.name).slice(0,4),
    rating:typeof raw.vote_average==="number"&&raw.vote_average>0&&raw.vote_average<=10&&(raw.vote_count??0)>0?raw.vote_average:null,
    popularity:typeof raw.popularity==="number"&&Number.isFinite(raw.popularity)&&raw.popularity>=0?raw.popularity:null,
    seasons:media==="tv"?raw.number_of_seasons??null:null,episodes:media==="tv"?raw.number_of_episodes??null:null,runtime:media==="movie"?raw.runtime??null:null,
    cast:(raw.credits?.cast??[]).filter(x=>!!x.name).slice(0,5).map(x=>({name:x.name!,character:x.character??"",profile:path(x.profile_path)}))};
}
