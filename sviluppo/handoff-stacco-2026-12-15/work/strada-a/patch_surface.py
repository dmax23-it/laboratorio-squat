from pathlib import Path
p=Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/outputs/strada-a/solver.js');s=p.read_text();i=s.index('class Engine{')
s=s[:i]+'''// BVH sulle facce reali: la sbarra è parallela a X, quindi la distanza
// asse-triangolo equivale alla distanza del punto (y,z) al triangolo proiettato.
// Il contorno dilatato di un triangolo si massimizza sui suoi tre spigoli;
// controllare solo i vertici perderebbe il contatto fra due vertici radi.
function boneTree(meshes){
 const ts=[];for(const m of meshes)for(let i=0;i<m.ind.length;i+=3){const p=m.ind.slice(i,i+3).map(k=>m.pos.slice(k*3,k*3+3));ts.push(p);}
 function build(tri){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const t of tri)for(const p of t)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}const node={c:lo.map((x,k)=>(x+hi[k])/2),r:lo.map((x,k)=>(hi[k]-x)/2)};if(tri.length<=12){node.tri=tri;return node;}const ext=hi.map((x,k)=>x-lo[k]),ax=ext.indexOf(Math.max(...ext));tri.sort((a,b)=>(a[0][ax]+a[1][ax]+a[2][ax])-(b[0][ax]+b[1][ax]+b[2][ax]));const mid=tri.length>>1;node.children=[build(tri.slice(0,mid)),build(tri.slice(mid))];return node;}
 return build(ts);
}
function triangleEnvelope(tree,m,y,initial){const e=m.elements,R=14.5;let best=initial,cp=null;
 function edge(p,q){let dy=q[1]-p[1],dz=q[2]-p[2];if(Math.abs(dy)<1e-12){if(Math.abs(p[1]-y)>R)return;const w=p[2]>q[2]?p:q,z=w[2]+Math.sqrt(Math.max(0,R*R-(w[1]-y)**2));if(z>best){best=z;cp=w;}return;}
 if(dy<0){const t=p;p=q;q=t;dy=-dy;dz=-dz;}const low=Math.max(p[1],y-R),high=Math.min(q[1],y+R);if(low>high)return;const slope=dz/dy,Y=clamp(y+R*slope/Math.sqrt(1+slope*slope),low,high),u=(Y-p[1])/dy,Z=p[2]+u*dz,z=Z+Math.sqrt(Math.max(0,R*R-(Y-y)**2));if(z>best){best=z;cp=[p[0]+u*(q[0]-p[0]),Y,Z];}}
 function visit(n){const c=n.c,r=n.r,Y=e[1]*c[0]+e[5]*c[1]+e[9]*c[2]+e[13],ry=Math.abs(e[1])*r[0]+Math.abs(e[5])*r[1]+Math.abs(e[9])*r[2];if(Y+ry<y-R||Y-ry>y+R)return;const Z=e[2]*c[0]+e[6]*c[1]+e[10]*c[2]+e[14],rz=Math.abs(e[2])*r[0]+Math.abs(e[6])*r[1]+Math.abs(e[10])*r[2];if(Z+rz+R<=best)return;if(n.children){for(const c of n.children)visit(c);}else for(const t of n.tri){const p=t.map(v=>point(m,v));edge(p[0],p[1]);edge(p[1],p[2]);edge(p[2],p[0]);}}
 visit(tree);return{z:best,point:cp};
}
''' +s[i:]
s=s.replace('this.cache=new Map();this.limits=',"this.cache=new Map();this.boneTrees={};for(const g of ['gamba_dx','coscia_dx','rotula_dx','gamba_sx','coscia_sx','rotula_sx'])this.boneTrees[g]=boneTree(D.meshes.filter(m=>m.group===g));this.limits=")
s=s.replace(" return{z:best,point:cp,region,outline:pts};}",""" const skinZ=best;let boneZ=-1e9,source='profilo pelle';
 for(const [g,tree]of Object.entries(this.boneTrees)){let mat=g.startsWith('gamba')?leg.shin:leg.thigh;if(g.endsWith('sx')){const mirror=new M().makeScale(-1,1,1);mat=mirror.clone().multiply(mat).multiply(mirror);}const surface=triangleEnvelope(tree,mat,y,boneZ);if(surface.z>boneZ)boneZ=surface.z;if(surface.z>best){best=surface.z;cp=surface.point;source='superficie ossea '+g;region=g.startsWith('gamba')?'tibia':g.startsWith('coscia')?'coscia':'ginocchio';}}
 return{z:best,point:cp,region,outline:pts,skinZ,boneZ,source};}""")
s=s.replace('zonaContatto:contact.region','zonaContatto:contact.region,superficieContatto:contact.source,margineSuperficieOssea:this.barZ-contact.boneZ')
s=s.replace('best.misure.pavimento>=-.1&&','best.misure.pavimento>=-.1&&best.misure.margineSuperficieOssea>=-1e-5&&')
p.write_text(s)
