import json,numpy as np
from scipy.spatial import ConvexHull
from pathlib import Path
p=Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/outputs/strada-a/anatomia.json');d=json.loads(p.read_text());groups={}
for m in d['meshes']:groups.setdefault(m['group'],[]).extend(np.array(m['pos']).reshape(-1,3).tolist())
d['hulls']={}
for g,ps in groups.items():
 a=np.array(ps);d['hulls'][g]=a[ConvexHull(a).vertices].tolist()
p.write_text(json.dumps(d,separators=(',',':')))
print({g:len(v)for g,v in d['hulls'].items()})
