import {useServerFn} from "@tanstack/react-start";
import {listVideoModels,registerVideoModel,removeVideoModel,updateVideoModel} from "@/lib/vitrine-video-models.functions";
import {uploadAdminVideoTemplate} from "@/lib/vitrine-video-template-upload";
import type {VideoAdminApi} from "@/lib/video-admin-contract";
export const nativeVideoLab=false;
export function useVideoTemplateAdmin():VideoAdminApi{
 const list=useServerFn(listVideoModels),register=useServerFn(registerVideoModel),toggle=useServerFn(updateVideoModel),remove=useServerFn(removeVideoModel);
 return {list:()=>list(),create:async(file,meta,progress)=>{
 const path=await uploadAdminVideoTemplate(file,progress);
 return register({data:{...meta,path,bytes:file.size}});
 },toggle:(id,active)=>toggle({data:{id,active}}),remove:id=>remove({data:{id}})};
}
