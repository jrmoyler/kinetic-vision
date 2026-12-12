import gzip,json,sys,os
f=sys.argv[1]
start=int(sys.argv[2]) if len(sys.argv)>2 else 72
tracks={}
for line in gzip.open(f):
 a=json.loads(line)
 i=a['frameIdx']-start
 if i<0: continue
 if i>500:break
 for team,group in enumerate([a['homePlayers'],a['awayPlayers'],[a['ball']]]):
  for p in group:
   if not p:continue
   x,y,z=p['xyz']
   q=tracks.setdefault(p.get('playerId','ball'),dict(n=str(p.get('jersey','Ball')),k=[],f=[],team=team))
   q['k'].append([i/25,round(x+47,2),round(25-y,2),round(z,2),int(p['isDetected'])])
print([(p['n'],len(p['k'])) for p in tracks.values()])
json.dump(dict(real=True,fps=25,players=list(tracks.values()),notes=[[0,'Opening possession','SkillCorner optical tracking • includes extrapolated samples.']],arrows=[]),open('game.json','w'),separators=(',',':'))
