import {describe,it,expect,vi} from "vitest";
import {PosterExportCache,sessionPosterCache} from "./vitrine-poster-export-cache";
const file=(size=4)=>({size,name:"art.png"} as File);
describe("session poster exports",()=>{
 it("deduplicates concurrent renders and reuses their finished file",async()=>{
  const cache=new PosterExportCache(),art=file(),create=vi.fn(async()=>art);
  const a=cache.getOrCreate("same",0,create),b=cache.getOrCreate("same",0,create);
  expect(a).toBe(b);expect(await a).toBe(art);expect(await cache.getOrCreate("same",0,create)).toBe(art);expect(create).toHaveBeenCalledTimes(1);
 });
 it("does not restore a cleared account cache from an unfinished render",async()=>{
  const cache=new PosterExportCache();let finish!:(file:File)=>void;
  const p=cache.getOrCreate("old",0,()=>new Promise<File>(resolve=>{finish=resolve}));
  await Promise.resolve();cache.clear();finish(file());await p;
  expect(cache.get("old",0)).toBeUndefined();
 });
 it("reuses the exact file only for identical render inputs and index",()=>{
  const cache=new PosterExportCache(),art=file();
  cache.put("owner:day:purple:logo:matches",0,art);
  expect(cache.get("owner:day:purple:logo:matches",0)).toBe(art);
  expect(cache.get("owner:day:blue:logo:matches",0)).toBeUndefined();
  expect(cache.get("owner:day:purple:logo:matches",1)).toBeUndefined();
 });
 it("expires cached files and evicts least recently used entries",()=>{
  vi.useFakeTimers();try{
   const cache=new PosterExportCache(1000,2,100);cache.put("a",0,file());cache.put("b",0,file());cache.get("a",0);
   cache.put("c",0,file());expect(cache.get("b",0)).toBeUndefined();expect(cache.get("a",0)).toBeDefined();
   vi.advanceTimersByTime(101);expect(cache.get("a",0)).toBeUndefined();
  }finally{vi.useRealTimers();}
 });
 it("isolates owners and clears previous owner files",()=>{
  const session={},a=sessionPosterCache(session,"owner-a");a.put("a",0,file());
  expect(sessionPosterCache(session,"owner-a")).toBe(a);
  expect(sessionPosterCache(session,"owner-b").get("a",0)).toBeUndefined();expect(a.get("a",0)).toBeUndefined();
 });
 it("rejects oversized entries",()=>{const cache=new PosterExportCache(30);cache.put("a",0,file(40));expect(cache.get("a",0)).toBeUndefined();});
});
