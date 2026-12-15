from pathlib import Path
import re
base=Path('work/strada-b/base/pagina/stacco_statico.html').read_text()
data=re.search(r'<script id="dati"[^>]*>(.*?)</script>',base,re.S).group(1)
Path('outputs/strada-b/anatomia.json').write_text(data)
base=base.replace('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','../../../outputs/strada-b/vendor/three.min.js').replace('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js','../../../outputs/strada-b/vendor/OrbitControls.js')
base=base.replace('  avvia();','''  window.exportBase = () => ({D, C:Object.fromEntries(Object.entries(C).map(([k,v])=>[k,v.toArray()])), MASSE, RP, terra, L:Object.fromEntries(Object.entries(L).map(([s,g])=>[s,{S:g.S,E:g.E,W:MANO[s].W0,Lu:g.Lu,Lw:g.Lw}])), bar:IST.A._barra, matrices:window.squat.matrici(), segments:window.squat.segmenti(), posts:window.squat.posti()});
  avvia();''')
Path('work/strada-b/tmp.html').write_text(base)
