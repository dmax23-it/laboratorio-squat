import json,base64,numpy as np
from pathlib import Path
j=json.loads(Path('work/strada-b/base-export.json').read_text()); d=j['D']; C=j['C']
P=np.frombuffer(base64.b64decode(d['pos']),dtype=np.int16).reshape(-1,3)*d['scala']; P=P[:,[0,2,1]];P[:,2]*=-1
segOf={f:s for s,fs in j['segments'].items() for f in fs}
floor=min(P[o['vo']:o['vo']+o['vn'],1].min() for o in d['ossa'] if segOf[o['f']].startswith(('piede_','calcagno_','mesopiede_','astragalo_')))
origin=np.array([0,floor,C['caviglia_dx'][2]])
def ar(v):return np.array([v['x'],v['y'],v['z']]) if isinstance(v,dict) else np.array(v)
def norm(p):return (ar(p)-origin).tolist()
def mat(m):return np.array(m).reshape(4,4).T
for k,v in C.items(): C[k]=norm(v)
profiles={}
for name in ['gamba','coscia']:
 tb=d['tessuti'][name]; A=np.array(tb['A']);B=np.array(tb['B']);n=(B-A)/np.linalg.norm(B-A); e1=np.array(tb['e1']);e2=np.array(tb['e2']); lines=[]
 for jj in range(d['tessuti']['NA']):
  a=jj*2*np.pi/d['tessuti']['NA']; line=[]
  if np.cos(a)<-.01:continue
  for sec in tb['sez']:
   p=A+n*sec['t']+sec['r'][jj]*(e1*np.cos(a)+e2*np.sin(a));p=np.array([p[0]-d['centro'][0],p[2]-d['centro'][2],-(p[1]-d['centro'][1])]);line.append(norm(p))
  lines.append(line)
 profiles[name]=lines
# Build reusable straight arms and closed hands from only the historical rendering transforms.
bar=ar(j['bar']); templates={}; armRefs={}
for s in ['dx','sx']:
 S=ar(j['posts']['spalla_'+s]); W=ar(j['posts']['polso_'+s]); M=ar(j['posts']['mano_'+s]);
 armRefs[s]={'S':norm(S),'W':norm(W),'M':norm(M),'offsetW':(W-bar-np.array([M[0],0,0])).tolist(),'length':float(np.linalg.norm(W-S))}
 for key,m in j['matrices'].items():
  if key.endswith('_'+s) and key.startswith(('braccio_','ulna_','radio_','mano_','dito')):
   templates[key]=m
out={'centers':C,'origin':origin.tolist(),'profiles':profiles,'armRefs':armRefs,'templates':templates,'segments':segOf,'masses':j['MASSE'],'floor':float(floor),'source':'BodyParts3D 4.0, geometria e dati progetto; trasformazioni di presa rigida estratte dal renderer storico, nessun solver storico incluso.'}
Path('outputs/strada-b/model.json').write_text(json.dumps(out,separators=(',',':')))
print('floor',floor,'refs',armRefs)
from scipy.spatial import ConvexHull
byseg={}
for o in d['ossa']:
 seg=segOf[o['f']];ps=P[o['vo']:o['vo']+o['vn']].copy()
 if seg in templates:
  mm=mat(templates[seg]);ps=ps@mm[:3,:3].T+mm[:3,3]
 ps-=origin
 byseg.setdefault(seg,[]).append(ps)
hulls={}
for seg,parts in byseg.items():
 pts=np.concatenate(parts);h=ConvexHull(pts);hulls[seg]=pts[h.vertices].round(6).tolist()
out['hulls']=hulls
for sex,qs in out['masses'].items():
 for q in qs:
  ps=ar(q['P']);seg=q['seg']
  if seg in templates:
   mm=mat(templates[seg]);ps=mm[:3,:3]@ps+mm[:3,3]
  q['canonical']=(ps-origin).tolist()
Path('outputs/strada-b/model.json').write_text(json.dumps(out,separators=(',',':')))
print('Hull vertices',sum(len(p) for p in hulls.values()))
