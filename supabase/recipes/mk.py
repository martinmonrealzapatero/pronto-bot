# Compact authoring helper: R(id, title, cuisine, region, kind, min, diff, tech, moods, foods, extras, swaps, diets, allergens, steps, photo)
import json, sys
def R(i,t,c,reg,k,m,d,te,mo,f,ex,sw,di,al,st,ph=None):
    return {"id":i,"title":t,"cuisine":c,"region":reg,"kind":k,"minutes":m,"difficulty":d,"technique":te,
            "moods":mo.split(),"foods":f.split(),"extras":[e for e in ex.split(",") if e],"swaps":[{"from":a,"to":b} for a,b in (x.split(">") for x in sw.split() if x)],
            "diets":di.split(),"allergens":al.split(),"steps":st,"photo_key":ph or i.replace("-","_")}
def save(path, recs):
    json.dump({"recipes":recs}, open(path,"w"), indent=1, ensure_ascii=False); print(len(recs), "written to", path)
