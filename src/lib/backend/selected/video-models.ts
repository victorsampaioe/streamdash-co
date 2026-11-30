import {useServerFn} from "@tanstack/react-start";
import {listVideoModels,registerVideoModel,updateVideoModel,removeVideoModel} from "@/lib/vitrine-video-models.functions";
export {uploadAdminVideoTemplate,validateVideoTemplateFile} from "@/lib/vitrine-video-template-upload";
export type {VideoModel} from "@/lib/vitrine-video-models.functions";
export const nativeVideoModels=false;
export function useVideoModels(){const list=useServerFn(listVideoModels);return async()=>({...await list(),pending_count:0});}
export function useRegisterVideoModel(){return useServerFn(registerVideoModel);}
export function useUpdateVideoModel(){return useServerFn(updateVideoModel);}
export function useRemoveVideoModel(){return useServerFn(removeVideoModel);}
