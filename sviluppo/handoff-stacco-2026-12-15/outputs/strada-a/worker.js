importScripts('vendor/three.min.js','solver.js');
let engine=null,token=0;
self.onmessage=async({data:d})=>{const id=d.id;try{
 if(d.type==='init'){token++;engine=new StaccoEngine(d.data,d.config);postMessage({id,result:{lock:engine.lock,barZ:engine.barZ,config:engine.cfg,error:engine.invalid}});}
 if(d.type==='solve')postMessage({id,result:engine.solve(d.h,d.style)});
 if(d.type==='cancel'){token++;postMessage({id,result:true});}
 if(d.type==='prepare'){
  const mine=++token,rows=d.rows;if(!Array.isArray(rows)||rows.length<2)throw Error('Servono almeno due righe.');
  for(let i=0;i<rows.length;i++){if(!Number.isFinite(rows[i].t)||!Number.isFinite(rows[i].h)||!Number.isFinite(rows[i].stile)||rows[i].t<0||(i&&rows[i].t<=rows[i-1].t))throw Error('Tempi crescenti e numeri finiti richiesti.');}
  if(rows[0].t!==0||rows[0].h!==0)throw Error('Il copione deve iniziare a tempo 0 e altezza 0.');
  const duration=rows.at(-1).t,N=Math.ceil(duration*60),poses=[],start=performance.now();if(N>36000)throw Error('Dominio numerico: durata massima 600 secondi.');let j=0;
  for(let i=0;i<=N;i++){if(mine!==token){postMessage({id,error:'Calcolo annullato'});return;}const t=Math.min(duration,i/60);while(j<rows.length-2&&t>rows[j+1].t)j++;const a=rows[j],b=rows[j+1],u=Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t))),v=u*u*(3-2*u),h=a.h+(b.h-a.h)*v,s=a.stile+(b.stile-a.stile)*v,p=engine.solve(h,s);if(!p.valida){postMessage({id,result:{valida:false,indice:i,tempo:t,posa:p,durata:duration}});return;}poses.push({...p,tempo:t});if(i%24===0){postMessage({progress:i/N,id});await new Promise(r=>setTimeout(r,0));}}
  const maxima={mano:0,contatto:0,rigidita:0,saltoAngolare:0};poses.forEach((p,i)=>{maxima.mano=Math.max(maxima.mano,p.misure.manoDx,p.misure.manoSx);maxima.contatto=Math.max(maxima.contatto,p.misure.contatto);maxima.rigidita=Math.max(maxima.rigidita,p.misure.rigidita);if(i)for(const k of ['a','b','t'])maxima.saltoAngolare=Math.max(maxima.saltoAngolare,Math.abs(p.q[k]-poses[i-1].q[k])*180/Math.PI);});postMessage({id,result:{valida:true,poses,durata:duration,fps:60,campioni:poses.length,ms:performance.now()-start,maxima}});
 }
}catch(e){postMessage({id,error:e.message});}};
