import json,pathlib,numpy as np
out=pathlib.Path('outputs/collaudo/strada-a/ciclo');a=json.load(open('outputs/strada-a/anatomia.json'));poses=json.load(open(out/'all-481-poses.json'))
triangles={}
for g in poses[0]['matrici']:
 if g.startswith(('gamba','coscia','rotula')):
  triangles[g]=np.concatenate([np.array(m['pos']).reshape(-1,3)[np.array(m['ind']).reshape(-1,3)] for m in a['meshes'] if m['group']==g])
def dist(T):
 crosses=[];mins=[]
 for i in range(3):
  A=T[:,i];B=T[:,(i+1)%3];D=B-A
  cross=A[:,0]*B[:,1]-A[:,1]*B[:,0];crosses.append(cross)
  u=np.clip(-(A*D).sum(1)/np.maximum((D*D).sum(1),1e-30),0,1)
  mins.append(np.linalg.norm(A+u[:,None]*D,axis=1))
 C=np.stack(crosses);inside=np.all(C>=0,axis=0)|np.all(C<=0,axis=0)
 distances=np.stack(mins).min(0);distances[inside]=0
 return float(distances.min())
res=[]
for p in poses:
 for g,T in triangles.items():
  M=np.array(p['matrici'][g]).reshape(4,4).T;W=T@M[:3,:3].T+M[:3,3]
  res.append({'t':p['tempo'],'group':g,'axisToTriangleMM':dist(W[:,:,1:3]-np.array(p['sbarra'][1:3]))})
res.sort(key=lambda r:r['axisToTriangleMM']);print(json.dumps(res[:10],indent=2));(out/'triangle-clearance.json').write_text(json.dumps(res))
