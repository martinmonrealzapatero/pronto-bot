W = {"use":35,"health":20,"variety":14,"discovery":11,"favourite":10,"time":10}
URG = {0:10,1:8,2:6,3:4,4:2,5:2}
def urg(d): return URG.get(d,0) if d is not None else 0
def balance(t):
    s = {0:0,1:2,2:4}[t["veg"]]
    s += {"plant":2,"fish":2,"poultry":2,"egg":2,"dairy":1,"red":1,"processed":0,"none":0}[t["protein"]]
    s += {"whole":2,"refined":1,"potato":1,"none":1}[t["carb"]]
    s += 0 if t["fried"] else 1
    s += 0 if t["rich"] else 1
    return s
def health_need(share, target=0.6, request=False):
    gap = max(0.0, target-share); n = 2 + 8*min(1, gap/0.4)
    return round(n*(0.5 if request else 1),1)
def fit_use(days):
    u = sorted((urg(d) for d in days), reverse=True)
    return min(10, (u[0] if u else 0) + 0.5*sum(u[1:]))
def total(need, fit):
    return sum(W[f]*need[f]/10*fit[f]/10 for f in W)
def table(title, need, ideas):
    print(f"\n#### {title}\n")
    print("Needs this meal (0-10): " + ", ".join(f"{k} {v}" for k,v in need.items()) + "\n")
    print("| Idea | Use-up | Balance | Variety | Discovery | Favourite | Effort | Total | Shown |")
    print("|---|---|---|---|---|---|---|---|---|")
    rows=[]
    for name,t,days,var,disc,fav,tim,note in ideas:
        fit={"use":fit_use(days),"health":balance(t),"variety":var,"discovery":disc,"favourite":fav,"time":tim}
        rows.append((total(need,fit),name,fit,note))
    rows.sort(key=lambda r:-r[0])
    for tot,name,fit,note in rows:
        print(f"| {name} | {fit['use']:g} | {fit['health']} | {fit['variety']} | {fit['discovery']} | {fit['favourite']} | {fit['time']} | {tot:.1f} | {note} |")
T=lambda veg,protein,carb,fried=False,rich=False: dict(veg=veg,protein=protein,carb=carb,fried=fried,rich=rich)
# Scenario 1: ordinary day, Anything, healthy share 55%
n1={"use":8,"health":health_need(0.55),"variety":6,"discovery":6,"favourite":4,"time":5}
table("1. Ordinary weekday dinner, mood Anything (week: 55% balanced meals; burger, prawns, chicken, mince all 1 day left)", n1, [
 ("Greek-style prawns in tomato with taralli",T(1,"fish","refined"),[1],8,10,0,10,"yes"),
 ("Spanish potato tortilla with chicken",T(1,"poultry","potato"),[1,None],8,6,0,10,"yes"),
 ("Smash burger with fried egg on protein bread",T(1,"red","refined",fried=True,rich=False),[1],6,0,5,10,"yes"),
 ("Mexican-style beef tacos with avocado",T(1,"red","refined"),[1,2],4,0,0,10,"yes"),
 ("Tortellini in vegetable soup",T(1,"processed","refined",rich=True),[3,3],8,0,0,10,"no"),
 ("Chicken wings with crispy potatoes",T(0,"poultry","potato",fried=True),[1],8,0,0,7,"no"),
])
# Scenario 2: low healthy share 20%, milk today
n2={"use":10,"health":health_need(0.20),"variety":6,"discovery":6,"favourite":4,"time":5}
table("2. Few balanced meals this week (20%), milk expires today, mood Anything", n2, [
 ("Spinach and pea frittata (milk in the eggs), with rocket",T(2,"egg","none"),[0,3],8,5,0,10,"yes, uses milk"),
 ("Chicken, spinach and potato chowder (milk)",T(2,"poultry","potato"),[0,1,3],8,10,0,7,"yes, uses milk"),
 ("Greek-style prawns in tomato with salad",T(2,"fish","refined"),[1],8,10,0,10,"yes"),
 ("Beef and pea pasta bake with béchamel (milk), 45 min: over the 30 min limit, removed before scoring",T(1,"red","refined",rich=True),[0,1],6,0,0,4,"no (hard rule)"),
 ("Smash burger with fried egg",T(1,"red","refined",fried=True),[1],6,0,5,10,"yes"),
 ("Chicken wings with crispy potatoes",T(0,"poultry","potato",fried=True),[1],8,0,0,7,"no"),
])
# Scenario 3: healthy week 80%, typed comfort food
n3={"use":8,"health":health_need(0.80,request=True),"variety":6,"discovery":2,"favourite":4,"time":5}
table("3. Balanced week (80%), typed request \"comfort food\"", n3, [
 ("Burger and mash with peas and onions",T(1,"red","potato",rich=True),[1],8,0,5,10,"yes"),
 ("Tortellini in vegetable soup with Grana",T(1,"processed","refined",rich=True),[3,3],8,0,0,10,"no"),
 ("Chicken and spinach shakshuka with piadina",T(2,"poultry","refined"),[1,3],8,5,0,10,"yes"),
 ("Cheesy beef quesadilla",T(1,"red","refined",rich=True,fried=True),[1],6,5,0,10,"yes"),
 ("Prawn curry onigiri fried rice",T(1,"fish","refined",fried=True),[1,3],8,5,0,10,"yes"),
])
print("\nbalance examples:", balance(T(2,"fish","whole")), balance(T(0,"processed","refined",True,True)))
