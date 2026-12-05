import type {VideoModel} from "@/lib/vitrine-video-models.functions";
export type VideoCreate={title:string;description:string;seconds:number;width:number;height:number};
export type VideoAdminApi={
 list:()=>Promise<{models:VideoModel[];is_admin:boolean}>;
 create:(file:File,meta:VideoCreate,onProgress:(n:number)=>void)=>Promise<unknown>;
 toggle:(id:string,active:boolean)=>Promise<unknown>;
 remove:(id:string)=>Promise<unknown>;
};
