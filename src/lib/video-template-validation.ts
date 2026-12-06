export function validateVideoTemplateFile(file:Pick<File,"name"|"size"|"type">){
  if(!/\.mp4$/i.test(file.name) || !["video/mp4","application/mp4",""].includes(file.type))
    throw new Error("Envie somente vídeos MP4.");
  if(file.size<1024||file.size>100*1024*1024)
    throw new Error("O vídeo deve ter até 100 MB.");
}
export function tusMetadata(entries:Record<string,string>){
  return Object.entries(entries).map(([key,value])=>
    key+" "+btoa(value)).join(",");
}
