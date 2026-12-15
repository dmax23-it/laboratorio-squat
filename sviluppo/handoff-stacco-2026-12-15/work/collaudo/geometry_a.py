import json,pathlib,numpy as np
out=pathlib.Path('outputs/collaudo/strada-a/ciclo')
a=json.load(open('outputs/strada-a/anatomia.json'));poses=json.load(open(out/'all-481-poses.json'))
verts={g:np.concatenate([np.array(m['pos']).reshape(-1,3) for m in a['meshes'] if m['group']==g]) for g in poses[0]['matrici']}
res=[]
for p in poses:
 r={'t':p['tempo'],'feetMinY':{},'boneBarMinDistance':{},'handBarMinDistance':{},'segmentLengths':{},'rotationError':{}}
 for g,v in verts.items():
  M=np.array(p['matrici'][g]).reshape(4,4).T; w=v@M[:3,:3].T+M[:3,3]
  r['rotationError'][g]=float(np.max(np.abs(M[:3,:3].T@M[:3,:3]-np.eye(3))))
  if g.startswith('piede'):r['feetMinY'][g]=float(w[:,1].min())
  if g.startswith(('gamba','coscia','rotula','mano')):
   d=np.linalg.norm(w[:,1:3]-np.array(p['sbarra'][1:3]),axis=1)
   r['handBarMinDistance' if g.startswith('mano') else 'boneBarMinDistance'][g]=float(d.min())
 for side,P in p['punti'].items():
  for x,y in [('caviglia','ginocchio'),('ginocchio','anca'),('spalla','gomito'),('gomito','polso'),('polso','polsoMano')]:
   r['segmentLengths'][side+'_'+x+'_'+y]=float(np.linalg.norm(np.array(P[x])-P[y]))
 res.append(r)
summary={'samples':len(res),'maxRotationError':max(v for r in res for v in r['rotationError'].values()),'feetMinYRange':[min(v for r in res for v in r['feetMinY'].values()),max(v for r in res for v in r['feetMinY'].values())],'boneBarMinDistance':min(v for r in res for v in r['boneBarMinDistance'].values()),'handMinDistanceRange':[min(v for r in res for v in r['handBarMinDistance'].values()),max(v for r in res for v in r['handBarMinDistance'].values())],'lengthSpreads':{k:max(r['segmentLengths'][k] for r in res)-min(r['segmentLengths'][k] for r in res) for k in res[0]['segmentLengths']}}
(out/'independent-mesh-geometry.json').write_text(json.dumps({'summary':summary,'samples':res},indent=2));print(json.dumps(summary,indent=2))
