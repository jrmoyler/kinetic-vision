"""Optional local broadcast regression. See README for source and limitations."""
from hashlib import sha256
from math import hypot
from os import environ

# Approximate lower box centres on a 480x270 stage, sampled every 0.4 s.
# Skip ambiguous scrambles, unmatched endpoints and shots behind the basket.
marks = [
    [None,(341,172),(337,171),None,(298,172),(289,171),(291,160),(304,163),(321,145),(345,155)],
    [None,(187,166),(177,175),(139,178),(97,186),(77,190),(75,191),(91,190),(135,180),(193,171)],
    [None,None,(275,179),(219,177),(163,179),(130,176),(123,177),(131,173),(154,161),None],
]

def measure(players):
    hits = 0
    for runner in marks:
        slots = []
        for i, target in enumerate(runner):
            if target is None:
                continue
            x,y = target
            candidates = [(hypot(4.8*u-x,2.7*v-y),j+1)
                          for j,player in enumerate(players[:10])
                          for t,u,v,*_ in player["f"] if abs(t-i*.4)<.001]
            distance,slot = min(candidates,default=(999,None))
            slots.append(slot if distance<=20 else None)
        print("Nearest slots",slots)
        hits += sum(slot is not None for slot in slots)
    return hits

clip = Path(environ["BASKETBALL_CLIP"])
assert sha256(clip.read_bytes()).hexdigest()=="4b725473dfb15f27795d03683b6b35edd00472ffb86506799bd6c3d7f6415b13"
p.set_input_files("#file",str(clip))
p.wait_for_function("v.readyState>=2 && !data.real")
p.evaluate("view(4)")
p.fill("#topBound","36")
p.fill("#bottomBound","82")
p.select_option("#span","0")
p.select_option("#scanRate","10")
p.uncheck("#arcs")
p.click("#scan")
p.wait_for_function("!running",timeout=240000)
assert p.evaluate("data.auto && data.camera.length===39")
hits = measure(p.evaluate("ps()"))
print("Broadcast spot checks",hits,"of",sum(bool(q) for runner in marks for q in runner))
assert hits >= 20
