import {useServerFn} from "@tanstack/react-start";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
export {saveGlobalVitrineLogo,refreshGlobalVitrineBrand} from "@/lib/vitrine-global-brand";
export function useVitrineBrand(){return useServerFn(getCinematicBannerBrand);}
