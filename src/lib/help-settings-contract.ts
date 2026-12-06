export type HelpForm={slug:string;display_name:string;tagline:string;logo_url:string;whatsapp:string;enabled:boolean};
export type ServerInfo={id:string;name:string};
export type HelpAccount={userId:string;settings:HelpForm|null;legacy:Partial<HelpForm>|null;servers:ServerInfo[];selected:string[]};
