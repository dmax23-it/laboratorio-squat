from pathlib import Path
import re
b=Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/work/strada-a/base')
s=(b/'pagina/stacco_statico.html').read_text()
s=re.sub(r'<script src="[^"]*three.min.js"[^>]*></script>','<script src="../../../outputs/strada-a/vendor/three.min.js"></script>',s)
s=re.sub(r'<script src="[^"]*OrbitControls.js"[^>]*></script>','<script src="../../../outputs/strada-a/vendor/OrbitControls.js"></script>',s)
s=s.replace('  avvia();','  window.CAL={D,geo,L,MANO,MASSE,RP,rotAttorno,presaMano,braccioTeso,rigido,base3,terra,Mr}; return;')
Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/work/strada-a/calib/calib.html').write_text(s)
