// How well the cookbook covers any fridge: thousands of made-up kitchens, how many skeletons fit,
// and which foods are weak when due today. Run from this folder: node --experimental-strip-types cover.ts
import { readFileSync, readdirSync } from "node:fs";
import { pickBase, foodLabel } from "../../supabase/functions/_shared/base-recipes.ts";
import { FOOD_KEYS } from "../../supabase/functions/_shared/food-keys.ts";
const d="../../supabase/recipes/batches/";
const R=readdirSync(d).filter(f=>f.endsWith(".json")).flatMap(f=>JSON.parse(readFileSync(d+f,"utf8")).recipes);
const groupOf=(g:string)=>({Produce:"fruit_veg_hardy","Dairy and eggs":"dairy","Meat and fish":"raw_meat",Deli:"cured_meat","Fresh pasta and bread":"bread"} as any)[g]??"pantry";
let seed=7; const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
const pick=(xs:any[],n:number)=>{const a=[...xs],o=[];while(n--&&a.length)o.push(a.splice(Math.floor(rnd()*a.length),1)[0]);return o};
const by=(g:string)=>FOOD_KEYS.filter(f=>f.group===g);
const WEAR=new Set(["sugar","flour","vinegar","stock","mustard","mayonnaise","soy_sauce","honey","jam","tomato_paste","white_wine","breadcrumbs"]);
const staples=FOOD_KEYS.filter(f=>groupOf(f.group)==="pantry"&&!WEAR.has(f.key));
const ask=(o:any={})=>({slot:"dinner",minutes:30,request:"",mood:"anything",allowBuying:false,avoidTitles:[],isOut:()=>false,allergenWord:(t:string)=>t,day:"2026-12-18",...o});
const N=3000; 
function run(label:string,o:any,mk:()=>any[]){
  let tot=0,low=0;const urg=new Map<string,[number,number]>();const cui=new Map<string,number>();
  for(let i=0;i<N;i++){const k=mk().map((f:any,n:number)=>({name:f.terms[0]??f.label,food_group:f.group==="Fresh pasta and bread"&&/pasta|gnocchi/.test(f.key)?"fresh_pasta":groupOf(f.group),days:groupOf(f.group)==="pantry"?null:n===0?0:2+Math.floor(rnd()*8),staple:false,key:f.key}));
    const p=pickBase(R,k,ask(o),10);tot+=p.length;if(p.length<3)low++;
    const u=k[0].key;const uses=p.filter(x=>x.have.some(h=>h.index===0)||x.standIns.some(s=>s.index===0)).length;const e=urg.get(u)??[0,0];urg.set(u,[e[0]+1,e[1]+(uses>=2?1:0)]);
    }
  console.log(label,"avg",(tot/N).toFixed(1),"fewer than 3:",(100*low/N).toFixed(1)+"%");
  console.log("   weak when due today:",[...urg].map(([k,[n,g]])=>[k,Math.round(100*g/n)] as const).filter(x=>x[1]<60).sort((a,b)=>a[1]-b[1]).map(x=>x.join(" ")+"%").join(", "));
}
const fresh=(n:number)=>[...by("Produce").filter(f=>!["garlic","parsley","basil","lemon","onion"].includes(f.key))];
const small=()=>[...pick([...fresh(0),...by("Meat and fish"),...by("Dairy and eggs"),...by("Deli"),...by("Fresh pasta and bread")],5),...pick(staples,2)];
const normal=()=>[...pick([...fresh(0),...by("Meat and fish"),...by("Dairy and eggs"),...by("Deli"),...by("Fresh pasta and bread")],1),...pick(fresh(0),4),...pick(by("Meat and fish"),2),...pick(by("Dairy and eggs"),3),...pick(by("Fresh pasta and bread"),1),...pick(staples,3)];
run("small dinner 30min",{},small);run("normal dinner",{},normal);run("small 15 min",{minutes:15,mood:"quick"},small);run("small lunch 20",{slot:"lunch",minutes:20},small);run("breakfast",{slot:"breakfast",minutes:15},small);
run("gentle normal",{need:"gentle"},normal);run("soft normal",{need:"soft"},normal);
run("veggie small",{isOut:(t:string)=>/chicken|beef|pork|turkey|ham|sausage|salmon|fish|prawn|tuna|bresaola|salami|speck|pancetta|prosciutto|mortadella|burger|bacon/i.test(t)},small);
run("gluten-free small",{isOut:(t:string)=>/gluten|pasta|bread|flour/i.test(t)},small);run("dairy-free small",{isOut:(t:string)=>/milk|cheese|yogurt|butter|cream|parmesan|mozzarella|ricotta|feta/i.test(t)},small);
