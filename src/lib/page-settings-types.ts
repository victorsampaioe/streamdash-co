export type Page = {
  id?: string;
  slug: string;
  display_name: string;
  tagline: string;
  intro: string | null;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  whatsapp: string | null;
  telegram: string | null;
  show_servers: boolean;
  show_dns: boolean;
  show_novidades: boolean;
  published: boolean;
};

export type PublicServer={id:string;name:string;public_display_name:string|null;public_dns_label:string|null;show_on_reseller_page:boolean};
export type StatusSettings = {
  owner_id: string; slug: string; display_name: string;
  description: string; is_public: boolean;
};

export type PageSettings={page:Page|null;status:StatusSettings|null;servers:PublicServer[]};
