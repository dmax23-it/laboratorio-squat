import json
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/outputs/strada-a')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);page=b.new_page();page.on('pageerror',lambda e: print('ERROR',e));page.goto('http://127.0.0.1:8766/work/strada-a/calib/calib.html');page.wait_for_function('window.CAL',timeout=30000)
 data=page.evaluate('''() => {
 const {D,geo,L,MANO,MASSE,RP,rotAttorno,presaMano,braccioTeso,rigido,base3,terra,Mr}=CAL;
 const V=THREE.Vector3,M=THREE.Matrix4,off=new V(Mr.x,terra,L.dx.A.z),trans=p=>p.clone().sub(off).toArray();
 off.y=Math.min(...geo.filter(e=>/piede|calcagno|astragalo/.test(e.sn)).flatMap(e=>Array.from(e.g.attributes.position.array).filter((v,i)=>i%3===1))); const hand={}, arm={}, transforms={};
 for(const s of ['dx','sx']){
  const h=MANO[s],g=L[s],ph=presaMano(s,14.5,.2,0,undefined,0,{mcp:55,x:.66});
  const Mh=rigido(base3(h.u,h.pal),base3(new V(0,-1,0),new V(0,0,-1)),ph.Lp,new V(0,0,0));
  const W=h.W0.clone().applyMatrix4(Mh);hand[s]={wrist:W.toArray(),reference:ph.Lp.toArray()};
  const k=braccioTeso(s,new V(),new V(0,-500,0),new V(0,0,-1),60);
  arm[s]={length:k.portata,elbow:g.E.clone().applyMatrix4(k.Mo).toArray()};
  transforms['braccio_'+s]=k.Mo;transforms['radio_'+s]=k.Mra;transforms['ulna_'+s]=k.Mu;
  transforms['mano_'+s]=Mh;
  for(let i=0;i<5;i++){let Mf=Mh.clone();const d=h.dita[i];for(let j=0;j<3;j++){Mf.multiply(rotAttorno(d.a,ph.ang[i].a[j],d.Cp[j]));transforms[`dito${i}${j}_`+s]=Mf.clone().multiply(d.pre);}}
 }
 const c={};for(const k of ['A','K','H','S','E'])c[k]=trans(L.dx[k]);
 c.wrist=trans(RP.WJC_dx);c.hipMid=trans(Mr);c.stance=Math.abs(L.dx.A.x-Mr.x)*2;c.floor=terra;
 const meshes=geo.map(e=>{let sn=e.sn,group='torso';if(/coscia/.test(sn))group=sn;else if(/gamba|rotula/.test(sn))group=sn;else if(/piede|calcagno|astragalo/.test(sn))group='piede_'+e.o.s;else if(/braccio|radio|ulna/.test(sn))group='braccio_'+e.o.s;else if(/mano|dito/.test(sn))group='mano_'+e.o.s;
  const arr=e.g.attributes.position.array,pts=[];for(let i=0;i<arr.length;i+=3){let v=new V(arr[i],arr[i+1],arr[i+2]);if(transforms[sn])v.applyMatrix4(transforms[sn]);else v.sub(off);pts.push(...v.toArray().map(x=>Math.round(x*1000)/1000));}return {name:e.o.en,group,pos:pts,ind:Array.from(e.g.index.array)};
 });
 const masses={};for(const sex of ['m','f'])masses[sex]=MASSE[sex].map(q=>{const p=q.P.clone();let group='torso';if(/coscia|gamba/.test(q.seg))group=q.seg;else if(/piede/.test(q.seg))group=q.seg;else if(/braccio|ulna/.test(q.seg))group='braccio_'+q.s;else if(/mano/.test(q.seg))group=q.seg;if(transforms[q.seg])p.applyMatrix4(transforms[q.seg]);else p.sub(off);return {group,m:q.m,p:p.toArray()}});
 const convert=p=>new V(p[0]-D.centro[0],p[2]-D.centro[2],-p[1]+D.centro[1]).sub(off);
 const profile={};for(const k of ['gamba','coscia']){const tb=D.tessuti[k],A=convert(tb.A),B=convert(tb.B),n=B.clone().sub(A).normalize(),e1=new V(tb.e1[0],tb.e1[2],-tb.e1[1]);profile[k]=tb.sez.map(s=>A.clone().addScaledVector(n,s.t).addScaledVector(e1,s.r[0]).toArray());}
 const feet=meshes.filter(m=>m.group==='piede_dx').flatMap(m=>m.pos.filter((v,i)=>i%3===2));
 return {c,hand,arm,meshes,masses,profile,support:[Math.min(...feet),Math.max(...feet)],source:'BodyParts3D 4.0, centri e tessuti dalla copia locale; calibrazione mano dal progetto storico, movimento nuovo'};
}''')
 (out/'anatomia.json').write_text(json.dumps(data,separators=(',',':')))
 print({k:data[k] for k in ['c','hand','arm','support']});print('meshes',len(data['meshes']));b.close()
