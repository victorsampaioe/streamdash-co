export type VitrineCatalogItem = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  poster_path: string | null;
  release_date: string | null;
  overview: string;
};

export type VitrineCatalogDetail = VitrineCatalogItem & { genres: string[] };
export type VitrineFeedResponse = { items: VitrineCatalogItem[] };
export type VitrineDetailResponse = { detail: VitrineCatalogDetail };

export type VitrineBrand = {
  brand_name: string;
  logo_url: string;
  whatsapp: string;
  primary_color: string;
};

export type VitrineIdentity = {
  ownerId: string;
  isAdmin: boolean;
  brand: VitrineBrand;
};

export type VitrineGeneration = {
  id: string;
  title: string;
  format: string;
  storage_path: string | null;
  created_at: string;
};

export type VitrineArtwork = {
  recordId: string;
  image: Blob;
  path: string;
  ownerId: string;
  mediaType: "movie" | "tv";
  template: "four" | "featured" | "series" | "grid";
  format: "feed" | "story" | "landscape";
  title: string;
  items: { tmdb_id: number; media_type: "movie" | "tv"; title: string }[];
  caption: string;
};

export type VitrineAiInput = {
  title: string;
  mediaType: "movie" | "tv";
  overview: string;
  year?: string;
  genre: string;
  style: string;
  format: "feed" | "story" | "landscape";
};

export type VitrineAiResult = {
  image: string;
  used?: number;
  remaining?: number | null;
  limit?: number | null;
};
