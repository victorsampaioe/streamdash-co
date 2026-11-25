import {createFileRoute} from "@tanstack/react-router";
import EvidenceLibrary from "@/lib/backend/selected/evidence";
export const Route=createFileRoute("/_authenticated/app/evidencias")({
  component:EvidenceLibrary,head:()=>({meta:[{title:"Biblioteca de Evidências | Stream Monitor"}]})
});
