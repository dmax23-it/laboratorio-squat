import json,pathlib,numpy as np,base64
out=pathlib.Path('outputs/collaudo/strada-b/ciclo');a=json.load(open('outputs/strada-b/anatomia.json'));m=json.load(open('outputs/strada-b/model.json'));poses=json.load(open(out/'rendered.json'))[:28]
P=np.frombuffer(base64.b64decode(a['pos']),dtype='<i2').reshape(-1,3)*a['scala'];P=P[:,[0,2,1]];P[:,2]*=-1;I=np.frombuffer(base64.b64decode(a['ind']),dtype='<u2');triangles={};verts={}
for o in a['ossa']:
 g=m['segments'][o['f']];v=P[o['vo']:o['vo']+o['vn']].copy()
 if g in m['templates']:
  M=np.array(m['templates'][g]).reshape(4,4).T;v=v@M[:3,:3].T+M[:3,3]
 v-=m['origin'];verts.setdefault(g,[]).append(v)
 if g.startswith(('gamba','coscia','rotula')):triangles.setdefault(g,[]).append(v[I[o['io']:o['io']+o['in']].reshape(-1,3)])
triangles={k:np.concatenate(v) for k,v in triangles.items()};verts={k:np.concatenate(v) for k,v in verts.items()}
def dist(T):
 crosses=[];mins=[]
 for i in range(3):
  A=T[:,i];B=T[:,(i+1)%3];D=B-A
  crosses.append(A[:,0]*B[:,1]-A[:,1]*B[:,0]);u=np.clip(-(A*D).sum(1)/np.maximum((D*D).sum(1),1e-30),0,1);mins.append(np.linalg.norm(A+u[:,None]*D,axis=1))
 C=np.stack(crosses);inside=np.all(C>=0,axis=0)|np.all(C<=0,axis=0);D=np.stack(mins).min(0);D[inside]=0;return float(D.min())
res=[];summary=[]
for p in poses:
 G=p['geometria'];r={'t':p['t'],'minFloor':1000,'maxRotError':0,'grip':np.linalg.norm(np.array(G['punti']['dx']['presa'])-G['punti']['sx']['presa']),'wristDx':np.linalg.norm(np.array(G['punti']['dx']['polsoBraccio'])-G['punti']['dx']['polsoMano']),'wristSx':np.linalg.norm(np.array(G['punti']['sx']['polsoBraccio'])-G['punti']['sx']['polsoMano'])}
 for g,V in verts.items():
  M=np.array(G['segmenti'][g]['matrice']).reshape(4,4).T;W=V@M[:3,:3].T+M[:3,3];r['minFloor']=min(r['minFloor'],float(W[:,1].min()));r['maxRotError']=max(r['maxRotError'],float(np.abs(M[:3,:3].T@M[:3,:3]-np.eye(3)).max()))
  if g in triangles:
   T=triangles[g]@M[:3,:3].T+M[:3,3];res.append({'t':p['t'],'group':g,'axisToTriangleMM':dist(T[:,:,1:3]-np.array(G['sbarra']['centro'][1:3]))})
 summary.append(r)
res.sort(key=lambda r:r['axisToTriangleMM']);print(json.dumps(res[:5],indent=2));(out/'triangle-clearance.json').write_text(json.dumps(res));(out/'independent-mesh-geometry.json').write_text(json.dumps(summary,indent=2))
