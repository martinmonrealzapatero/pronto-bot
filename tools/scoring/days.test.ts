import { daysUntil } from "../../supabase/functions/_shared/plan-core.ts";
const today=(now:Date,tz:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:tz}).format(now);
let bad=0;
for(let h=0;h<24;h++)for(const [n,iso] of [[0,"2026-12-24"],[1,"2026-12-25"],[2,"2026-12-26"],[7,"2026-12-31"]] as const){
 const now=new Date(`2026-12-24T${String(h).padStart(2,"0")}:30:00+01:00`);
 if(daysUntil(new Date(iso+"T00:00:00Z"),today(now,"Europe/Rome"))!==n)bad++;}
console.log("wrong day counts over 24 h:",bad);
