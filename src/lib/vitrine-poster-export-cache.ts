/** Session-memory LRU for finished PNGs. No localStorage, no server uploads,
 * no object URLs retained. Exact render signature includes owner and inputs. */
export class PosterExportCache {
  private entries=new Map<string,{file:File;expires:number;bytes:number}>();
  private bytes=0;
  private generation=0;
  private pending=new Map<string,Promise<File>>();
  constructor(private maxBytes=96*1024*1024,private maxEntries=24,private ttl=20*60_000){}
  private remove(key:string){const entry=this.entries.get(key);if(entry){this.bytes-=entry.bytes;this.entries.delete(key);}}
  get(signature:string,index:number):File|undefined{
    const key=index+":"+signature,entry=this.entries.get(key);
    if(!entry)return;
    if(entry.expires<=Date.now()){this.remove(key);return;}
    this.entries.delete(key);this.entries.set(key,entry);
    return entry.file;
  }
  put(signature:string,index:number,file:File){
    const key=index+":"+signature,bytes=file.size+key.length*2;
    this.remove(key);if(bytes>this.maxBytes)return;
    for(const [id,entry] of this.entries)if(entry.expires<=Date.now())this.remove(id);
    this.entries.set(key,{file,expires:Date.now()+this.ttl,bytes});this.bytes+=bytes;
    while(this.bytes>this.maxBytes||this.entries.size>this.maxEntries){
      const oldest=this.entries.keys().next().value;if(oldest===undefined)break;this.remove(oldest);
    }
  }
  getOrCreate(signature:string,index:number,create:()=>Promise<File>):Promise<File>{
    const existing=this.get(signature,index);if(existing)return Promise.resolve(existing);
    const key=index+":"+signature,active=this.pending.get(key);if(active)return active;
    const generation=this.generation;
    const task=Promise.resolve().then(create).then(file=>{if(generation===this.generation)this.put(signature,index,file);return file;}).finally(()=>{if(this.pending.get(key)===task)this.pending.delete(key);});
    this.pending.set(key,task);return task;
  }
  clear(){this.generation++;this.pending.clear();this.entries.clear();this.bytes=0;}
}
const sessions=new WeakMap<object,{owner:string;cache:PosterExportCache}>();
export function sessionPosterCache(session:object,owner:string){
  const previous=sessions.get(session);
  if(previous?.owner===owner)return previous.cache;
  previous?.cache.clear();
  const cache=new PosterExportCache();sessions.set(session,{owner,cache});return cache;
}
export type PosterLayout="arena"|"arena-purple"|"arena-red"|"spotlight"|"cards"|"dia"|"gold"|"christmas";
export type PosterColor="red"|"blue"|"purple";
export function readPosterPreference(key:string):{layout:PosterLayout;color:PosterColor}{
  try{
    const p=JSON.parse(sessionStorage.getItem(key)||"null");
    const layouts:PosterLayout[]=["arena","arena-purple","arena-red","spotlight","cards","dia","gold","christmas"];
    const colors:PosterColor[]=["red","blue","purple"];
    return {layout:layouts.includes(p?.layout)?p.layout:"arena",color:colors.includes(p?.color)?p.color:"red"};
  }catch{return {layout:"arena",color:"red"};}
}
export function savePosterPreference(key:string,layout:string,color:PosterColor){
  try{sessionStorage.setItem(key,JSON.stringify({layout,color}));}catch{/* private mode */}
}
