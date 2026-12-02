import {useServerFn} from "@tanstack/react-start";
import {getVitrineTmdbFeed,getVitrineTmdbDetail} from "@/lib/vitrine-catalog.functions";

export function useVitrineCatalog(){
 const feed=useServerFn(getVitrineTmdbFeed),detail=useServerFn(getVitrineTmdbDetail);
 return {
  getFeed:(input:{feed:"movie_recent"|"tv_recent";query?:string})=>feed({data:input}),
  getDetail:(input:{media:"movie"|"tv";id:number})=>detail({data:input}),
 };
}
