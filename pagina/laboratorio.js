// Laboratorio squat: due modelli (A e B) dello stesso scheletro con regole articolari diverse.
// Tutto ciò che è costoso (contatti tra le mesh del ginocchio) è precalcolato in Python
// (script/cinematica_articolare.py) su una griglia rollback x rotazione: qui si interpola.
(() => {
  const D = JSON.parse(document.getElementById('dati').textContent);
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
  const P = new Int16Array(b64(D.pos)), I = new Uint16Array(b64(D.ind));
  const V3 = THREE.Vector3, M4 = THREE.Matrix4;
  const deg = THREE.MathUtils.radToDeg, rad = THREE.MathUtils.degToRad;
  const clamp = THREE.MathUtils.clamp;

  // BodyParts3D (x, y, z) -> three (x, z, -y), relativo al centro dei dati
  const T = p => new V3(p[0] - D.centro[0], p[2] - D.centro[2], -(p[1] - D.centro[1]));
  const Tv = p => new V3(p[0], p[2], -p[1]);
  const C = {}; for (const [k, v] of Object.entries(D.centri)) if (typeof v[0] === 'number') C[k] = T(v);
  const rotAttorno = (asse, angDeg, c) => new M4().makeTranslation(c.x, c.y, c.z)
    .multiply(new M4().makeRotationAxis(asse.clone().normalize(), rad(angDeg)))
    .multiply(new M4().makeTranslation(-c.x, -c.y, -c.z));
  const UP = new V3(0, 1, 0), XAX = new V3(1, 0, 0);

  // ----- render -----
  const stage = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.autoClear = false;
  renderer.setClearColor('#14171c');
  stage.prepend(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  // ----- segmenti -----
  const LOMB = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
  function segmento(o) {
    const n = o.en.toLowerCase(), s = o.s;
    if (n.includes('femur')) return 'coscia_' + s;
    if (n.includes('patella')) return 'rotula_' + s;
    if (n.includes('tibia') || n.includes('fibula')) return 'gamba_' + s;
    if (n.includes('talus')) return 'astragalo_' + s;
    if (n.includes('calcaneus')) return 'calcagno_' + s;
    if (n.includes('navicular') || n.includes('cuboid') || n.includes('cuneiform')) return 'mesopiede_' + s;
    if (o.r === 'arto inferiore') return 'piede_' + s;
    if (n.includes('humerus')) return 'braccio_' + s;
    if (n.includes('radius') || n.includes('ulna')) return 'avambraccio_' + s;
    if (o.r === 'arto superiore') return 'mano_' + s;      // carpo, metacarpi, falangi: ruotano sul polso
    if (n.includes('clavicle')) return 'clavicola_' + s;
    if (n.includes('scapula')) return 'scapola_' + s;
    if (n.includes('hip bone') || n === 'sacrum' || n.includes('coccy')) return 'bacino';
    const l = LOMB.findIndex(w => o.en === w + ' lumbar vertebra');
    if (l >= 0) return 'L' + (l + 1);
    return 'tronco';
  }
  const geo = [], bbox = {};
  for (const o of D.ossa) {
    const n = o.vn, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = (o.vo + i) * 3;
      pos[i * 3] = P[k] * D.scala; pos[i * 3 + 1] = P[k + 2] * D.scala; pos[i * 3 + 2] = -P[k + 1] * D.scala;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(I.slice(o.io, o.io + o.in), 1));
    if (o.en === 'Mandible' && D.centri.mandibola) {
      const mb = D.centri.mandibola;
      g.applyMatrix4(rotAttorno(Tv(mb.asse), mb.angolo, T(mb.centro)));
    }
    g.computeVertexNormals(); g.computeBoundingBox();
    bbox[o.en] = g.boundingBox.getCenter(new V3());
    geo.push({ g, o, sn: segmento(o) });
  }
  const colOsso = new THREE.Color('#e9dfcb').convertSRGBToLinear(), colCart = new THREE.Color('#a9c8d8').convertSRGBToLinear();
  const colB = new THREE.Color('#9cc2ff').convertSRGBToLinear();
  function istanza(nome) {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.55));
    const luce = new THREE.DirectionalLight(0xffffff, 0.8); scene.add(luce); scene.add(luce.target);
    const mat = {
      osso: new THREE.MeshStandardMaterial({ color: colOsso, roughness: 0.62 }),
      cart: new THREE.MeshStandardMaterial({ color: colOsso, roughness: 0.62 }),
    };
    const SEG = {};
    for (const { g, o, sn } of geo) {
      const m = new THREE.Mesh(g, o.c === 'cartilagine' ? mat.cart : mat.osso);
      m.userData = o;
      if (!SEG[sn]) { SEG[sn] = new THREE.Group(); SEG[sn].matrixAutoUpdate = false; scene.add(SEG[sn]); }
      SEG[sn].add(m);
    }
    return { nome, scene, luce, mat, SEG, misure: {}, posti: {} };
  }
  const IST = { A: istanza('A'), B: istanza('B') };
  const terra = Math.min(C.tallone_dx.y, C.tallone_sx.y, C.punta_dx.y, C.punta_sx.y);
  for (const k of ['A', 'B']) {
    const gr = new THREE.GridHelper(2000, 20, 0x39414c, 0x262c34); gr.position.y = terra - 4; IST[k].scene.add(gr);
  }
  const colG = { A: 0xffd23f, B: 0x6fa8ff };
  for (const k of ['A', 'B']) {
    const ist = IST[k], sc = ist.scene;
    const mG = new THREE.MeshBasicMaterial({ color: colG[k], depthTest: false, transparent: true, opacity: 0.95 });
    const sfera = new THREE.Mesh(new THREE.SphereGeometry(20, 20, 14), mG); sfera.renderOrder = 10;
    const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3(0, -1, 0)]),
      new THREE.LineDashedMaterial({ color: colG[k], dashSize: 18, gapSize: 12, depthTest: false, transparent: true }));
    linea.renderOrder = 10;
    const anello = new THREE.Mesh(new THREE.RingGeometry(22, 40, 40), mG); anello.rotation.x = -Math.PI / 2; anello.renderOrder = 10;
    const meta = new THREE.Mesh(new THREE.RingGeometry(46, 52, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.7 }));
    meta.rotation.x = -Math.PI / 2; meta.renderOrder = 10;
    const mBar = new THREE.MeshStandardMaterial({ color: 0x4a525c, metalness: 0.6, roughness: 0.45 });
    ist.mat.barra = mBar;
    const barra = new THREE.Group();
    const sbarra = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 2200, 20), mBar); sbarra.rotation.z = Math.PI / 2; barra.add(sbarra);
    const mDisco = new THREE.MeshStandardMaterial({ color: 0x5b6470, metalness: 0.3, roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false });   // dischi trasparenti: non coprono le ossa
    const dischi = [-1, 1].map(sg => { const d = new THREE.Mesh(new THREE.CylinderGeometry(225, 225, 1, 40), mDisco); d.rotation.z = Math.PI / 2; d.userData.sg = sg; barra.add(d); return d; });
    for (const o of [sfera, linea, anello, meta, barra]) sc.add(o);
    ist.segni = { sfera, linea, anello, meta, barra, dischi };
  }
  function disegnaBaricentro(ist, c, b, target) {
    const z = ist.segni, G = b.G, vis = ist.scene.visible !== false;
    z.sfera.position.copy(G);
    z.linea.geometry.setFromPoints([G, new V3(G.x, terra, G.z)]); z.linea.computeLineDistances();
    z.anello.position.set(G.x, terra + 1, G.z);
    z.anello.material.color.set(b.fuori ? 0xff5050 : colG[ist.nome]);
    z.meta.visible = target !== null; if (target !== null) z.meta.position.set(G.x, terra + 1, target);
    z.barra.visible = c.bilanciere !== 'nessuno' && !!b.barra;
    if (b.barra) {
      z.barra.position.copy(b.barra);
      const lato = Math.max(0, (c.caricoKg - (c.sesso === 'f' ? 15 : 20)) / 2), sp = lato / 20 * 27;   // dischi da 20 kg ≈ 27 mm
      for (const d of z.dischi) { d.visible = sp > 0.5; d.scale.set(1, Math.max(sp, 1), 1); d.position.x = d.userData.sg * (655 + 15 + sp / 2); }
    }
  }
  function materialeB(fantasma) {
    for (const m of Object.values(IST.B.mat)) {
      m.color.copy(colB);
      m.transparent = fantasma; m.opacity = fantasma ? 0.32 : 1; m.depthWrite = !fantasma;
      // dove A e B coincidono il fantasma resta dietro: si vede solo dove B sporge
      m.polygonOffset = fantasma; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 8; m.needsUpdate = true;
    }
  }

  // ----- geometria a riposo -----
  const sag = v => Math.atan2(v.z, v.y);
  const Mr = C.anca_dx.clone().add(C.anca_sx).multiplyScalar(0.5);
  // angolo bacino–coscia del dataset in piedi (~6°): le misure d'anca si danno rispetto alla stazione eretta
  const ANCA0 = deg(C.T1.clone().sub(Mr).normalize().angleTo(C.anca_dx.clone().sub(C.ginocchio_dx).normalize()));
  const Am = C.caviglia_dx.clone().add(C.caviglia_sx).multiplyScalar(0.5);
  function base3(long, side) {
    const y = long.clone().normalize();
    const x = side.clone().sub(y.clone().multiplyScalar(side.dot(y))).normalize();
    return new M4().makeBasis(x, y, new V3().crossVectors(x, y));
  }
  function rigido(Frest, Fnew, pRest, pNew) {
    const R = Fnew.clone().multiply(Frest.clone().transpose());
    return new M4().makeTranslation(pNew.x, pNew.y, pNew.z).multiply(R).multiply(new M4().makeTranslation(-pRest.x, -pRest.y, -pRest.z));
  }
  function pianoGamba(H, A, pole) {
    const u = H.clone().sub(A).normalize();
    const v = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    return { u, v, w: new V3().crossVectors(u, v) };
  }
  const mix = (a, b, x) => Array.isArray(a) ? a.map((v, k) => v + (b[k] - v) * x) : a + (b - a) * x;
  const interp = (tab, f, campo) => {
    let i = 0; while (i < tab.length - 2 && f > tab[i + 1].f) i++;
    const a = tab[i], b = tab[i + 1];
    return mix(a[campo], b[campo], clamp((f - a.f) / (b.f - a.f), 0, 1));
  };
  function cerca(arr, v) {            // [indice basso, indice alto, peso] per interpolare in una griglia ordinata
    const n = arr.length;
    if (n === 1 || v <= arr[0]) return [0, 0, 0]; if (v >= arr[n - 1]) return [n - 1, n - 1, 0];
    let i = 0; while (v > arr[i + 1]) i++;
    return [i, i + 1, (v - arr[i]) / (arr[i + 1] - arr[i])];
  }
  const SPAZIO_CAVIGLIA = 2.3;   // mm (PubMed 16949841)
  const L = {};
  for (const s of ['dx', 'sx']) {
    const KV = D.centri['ginocchio_var_' + s], CG = D.centri['cingolo_' + s];
    const g = L[s] = {
      H: C['anca_' + s], K: C['ginocchio_' + s], A: C['caviglia_' + s], S: C['spalla_' + s], E: C['gomito_' + s],
      Lt: C['anca_' + s].distanceTo(C['ginocchio_' + s]), Ls: C['ginocchio_' + s].distanceTo(C['caviglia_' + s]),
      KV, RV: D.centri['rotula_var_' + s], cache: {},
      SC: T(CG.sc), AC: T(CG.ac), nScap: Tv(CG.normale_scapola),
    };
    const p = C['punta_' + s].clone().sub(C['tallone_' + s]); p.y = 0; g.Lpiede = p.length(); g.pole = p.normalize();
    g.wr = pianoGamba(g.H, g.A, g.pole).w;
    g.d0 = g.E.clone().sub(g.S).normalize();
    g.tallone = C['tallone_' + s]; g.punta = C['punta_' + s];
    {   // mesopiede: il retropiede (calcagno + astragalo) ruota sul punto d'appoggio del tallone, asse trasversale
      const gc = geo.find(e => e.o.en === (s === 'dx' ? 'Right' : 'Left') + ' calcaneus').g.attributes.position;
      let iy = 0; for (let i = 1; i < gc.count; i++) if (gc.getY(i) < gc.getY(iy)) iy = i;
      g.calcBasso = new V3(gc.getX(iy), gc.getY(iy), gc.getZ(iy));
      g.trasv = new V3().crossVectors(UP, g.pole).normalize();
      const prova = g.calcBasso.clone().addScaledVector(g.pole, 100).applyMatrix4(rotAttorno(g.trasv, 5, g.calcBasso));
      if (prova.y > g.calcBasso.y) g.trasv.negate();       // + = la testa dell'astragalo scende (arco che si abbassa)
    }
    const mal = D.centri['malleoli_' + s];
    g.asseCav = T(mal[1]).sub(T(mal[0])).normalize();
    g.Pperno = T(KV.perno);
    g.alza = Math.max(0, SPAZIO_CAVIGLIA - D.centri['spazio_caviglia_riposo_' + s]);
    g.psi0 = deg(Math.atan2(s === 'dx' ? -g.pole.x : g.pole.x, g.pole.z));
    g.centroTalo = bbox[(s === 'dx' ? 'Right' : 'Left') + ' talus'];
    g.lato = s === 'dx' ? -1 : 1;        // segno della direzione laterale (x)
  }
  // tabelle del ginocchio per (rollback, rotazione): interpolazione bilineare nella griglia precalcolata
  function tabelle(g, kr, sr, vv) {
    const key = kr.toFixed(3) + '|' + sr.toFixed(3) + '|' + vv;
    if (g.cache[key]) return g.cache[key];
    const iv = Math.max(0, g.KV.v.indexOf(vv === 'libero' ? 1 : 0));
    const TG = g.KV.tab[iv], TP = g.RV[iv];
    const [i, i2, x] = cerca(g.KV.k, kr), [j, j2, y] = cerca(g.KV.s, sr);
    const bl = (G, r, campo) => mix(mix(G[i][j][r][campo], G[i][j2][r][campo], y), mix(G[i2][j][r][campo], G[i2][j2][r][campo], y), x);
    const n = TG[0][0].length, tg = [], tp = [];
    for (let r = 0; r < n; r++) {
      tg.push({ f: TG[0][0][r].f, rv: bl(TG, r, 'rv'), t: bl(TG, r, 't'), D: bl(TG, r, 'D'), rot: bl(TG, r, 'rot'),
        varo: bl(TG, r, 'varo'), gl: bl(TG, r, 'gap_l'), gm: bl(TG, r, 'gap_m') });
      tp.push({ f: TP[0][0][r].f, g: bl(TP, r, 'g'), p: bl(TP, r, 'p'), e: bl(TP, r, 'err_tendine') });
    }
    return (g.cache[key] = { g: tg, p: tp });
  }
  function rel(g, tb, f) {
    const t = Tv(interp(tb.g, f, 't')), rv = Tv(interp(tb.g, f, 'rv')), a = rv.length();
    const R = a > 1e-9 ? rotAttorno(rv, deg(a), g.K) : new M4();
    return new M4().makeTranslation(t.x, t.y, t.z).multiply(R);
  }
  function relR(g, tb, f) {
    const p = Tv(interp(tb.p, f, 'p'));
    return new M4().makeTranslation(p.x, p.y, p.z).multiply(rotAttorno(Tv(g.KV.asse), g.KV.segno * interp(tb.p, f, 'g'), T(g.KV.centro)));
  }
  function flessioneDaDistanza(tb, d) {
    const r = tb.g;
    if (d >= r[0].D) return 0;
    for (let i = 0; i < r.length - 1; i++)
      if (d <= r[i].D && d >= r[i + 1].D) return r[i].f + (r[i].D - d) / (r[i].D - r[i + 1].D) * (r[i + 1].f - r[i].f);
    return r[r.length - 1].f;
  }
  const Ls = (L.dx.Ls + L.sx.Ls) / 2, Lt = (L.dx.Lt + L.sx.Lt) / 2;
  const KmR = L.dx.K.clone().add(L.sx.K).multiplyScalar(0.5);
  const R0 = {
    caviglia: deg(sag(KmR.clone().sub(Am))),
    ginocchio: deg(sag(KmR.clone().sub(Am)) - sag(Mr.clone().sub(KmR))),
    tronco: deg(sag(C.T1.clone().sub(Mr))),
    braccia: deg(Math.atan2(L.dx.d0.z, -L.dx.d0.y)),
  };
  const f2 = (a, k) => ({ z: Ls * Math.sin(a) + Lt * Math.sin(a - k), y: Ls * Math.cos(a) + Lt * Math.cos(a - k) });
  const base = f2(rad(R0.caviglia), rad(R0.ginocchio));
  function scostamento(K, A, H) {
    const u = H.clone().sub(A).normalize(), d = K.clone().sub(A);
    const o = d.sub(u.multiplyScalar(d.dot(u))); o.y = 0; return o;
  }
  // colonna lombare: centri articolari a metà tra i centri dei corpi vertebrali (stima)
  const cv = [1, 2, 3, 4, 5].map(i => bbox[LOMB[i - 1] + ' lumbar vertebra']);
  const GIUNTI = [   // [nome del segmento che inizia qui, centro]
    ['L5', cv[4].clone().multiplyScalar(1.5).sub(cv[3].clone().multiplyScalar(0.5))],   // L5-S1
    ['L4', cv[4].clone().add(cv[3]).multiplyScalar(0.5)],
    ['L3', cv[3].clone().add(cv[2]).multiplyScalar(0.5)],
    ['L2', cv[2].clone().add(cv[1]).multiplyScalar(0.5)],
    ['L1', cv[1].clone().add(cv[0]).multiplyScalar(0.5)],
    ['tronco', cv[0].clone().multiplyScalar(1.5).sub(cv[1].clone().multiplyScalar(0.5))], // T12-L1
  ];

  // ----- baricentro: punti di repere a riposo e masse dei segmenti (de Leva 1996, J Biomech 29:1223) -----
  const vertici = filtro => { const out = []; for (const e of geo) if (filtro(e)) { const a = e.g.attributes.position;
    for (let i = 0; i < a.count; i++) out.push(new V3(a.getX(i), a.getY(i), a.getZ(i))); } return out; };
  const estremo = (pts, f) => pts.reduce((b, v) => f(v) > f(b) ? v : b);
  const osso = n => vertici(e => e.o.en === n);
  const RP = {};       // punti di repere (stazione eretta, coordinate della scena)
  RP.VERT = estremo(vertici(e => /Frontal bone|parietal bone|Occipital bone/.test(e.o.en)), v => v.y);
  RP.CERV = estremo(osso('Seventh cervical vertebra'), v => -v.z);              // apice della spinosa di C7
  RP.XYPH = estremo(osso('Xiphoid process'), v => -v.y);
  RP.MIDH = Mr.clone();
  {   // ombelico (non è sullo scheletro): altezza del disco L3-L4, 20 mm davanti alla linea xifoide–sinfisi pubica (stima)
    const pub = estremo(vertici(e => /hip bone/.test(e.o.en)).filter(v => Math.abs(v.x - Mr.x) < 25), v => v.z);
    const y = (cv[2].y + cv[3].y) / 2, t = (y - RP.XYPH.y) / (pub.y - RP.XYPH.y);
    RP.OMPH = new V3(Mr.x, y, RP.XYPH.z + t * (pub.z - RP.XYPH.z) + 20);
  }
  for (const s of ['dx', 'sx']) {
    const Lr = s === 'dx' ? 'Right' : 'Left', g = L[s];
    const rad_ = estremo(osso(Lr + ' radius'), v => -v.y), uln = estremo(osso(Lr + ' ulna'), v => -v.y);
    RP['WJC_' + s] = rad_.clone().add(uln).multiplyScalar(0.5);
    RP['MET3_' + s] = estremo(osso(Lr + ' third metacarpal bone'), v => -v.y);
    const piedePts = vertici(e => e.sn === 'piede_' + s || e.sn === 'mesopiede_' + s || e.sn === 'calcagno_' + s);
    RP['TTIP_' + s] = estremo(piedePts, v => v.dot(g.pole));
    RP['MTH_' + s] = estremo(osso(Lr + ' first metatarsal bone'), v => v.dot(g.pole)).add(estremo(osso(Lr + ' fifth metatarsal bone'), v => v.dot(g.pole))).multiplyScalar(0.5);
    // bilanciere: low bar subito sotto la spina della scapola (sul deltoide posteriore), front sui deltoidi anteriori
    const sc = osso(Lr + ' scapula'), scY = sc.reduce((t, v) => t + v.y, 0) / sc.length;
    RP['SPINA_' + s] = estremo(sc.filter(v => v.y > scY), v => -v.z);
    const cl = osso(Lr + ' clavicle');
    RP['CLAV_' + s] = new V3(estremo(cl, v => v.z).x, cl.reduce((t, v) => t + v.y, 0) / cl.length, estremo(cl, v => v.z).z);   // x e z: punto più anteriore; y: altezza media della clavicola
  }
  const STATURA = RP.VERT.y - terra;
  for (const s of ['dx', 'sx']) {      // braccio e avambraccio a riposo: lunghezze e direzioni (palmo = 60% tra polso e 3º metacarpo)
    const g = L[s], palmo = RP['WJC_' + s].clone().lerp(RP['MET3_' + s], 0.6), avanti = new V3(0, 0, 1);
    g.Lu = g.S.distanceTo(g.E); g.Lf = g.E.distanceTo(palmo);
    g.f0 = palmo.clone().sub(g.E).normalize();
    g.W = RP['WJC_' + s]; g.Lw = g.E.distanceTo(g.W); g.Lh = g.W.distanceTo(palmo);
    g.w0 = g.W.clone().sub(g.E).normalize(); g.h0 = palmo.clone().sub(g.W).normalize();
    g.avw0 = avanti.clone().addScaledVector(g.w0, -avanti.dot(g.w0)).normalize();
    g.avh0 = avanti.clone().addScaledVector(g.h0, -avanti.dot(g.h0)).normalize();
    g.av0 = avanti.clone().addScaledVector(g.d0, -avanti.dot(g.d0)).normalize();
    g.avf0 = avanti.clone().addScaledVector(g.f0, -avanti.dot(g.f0)).normalize();
  }
  // posizione delle scapole e delle braccia per tipo di bilanciere (gradi della clavicola; stime, vedi note)
  // prot: + protrazione / − retrazione; elev: + elevazione; palmo: centro del palmo rispetto all'asse della sbarra (sistema del tronco);
  // gomito: direzione tipica del gomito (x verso l'esterno); presa: distanza tra i centri delle mani (mm); phi: elevazione dell'omero di partenza
  const SCAP = {
    high: { prot: -15, elev: -8, palmo: new V3(0, 12, -28), gomito: [0.35, -1, -0.45], presa: 560, phi: 60 },
    low: { prot: -20, elev: -8, palmo: new V3(0, 12, -28), gomito: [0.45, -0.65, -0.8], presa: 600, phi: 55 },
    front: { prot: 12, elev: 4, palmo: new V3(0, -15, 0), omero: [0.25, -0.1, 1], presa: 420, phi: 84 },   // omero: direzione fissa del braccio (gomiti alti), il polso si estende
  };
  // [segmento, da, a, massa ♂, CM ♂, massa ♀, CM ♀]: CM in frazione della lunghezza dal primo punto
  const DELEVA = [
    ['testa', 'VERT', 'CERV', 0.0694, 0.5002, 0.0668, 0.4841],
    ['tronco alto', 'CERV', 'XYPH', 0.1596, 0.5066, 0.1545, 0.5050],
    ['tronco medio', 'XYPH', 'OMPH', 0.1633, 0.4502, 0.1465, 0.4512],
    ['tronco basso', 'OMPH', 'MIDH', 0.1117, 0.6115, 0.1247, 0.4920],
    ['braccio', 'S', 'E', 0.0271, 0.5772, 0.0255, 0.5754],
    ['avambraccio', 'E', 'WJC', 0.0162, 0.4574, 0.0138, 0.4559],
    ['mano', 'WJC', 'MET3', 0.0061, 0.7900, 0.0056, 0.7474],
    ['coscia', 'H', 'K', 0.1416, 0.4095, 0.1478, 0.3612],
    ['gamba', 'K', 'A', 0.0433, 0.4395, 0.0481, 0.4352],
    ['piede', 'tallone', 'TTIP', 0.0137, 0.4415, 0.0129, 0.4014],
  ];
  // segmento del modello che porta un punto del tronco: dipende dall'altezza rispetto alle articolazioni lombari
  const segTronco = y => { let n = 'bacino'; for (const [nome, cg] of GIUNTI) if (y >= cg.y) n = nome; return n; };
  const MASSE = {};
  for (const sesso of ['m', 'f']) {
    const out = [];
    for (const [nome, a, b, mm, cm, mf, cf] of DELEVA) {
      const m = sesso === 'm' ? mm : mf, k = sesso === 'm' ? cm : cf;
      const arto = ['braccio', 'avambraccio', 'mano', 'coscia', 'gamba', 'piede'].includes(nome);
      for (const s of arto ? ['dx', 'sx'] : [null]) {
        const pt = n => s ? (RP[n + '_' + s] || L[s][n] || C[n + '_' + s]) : RP[n];
        const P = pt(a).clone().lerp(pt(b), k);
        const seg = !s ? (nome === 'testa' || nome === 'tronco alto' ? 'tronco' : segTronco(P.y))
          : nome === 'coscia' ? 'coscia_' + s : nome === 'gamba' ? 'gamba_' + s : nome === 'piede' ? 'piede_' + s : nome === 'braccio' ? 'braccio_' + s : nome === 'mano' ? 'mano_' + s : 'avambraccio_' + s;
        out.push({ nome, s, m, P, seg });
      }
    }
    MASSE[sesso] = out;
  }
  // posizione del bilanciere (centro della sbarra) a riposo, per lato; le distanze dai repere sono stime (vedi note)
  const BARRA = {
    high: s => ({ P: new V3(RP['SPINA_' + s].x, RP.CERV.y - 20, RP.CERV.z - 35), seg: 'tronco' }),
    low: s => ({ P: new V3(RP['SPINA_' + s].x, RP['SPINA_' + s].y - 45, RP['SPINA_' + s].z - 30), seg: 'scapola_' + s }),
    front: s => ({ P: new V3(RP['CLAV_' + s].x, RP['CLAV_' + s].y, RP['CLAV_' + s].z + 30), seg: 'clavicola_' + s }),
  };
  function baricentro(ist, c) {
    const SEG = ist.SEG, M = c.pesoKg;
    let tot = new V3(), mt = 0;
    for (const q of MASSE[c.sesso]) { tot.addScaledVector(q.P.clone().applyMatrix4(SEG[q.seg].matrix), q.m * M); mt += q.m * M; }
    let barra = null;
    if (c.bilanciere !== 'nessuno') {
      const b = ['dx', 'sx'].map(s => { const r = BARRA[c.bilanciere](s); return r.P.clone().applyMatrix4(SEG[r.seg].matrix); });
      barra = b[0].clone().add(b[1]).multiplyScalar(0.5); barra.x = Mr.x;
      tot.addScaledVector(barra, c.caricoKg); mt += c.caricoKg;
    }
    const G = tot.multiplyScalar(1 / mt);
    // appoggio: tallone, teste metatarsali e punta dei due piedi (lungo l'asse antero-posteriore)
    const piedi = ['dx', 'sx'].map(s => {
      const Pf = SEG['piede_' + s].matrix;
      return { tal: L[s].tallone.clone().applyMatrix4(SEG['calcagno_' + s].matrix).z, mth: RP['MTH_' + s].clone().applyMatrix4(Pf).z, tip: RP['TTIP_' + s].clone().applyMatrix4(Pf).z };
    });
    const media = k => (piedi[0][k] + piedi[1][k]) / 2, zT = media('tal'), zM = media('mth'), zP = media('tip');
    const perc = (G.z - zT) / (zP - zT) * 100;
    return { G, barra, perc, avampiede: clamp((G.z - zT) / (zM - zT), 0, 1) * 100, fuori: G.z < Math.min(piedi[0].tal, piedi[1].tal) || G.z > Math.max(piedi[0].tip, piedi[1].tip), zT, zP, altezza: (G.y - terra) / STATURA * 100 };
  }

  // ----- regole dei modelli -----
  // --- limiti articolari (gradi). att = attivo, pas = passivo / sotto carico. Fonti nelle note della pagina. ---
  const LIMITI = [
    { k: 'dorsi', nome: 'Tibio-tarsica: dorsiflessione', att: 20, pas: 38, max: 70, mis: m => m.dx.dorsi, risolve: true },
    { k: 'meso', nome: 'Mesopiede: dorsiflessione (arco che si abbassa)', att: 2, pas: 4, max: 10, mis: m => m.dx.meso, risolve: true },
    { k: 'sup', nome: 'Sottoastragalica: supinazione', att: 20, pas: 25, max: 45, mis: m => -m.dx.sottoastragalica, risolve: true },
    { k: 'pro', nome: 'Sottoastragalica: pronazione', att: 8, pas: 12, max: 30, mis: m => m.dx.sottoastragalica, risolve: true },
    { k: 'lassita', nome: 'Ginocchio: rotazione passiva oltre l’accoppiata (±)', att: 0, pas: 15, max: 30, mis: m => Math.abs(m.dx.libera), risolve: true },
    { k: 'ginFless', nome: 'Ginocchio: flessione', att: 140, pas: 155, max: 165, mis: m => m.dx.ginocchio },
    { k: 'ancaFless', nome: 'Anca: flessione (femore sul bacino)', att: 120, pas: 130, max: 150, mis: m => m.dx.anca_bacino },
    { k: 'ancaAbd', nome: 'Anca: abduzione', att: 25, pas: 33, max: 60, mis: m => m.dx.anca_abd },
    { k: 'ancaER', nome: 'Anca: rotazione esterna', att: 35, pas: 44, max: 70, mis: m => m.dx.anca_er },
    { k: 'ancaIR', nome: 'Anca: rotazione interna', att: 30, pas: 42, max: 60, mis: m => -m.dx.anca_er },
    { k: 'lombare', nome: 'Colonna lombare: flessione (T12–S1)', att: 40, pas: 55, max: 80, mis: m => m.retroversione },
  ];
  const limite = (c, k) => c.limiti === 'attivi' ? LIMITI.find(l => l.k === k).att : c.limiti === 'passivi' ? LIMITI.find(l => l.k === k).pas
    : c.limiti === 'personalizzati' ? c['lim_' + k] : null;
  const LIM0 = Object.fromEntries(LIMITI.map(l => ['lim_' + l.k, l.pas]));

  const BAR0 = { sesso: 'm', pesoKg: 80, bilanciere: 'nessuno', caricoKg: 100, presa: 0, equilibrio: 'libero', puntoPiede: 45, wBacino: 30, wTronco: 60, wCaviglia: 10, wBraccia: 0 };
  const PRESET = {
    'Rigido': { ...BAR0, limiti: 'nessuno', adatta: 'anche', ...LIM0, rollback: 0, rotazione: 0, astragalo: 'piede', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, retro: 0, retroInizio: 110, retroPiena: 130, liberaMax: 0, varoValgo: 'bloccato', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 380, extrarot: 25 },
    'Versione 4': { ...BAR0, limiti: 'nessuno', adatta: 'anche', ...LIM0, rollback: 1, rotazione: 0, astragalo: 'cupola', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, retro: 0, retroInizio: 110, retroPiena: 130, liberaMax: 0, varoValgo: 'bloccato', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 380, extrarot: 25 },
    'Realistico': { ...BAR0, limiti: 'passivi', adatta: 'anche', ...LIM0, rollback: 0.5, rotazione: 1, astragalo: 'inman', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, retro: 15, retroInizio: 110, retroPiena: 130, liberaMax: 0, varoValgo: 'libero', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 380, extrarot: 25 },
  };
  const cfg = { A: { ...PRESET['Realistico'], preset: 'Realistico' }, B: { ...PRESET['Rigido'], preset: 'Rigido' } };

  function piede(g, s, c) {
    const phi = (s === 'dx' ? -1 : 1) * rad(c.extrarot - g.psi0);
    const xT = (s === 'dx' ? -1 : 1) * c.larghezza / 2, Tt = g.tallone;
    let M = new M4().makeTranslation(xT, Tt.y, Tt.z).multiply(new M4().makeRotationY(phi))
      .multiply(new M4().makeTranslation(-Tt.x, -Tt.y, -Tt.z));
    if (c.tallone > 0) {     // tallone rialzato: il piede ruota attorno all'avampiede
      const d = g.pole.clone().applyMatrix4(new M4().extractRotation(M)), a = new V3().crossVectors(d, UP);
      const th = deg(Math.asin(Math.min(1, c.tallone / g.Lpiede)));
      M = rotAttorno(a, -th, g.punta.clone().applyMatrix4(M)).multiply(M);
    }
    return M;
  }
  // scompone q (unitario) in swing * twist attorno ad a; restituisce [twist (quat), angolo swing (gradi)]
  function twist(q, a) {
    const pr = q.x * a.x + q.y * a.y + q.z * a.z;
    const tw = new THREE.Quaternion(a.x * pr, a.y * pr, a.z * pr, q.w);
    if (tw.lengthSq() < 1e-12) tw.set(0, 0, 0, 1); else tw.normalize();
    const sw = q.clone().multiply(tw.clone().invert());
    return [tw, deg(2 * Math.acos(Math.min(1, Math.abs(sw.w))))];
  }
  function minimo(f, a, b, passo) {          // scansione grossolana + sezione aurea
    let best = a; for (let x = a; x <= b; x += passo) if (f(x) < f(best)) best = x;
    let lo = best - passo, hi = best + passo;
    for (let it = 0; it < 18; it++) { const m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618; if (f(m1) < f(m2)) hi = m2; else lo = m1; }
    return (lo + hi) / 2;
  }
  function asseSottoastragalica(g, s, c) {   // nel sistema del piede a riposo
    const h = g.pole.clone().applyAxisAngle(UP, (s === 'dx' ? 1 : -1) * rad(c.stDev));   // verso mediale
    return h.multiplyScalar(Math.cos(rad(c.stIncl))).addScaledVector(UP, Math.sin(rad(c.stIncl))).normalize();
  }

  // ----- posa di un modello -----
  const finto = { SEG: new Proxy({}, { get: (o, k) => (o[k] = o[k] || { matrix: new M4() }) }), misure: {}, posti: {} };
  function riferimento(c) {        // tibia nel piede in stazione eretta, con la stessa stance
    const key = ['larghezza', 'extrarot', 'tallone', 'rollback', 'rotazione', 'ginPunta', 'varoValgo'].map(k => c[k]).join('|');
    if (c._rifKey === key) return;
    const tmp = { ...c, astragalo: 'piede', guida: 'punta', _cattura: {}, _rif: null };
    posa({ ...R0 }, finto, tmp);
    c._rif = tmp._cattura; c._rifKey = key;
  }
  // --- Levenberg-Marquardt piccolo (pochi parametri, jacobiano numerico) ---
  function lm(res, x0, iter = 40) {
    let x = x0.slice(), r = res(x), c0 = r.reduce((a, v) => a + v * v, 0), lam = 1e-3;
    const n = x.length;
    for (let it = 0; it < iter && c0 > 1e-8; it++) {
      const J = [];
      for (let j = 0; j < n; j++) {
        const xh = x.slice(); xh[j] += 1e-3;
        const rh = res(xh); J.push(rh.map((v, i) => (v - r[i]) / 1e-3));
      }
      const A = [...Array(n)].map((_, i) => [...Array(n)].map((_, k) => J[i].reduce((a, v, m) => a + v * J[k][m], 0)));
      const gv = [...Array(n)].map((_, i) => J[i].reduce((a, v, m) => a + v * r[m], 0));
      let ok = false;
      for (let t = 0; t < 8 && !ok; t++) {
        const M = A.map((row, i) => row.map((v, k) => v + (i === k ? lam * (A[i][i] + 1e-6) : 0)).concat([-gv[i]]));
        for (let i = 0; i < n; i++) {           // eliminazione di Gauss
          let pv = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[pv][i])) pv = k;
          [M[i], M[pv]] = [M[pv], M[i]];
          for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let m = i; m <= n; m++) M[k][m] -= f * M[i][m]; }
        }
        const dx = Array(n).fill(0);
        for (let i = n - 1; i >= 0; i--) { let v = M[i][n]; for (let k = i + 1; k < n; k++) v -= M[i][k] * dx[k]; dx[i] = v / M[i][i]; }
        const xn = x.map((v, i) => v + dx[i]), rn = res(xn), cn = rn.reduce((a, v) => a + v * v, 0);
        if (cn < c0) { x = xn; r = rn; ok = c0 - cn > 1e-10 ? true : 'fine'; c0 = cn; lam = Math.max(1e-7, lam / 3); }
        else lam *= 4;
      }
      if (!ok || ok === 'fine') break;
    }
    return x;
  }

  // --- catena chiusa vera: piede (fermo a terra) -> sottoastragalica -> tibio-tarsica -> tibia -> ginocchio -> femore -> anca.
  // Incognite: dorsiflessione alfa, sottoastragalica beta, flessione del ginocchio, lassità assiale gamma.
  // Condizione: la testa del femore cade nel centro dell'anca. La lassità costa (si usa solo se la sottoastragalica è al limite).
  const K_MESO = 0.082 / 0.918;    // quota del mesopiede rispetto alla tibio-tarsica nel lunge in carico (Ward 2019, JOSPT)
  const retropiede = (g, Pf, de) => Pf.clone().multiply(rotAttorno(g.trasv, de, g.calcBasso));
  const mesopiede = (g, Pf, de) => Pf.clone().multiply(rotAttorno(g.trasv, de / 2, g.calcBasso));
  function catenaChiusa(g, s, c, tbs, H, Pf, u, x0, meta, senzaDorsi) {   // meta: direzione voluta del ginocchio (null = passivo)
    const sup = limite(c, 'sup') ?? 60, pro = limite(c, 'pro') ?? 60, lax = limite(c, 'lassita') ?? 45;
    const dmax = senzaDorsi ? 1e9 : (limite(c, 'dorsi') ?? 1e9), mmax = limite(c, 'meso') ?? 10;
    if (x0.length < 5) x0 = [...x0, 0];
    const [bLo, bHi] = s === 'dx' ? [-sup, pro] : [-pro, sup];
    const alza = new M4().makeTranslation(0, g.alza, 0);
    const assePerno = g.Pperno.clone().sub(g.A).normalize();
    const catena = x => {
      const [al, be, fl, ga, de] = x, flc = clamp(fl, 0, 150);
      const Mtal = retropiede(g, Pf, de).multiply(rotAttorno(u, be, g.centroTalo));
      const Mg = Mtal.clone().multiply(rotAttorno(g.asseCav, al, g.A)).multiply(alza);
      const Rg = rel(g, tbs, flc);
      const Mf = Mg.clone().multiply(rotAttorno(assePerno, -ga, g.A)).multiply(Rg.clone().invert());
      return { Mtal, Mg, Mf, Rg, fl: flc };
    };
    const ecc = (v, lo, hi) => v < lo ? lo - v : v > hi ? v - hi : 0;
    const res = x => {
      const k = catena(x), h = g.H.clone().applyMatrix4(k.Mf).sub(H);
      let rk = 0;
      if (meta) {        // ginocchio guidato: lo scostamento dalla linea anca-caviglia punta dove vuole il soggetto
        const At = g.A.clone().applyMatrix4(k.Mg), oh = scostamento(g.K.clone().applyMatrix4(k.Mf), At, H);
        const peso = clamp((k.fl - 30) / 30, 0, 1);     // la direzione del ginocchio conta solo a ginocchio flesso
        if (peso > 0 && oh.length() > 1e-6) rk = 2 * peso * deg(Math.atan2(new V3().crossVectors(meta, oh).y, meta.dot(oh)));
      }
      // equazioni (anca raggiunta, direzione del ginocchio) quasi rigide; la lassità costa poco ma si usa solo se serve
      return [20 * h.x, 20 * h.y, 20 * h.z, 2 * rk, 100 * ecc(x[1], bLo, bHi), 100 * ecc(x[2], 0, 150), 0.25 * x[3], 100 * ecc(x[3], -lax, lax), 100 * ecc(-x[0], -90, dmax), 3 * (x[4] - K_MESO * Math.max(0, -x[0])), 100 * ecc(x[4], -1, mmax)];
    };
    const costo = x => res(x).reduce((t, v) => t + v * v, 0);
    let x = lm(res, x0, 60);
    if (g.H.clone().applyMatrix4(catena(x).Mf).distanceTo(H) > 0.5) {
      // salto grande o minimo locale (es. il fotogramma precedente era in fondo): riparto dalla flessione stimata
      const At0 = g.A.clone().applyMatrix4(catena(x).Mg);
      for (const p of [[0, x0[1], flessioneDaDistanza(tbs, H.distanceTo(At0)), 0, 0], [0, 0, 0, 0, 0]]) {
        const y = lm(res, p, 60); if (costo(y) < costo(x)) x = y;
      }
    }
    const k = catena(x), miss = g.H.clone().applyMatrix4(k.Mf).distanceTo(H);
    const At = g.A.clone().applyMatrix4(k.Mg);
    return { x, miss, Mtal: k.Mtal, Mcalc: retropiede(g, Pf, x[4]), Mmeso: mesopiede(g, Pf, x[4]), Lg: { At, fl: k.fl, Rg: k.Rg, Mf: k.Mf, Mg: k.Mg, dist: H.distanceTo(At) } };
  }

  function posa(p, ist, c) {
    if (c.astragalo === 'inman' && !c._cattura) riferimento(c);
    const SEG = ist.SEG, misure = ist.misure, posti = ist.posti;
    const tb = { dx: tabelle(L.dx, c.rollback, c.rotazione, c.varoValgo), sx: tabelle(L.sx, c.rollback, c.rotazione, c.varoValgo) };
    const Pf = {}, Aw = {}, poleW = {};
    for (const s of ['dx', 'sx']) {
      const g = L[s];
      Pf[s] = piede(g, s, c);
      Aw[s] = g.A.clone().applyMatrix4(Pf[s]);
      poleW[s] = g.pole.clone().applyMatrix4(new M4().extractRotation(Pf[s])).setY(0).normalize();
    }
    const f = f2(rad(p.caviglia), rad(p.ginocchio));
    const Rt = new M4().makeRotationX(rad(p.tronco - R0.tronco));
    function bacinoMt(spost) {      // spost: spostamento antero-posteriore del bacino (mm, − = indietro)
      const Mn = new V3(Mr.x, 0, Mr.z + f.z - base.z + spost);
      let yMax = -Infinity;
      for (const s of ['dx', 'sx']) {
        const g = L[s], h = g.H.clone().sub(Mr).applyMatrix4(Rt);
        const Dk = interp(tb[s].g, Math.max(0, p.ginocchio), 'D') + g.alza;
        const dx = Mn.x + h.x - Aw[s].x, dz = Mn.z + h.z - Aw[s].z;
        yMax = Math.max(yMax, Aw[s].y - h.y + Math.sqrt(Math.max(0, Dk * Dk - dx * dx - dz * dz)));
      }
      Mn.y = yMax;
      return new M4().makeTranslation(Mn.x, Mn.y, Mn.z).multiply(Rt).multiply(new M4().makeTranslation(-Mr.x, -Mr.y, -Mr.z));
    }
    // limite di dorsiflessione: le anche arretrano quanto serve (talloni a terra), il tronco mantiene l'inclinazione del copione
    // spost (equilibrio): in avanti si somma prima del limite di caviglia, indietro dopo (indietro la dorsiflessione può solo calare)
    let indietro = 0;
    const spAv = Math.max(0, p.spost || 0), spInd = Math.min(0, p.spost || 0);
    const dLim = limite(c, 'dorsi');
    if (c.astragalo === 'inman' && dLim !== null && c.adatta === 'anche') {
      ist._cc = ist._cc || {};
      const g = L.dx, u0 = asseSottoastragalica(g, 'dx', c);
      const meta0 = c.guida === 'punta' ? poleW.dx.clone().applyAxisAngle(UP, -rad(c.ginPunta)) : null;
      let x0 = ist._cc.dx;
      const dorsi = sp => {
        const H = g.H.clone().applyMatrix4(bacinoMt(spAv + sp));
        const r = catenaChiusa(g, 'dx', c, tb.dx, H, Pf.dx, u0, x0 || [0, 0, flessioneDaDistanza(tb.dx, H.distanceTo(Aw.dx)), 0, 0], meta0, true);
        x0 = r.x; return -r.x[0];
      };
      // arretramento che porta la dorsiflessione al limite: regula falsi partendo dalla soluzione del fotogramma precedente
      // (la dorsiflessione cala in modo monotono quando il bacino arretra): 3-5 soluzioni della catena invece di 18.
      const e0 = dorsi(0) - dLim;
      if (e0 > 0) {
        let a = 0, ea = e0, b = Math.min(-1, ist._ind ?? -40), eb = dorsi(b) - dLim;
        while (eb > 0 && b > -400) { a = b; ea = eb; b = Math.max(-400, b * 2); eb = dorsi(b) - dLim; }
        for (let it = 0; it < 12 && Math.abs(eb) > 0.05 && Math.abs(a - b) > 0.2; it++) {
          const m = clamp(b - eb * (b - a) / (eb - ea), Math.min(a, b) + 0.05, Math.max(a, b) - 0.05), em = dorsi(m) - dLim;
          if ((em > 0) === (ea > 0)) { a = m; ea = em; } else { b = m; eb = em; }
        }
        indietro = eb <= 0.05 ? b : a;
      }
      if (indietro) ist._ind = indietro;
    }
    const Mt = bacinoMt(spAv + indietro + spInd);

    // --- gambe ---
    const gam = {};
    for (const s of ['dx', 'sx']) {
      const g = L[s], pole = poleW[s];
      let A = Aw[s];
      const H = g.H.clone().applyMatrix4(Mt);
      // gamba per una direzione voluta del ginocchio (gradi rispetto alla punta, + = fuori)
      function costruisci(metaDeg) {
        const meta = pole.clone().applyAxisAngle(UP, (s === 'dx' ? -1 : 1) * rad(metaDeg));
        let dirT = H.clone().sub(A).normalize(), At, fl, Rg, Arel, Mf, w, dist;
        for (let k = 0; k < 2; k++) {
          At = A.clone().addScaledVector(dirT, g.alza);
          dist = H.distanceTo(At);
          fl = flessioneDaDistanza(tb[s], dist);
          Rg = rel(g, tb[s], fl);
          Arel = g.A.clone().applyMatrix4(Rg);
          let guida = meta.clone();
          for (let it = 0; it < 8; it++) {
            w = pianoGamba(H, At, guida).w;
            Mf = rigido(base3(g.H.clone().sub(Arel), g.wr), base3(H.clone().sub(At), w), g.H, H);
            const oh = scostamento(g.K.clone().applyMatrix4(Mf), At, H);
            const peso = clamp((fl - 10) / 20, 0, 1);
            if (peso === 0) break;
            const err = Math.atan2(new V3().crossVectors(meta, oh).y, meta.dot(oh));
            if (Math.abs(err) < 0.002) break;
            guida.applyAxisAngle(UP, -err * peso);
          }
          dirT = g.K.clone().applyMatrix4(Mf).sub(A).normalize();
        }
        return { At, fl, Rg, Mf, dist, Mg: Mf.clone().multiply(Rg) };
      }
      // piede (sottoastragalica di Inman + tibio-tarsica): rotazione tibia–piede non spiegata
      const qPf = new THREE.Quaternion().setFromRotationMatrix(new M4().extractRotation(Pf[s])).invert();
      const qRef = c._rif ? c._rif[s].clone().invert() : new THREE.Quaternion();
      const u = asseSottoastragalica(g, s, c);
      function analisi(Lg) {
        // rotazione assiale libera della tibia: asse caviglia → centro del piatto mediale.
        // Caviglia e contatto mediale restano fermi, il compartimento laterale scorre sul piatto (perno mediale).
        const Kw = T(g.KV.perno).applyMatrix4(Lg.Mg), asseT = Kw.clone().sub(Lg.At).normalize();
        const qMg = new THREE.Quaternion().setFromRotationMatrix(new M4().extractRotation(Lg.Mg));
        const qG = gm => qPf.clone().multiply(new THREE.Quaternion().setFromAxisAngle(asseT, rad(gm))).multiply(qMg).multiply(qRef);
        const res = (gm, b) => twist(new THREE.Quaternion().setFromAxisAngle(u, -rad(b)).multiply(qG(gm)), g.asseCav)[1];
        // segno di b: a destra + = pronazione del piede; a sinistra l'asse è speculare e il segno si inverte
        const [bLo, bHi] = s === 'dx' ? [-c.stSup, c.stPro] : [-c.stPro, c.stSup];
        return { Kw, asseT, res, beta: gm => clamp(minimo(b => res(gm, b), bLo, bHi, 2.5), bLo, bHi) };
      }
      // con la sottoastragalica di Inman la gamba si risolve sempre in catena chiusa (tibia vincolata al mortaio);
      // "punta": il ginocchio è guidato sulla punta (controllo attivo dei rotatori d'anca); "catena": passivo
      const catena = c.astragalo === 'inman';
      const ginMeta = c.ginPunta;
      let Lg, cc = null;
      if (catena) {
        // partenza: soluzione del fotogramma precedente (o stazione eretta)
        ist._cc = ist._cc || {};
        const x0 = ist._cc[s] || [0, 0, flessioneDaDistanza(tb[s], H.distanceTo(A)), 0, 0];
        const meta = c.guida === 'punta' ? pole.clone().applyAxisAngle(UP, (s === 'dx' ? -1 : 1) * rad(c.ginPunta)) : null;
        cc = catenaChiusa(g, s, c, tb[s], H, Pf[s], u, x0, meta);
        ist._cc[s] = cc.x; Lg = cc.Lg;
      } else Lg = costruisci(ginMeta);
      // --- astragalo ---
      let Mtal, stAng = 0, residuo = 0, libera = 0, Mg = Lg.Mg;
      const qRelDi = Lg => new THREE.Quaternion().setFromRotationMatrix(new M4().extractRotation(Pf[s]).invert().multiply(new M4().extractRotation(Lg.Mg)));
      if (c._cattura) c._cattura[s] = qRelDi(Lg).clone();
      if (c.astragalo === 'piede') {
        Mtal = Pf[s].clone(); residuo = twist(qRelDi(Lg), g.asseCav)[1];
      } else if (c.astragalo === 'cupola') {
        const [tw] = twist(qRelDi(Lg), g.asseCav);
        const sw = qRelDi(Lg).multiply(tw.clone().invert());
        stAng = deg(2 * Math.acos(Math.min(1, Math.abs(sw.w))));
        Mtal = Pf[s].clone().multiply(new M4().makeTranslation(g.A.x, g.A.y, g.A.z))
          .multiply(new M4().makeRotationFromQuaternion(sw)).multiply(new M4().makeTranslation(-g.A.x, -g.A.y, -g.A.z));
      } else {
        if (cc) { stAng = cc.x[1]; libera = cc.x[3]; Mtal = cc.Mtal; Mg = Lg.Mg; A = Lg.At; }
        // la sottoastragalica sposta la cupola dell'astragalo: la gamba va ricostruita sulla caviglia spostata
        for (let pass = 0; pass < 3 && !cc; pass++) {
          const an = analisi(Lg);
          // ginocchio guidato: la rotazione che il piede non spiega la prende la lassità assiale del ginocchio
          libera = (!catena && c.liberaMax > 0) ? clamp(minimo(gm => an.res(gm, an.beta(gm)), -c.liberaMax, c.liberaMax, Math.max(1, c.liberaMax / 6)), -c.liberaMax, c.liberaMax) : 0;
          stAng = an.beta(libera); residuo = an.res(libera, stAng);
          Mtal = Pf[s].clone().multiply(rotAttorno(u, stAng, g.centroTalo));
          Mg = libera ? rotAttorno(an.asseT, libera, Lg.At).multiply(Lg.Mg) : Lg.Mg;
          const A2 = g.A.clone().applyMatrix4(Mtal);
          if (A2.distanceTo(A) < 0.2 || pass === 2) break;
          A = A2; Lg = costruisci(ginMeta);
        }
      }
      const { fl, dist, Mf } = Lg;
      SEG['coscia_' + s].matrix.copy(Mf);
      SEG['rotula_' + s].matrix.copy(Mf.clone().multiply(relR(g, tb[s], fl)));
      SEG['piede_' + s].matrix.copy(Pf[s]);
      SEG['calcagno_' + s].matrix.copy(cc ? cc.Mcalc : Pf[s]);
      SEG['mesopiede_' + s].matrix.copy(cc ? cc.Mmeso : Pf[s]);
      SEG['gamba_' + s].matrix.copy(Mg);
      SEG['astragalo_' + s].matrix.copy(Mtal);
      const K = g.K.clone().applyMatrix4(Mf);
      posti['anca_' + s] = H; posti['ginocchio_' + s] = K; posti['caviglia_' + s] = A.clone();
      gam[s] = { H, K, A, fl, dist, pole, stAng, residuo, libera, chiusura: cc ? cc.miss : 0, dorsi: cc ? -cc.x[0] : undefined, meso: cc ? cc.x[4] : 0, Mf: Lg.Mf, rot: interp(tb[s].g, fl, 'rot'), varo: interp(tb[s].g, fl, 'varo'), gl: interp(tb[s].g, fl, 'gl'), gm: interp(tb[s].g, fl, 'gm'), tendine: interp(tb[s].p, fl, 'e'), Pf: Pf[s] };
    }

    // --- bacino e colonna lombare: retroversione oltre una soglia di flessione d'anca ---
    const trR = C.T1.clone().sub(Mr).applyMatrix4(new M4().extractRotation(Mt)).normalize();
    const ancaRigida = s => deg(trR.angleTo(gam[s].H.clone().sub(gam[s].K).normalize()));
    const phi0 = (ancaRigida('dx') + ancaRigida('sx')) / 2;
    const xr = clamp((phi0 - c.retroInizio) / Math.max(1, c.retroPiena - c.retroInizio), 0, 1);
    const rho = c.retro * xr * xr * (3 - 2 * xr);
    const Mb = Mt.clone().multiply(rotAttorno(XAX, -rho, Mr));
    SEG.bacino.matrix.copy(Mb);
    let Mv = Mb;
    for (const [nome, cg] of GIUNTI) {
      Mv = Mv.clone().multiply(rotAttorno(XAX, rho / GIUNTI.length, cg));
      SEG[nome].matrix.copy(Mv);
    }
    const Mtor = Mv;          // torace: stesso orientamento comandato, spostato dalla catena lombare
    const giu = new V3(0, -1, 0).applyMatrix4(new M4().extractRotation(Mtor));

    // --- braccia e cingolo scapolare ---
    // senza bilanciere: braccia tese come da copione. Con il bilanciere: le scapole si posizionano (retrazione nel back squat,
    // protrazione ed elevazione nel front rack), le mani impugnano la sbarra e il gomito si risolve con una cinematica inversa a 2 segmenti.
    const Rtor = new M4().extractRotation(Mtor);
    const stile = c.bilanciere !== 'nessuno' ? SCAP[c.bilanciere] : null;
    const cingolo = (s, phi) => {
      const g = L[s], dx = s === 'dx', ruot = 0.4 * Math.max(0, phi - 30);
      const elev = stile ? stile.elev + 0.05 * phi : 0.1 * phi, prot = stile ? stile.prot : 0;
      const Mc = Mtor.clone().multiply(rotAttorno(UP, dx ? prot : -prot, g.SC)).multiply(rotAttorno(new V3(0, 0, 1), dx ? -elev : elev, g.SC));
      const Ms = Mc.clone().multiply(rotAttorno(g.nScap, ruot, g.AC));
      SEG['clavicola_' + s].matrix.copy(Mc); SEG['scapola_' + s].matrix.copy(Ms);
      return { Mc, Ms, ruot, prot, elev, S: g.S.clone().applyMatrix4(Ms) };
    };
    if (!stile) {
      for (const s of ['dx', 'sx']) {
        const g = L[s];
        const sg = Math.sign(g.d0.x), ab0 = Math.asin(Math.min(1, Math.abs(g.d0.x)));
        const ab = ab0 * Math.max(0, 1 - (p.braccia - R0.braccia) / 60), b = rad(p.braccia);
        const dt = new V3(sg * Math.sin(ab), -Math.cos(ab) * Math.cos(b), Math.cos(ab) * Math.sin(b));
        const phi = deg(dt.angleTo(giu));
        const { Ms, ruot, S } = cingolo(s, phi);
        const dc = g.d0.clone().applyMatrix4(new M4().extractRotation(Ms));
        const q = new THREE.Quaternion().setFromUnitVectors(dc.normalize(), dt);
        const Mbr = new M4().makeTranslation(S.x, S.y, S.z).multiply(new M4().makeRotationFromQuaternion(q)).multiply(new M4().makeTranslation(-S.x, -S.y, -S.z)).multiply(Ms);
        SEG['braccio_' + s].matrix.copy(Mbr); SEG['avambraccio_' + s].matrix.copy(Mbr); SEG['mano_' + s].matrix.copy(Mbr);
        posti['spalla_' + s] = S;
        gam[s].spalla = phi; gam[s].scapola = ruot; gam[s].gomito = 0; gam[s].presa = 0; gam[s].prot = 0;
      }
    } else {
      const presa = (c.presa > 0 ? c.presa : stile.presa) / 2;
      ist._phi = ist._phi || { dx: stile.phi, sx: stile.phi };
      for (let pass = 0; pass < 2; pass++) {
        const cg = { dx: cingolo('dx', ist._phi.dx), sx: cingolo('sx', ist._phi.sx) };
        const bp = ['dx', 'sx'].map(s => { const r = BARRA[c.bilanciere](s); return r.P.clone().applyMatrix4(SEG[r.seg].matrix); });
        const barC = bp[0].clone().add(bp[1]).multiplyScalar(0.5); barC.x = Mr.x;
        let cambia = 0;
        for (const s of ['dx', 'sx']) {
          const g = L[s], lat = s === 'dx' ? -1 : 1, S = cg[s].S;
          const Gt = barC.clone().add(new V3(lat * presa, 0, 0)).add(stile.palmo.clone().applyMatrix4(Rtor));
          if (stile.omero) {
            // front rack: omero in avanti (gomiti alti), avambraccio verso la sbarra con flessione massima 150°,
            // la mano si estende sul polso per arrivare alla sbarra (presa con le dita)
            const Lu = g.Lu, Lw = g.Lw, Lh = g.Lh;
            const d1 = new V3(lat * stile.omero[0], stile.omero[1], stile.omero[2]).applyMatrix4(Rtor).normalize();
            const E = S.clone().addScaledVector(d1, Lu);
            let f1 = Gt.clone().sub(E).normalize();
            const fmax = rad(150);
            if (d1.angleTo(f1) > fmax) {
              const ax = new V3().crossVectors(d1, f1).normalize();
              f1 = d1.clone().applyAxisAngle(ax, fmax);
            }
            const W = E.clone().addScaledVector(f1, Lw);
            let h = Gt.clone().sub(W); const dh = h.length();
            h = dh > 15 ? h.normalize() : f1.clone();
            const flex = deg(d1.angleTo(f1));
            let w1 = f1.clone().addScaledVector(d1, -d1.dot(f1)); w1 = w1.length() > 0.05 ? w1.normalize() : UP.clone();
            let wf = d1.clone().negate().addScaledVector(f1, f1.dot(d1)); wf = wf.length() > 0.05 ? wf.normalize() : w1.clone();
            // estensione del polso: il palmo guarda dalla parte opposta al dorso, che si piega verso l avambraccio
            let wh = f1.clone().addScaledVector(h, -h.dot(f1)); wh = wh.length() > 0.05 ? wh.normalize() : wf.clone();
            SEG['braccio_' + s].matrix.copy(rigido(base3(g.d0, g.av0), base3(d1, w1), g.S, S));
            SEG['avambraccio_' + s].matrix.copy(rigido(base3(g.w0, g.avw0), base3(f1, wf), g.E, E));
            SEG['mano_' + s].matrix.copy(rigido(base3(g.h0, g.avh0), base3(h, wh), g.W, W));
            const phi = deg(d1.angleTo(giu));
            cambia = Math.max(cambia, Math.abs(phi - ist._phi[s])); ist._phi[s] = phi;
            posti['spalla_' + s] = S;
            gam[s].spalla = phi; gam[s].scapola = cg[s].ruot; gam[s].gomito = flex; gam[s].presa = Math.max(0, dh - Lh); gam[s].prot = cg[s].prot;
            gam[s].polso = deg(f1.angleTo(h));
            continue;
          }
          const hint = new V3(lat * stile.gomito[0], stile.gomito[1], stile.gomito[2]).applyMatrix4(Rtor).normalize();
          // cinematica inversa: gomito sul cerchio delle soluzioni, il più vicino alla direzione tipica dello stile
          const Lu = g.Lu, Lf = g.Lf, dmin = Math.sqrt(Lu * Lu + Lf * Lf - 2 * Lu * Lf * Math.cos(rad(30))), dmax = Lu + Lf - 0.5;
          const v = Gt.clone().sub(S), d0 = v.length(), d = clamp(d0, dmin, dmax), a = v.normalize();
          const x = (Lu * Lu - Lf * Lf + d * d) / (2 * d), r = Math.sqrt(Math.max(0, Lu * Lu - x * x));
          const n = hint.clone().addScaledVector(a, -hint.dot(a)).normalize();
          const E = S.clone().addScaledVector(a, x).addScaledVector(n, r), G = S.clone().addScaledVector(a, d);
          const d1 = E.clone().sub(S).normalize(), f1 = G.clone().sub(E).normalize();
          const flex = deg(d1.angleTo(f1));
          let w1 = f1.clone().addScaledVector(d1, -d1.dot(f1));
          w1 = w1.length() > 0.05 ? w1.normalize() : n.clone();
          let wf = d1.clone().negate().addScaledVector(f1, f1.dot(d1));
          wf = wf.length() > 0.05 ? wf.normalize() : w1.clone();
          const Mbr = rigido(base3(g.d0, g.av0), base3(d1, w1), g.S, S);
          const Mav = rigido(base3(g.f0, g.avf0), base3(f1, wf), g.E, E);
          SEG['braccio_' + s].matrix.copy(Mbr); SEG['avambraccio_' + s].matrix.copy(Mav); SEG['mano_' + s].matrix.copy(Mav);
          const phi = deg(d1.angleTo(giu));
          cambia = Math.max(cambia, Math.abs(phi - ist._phi[s])); ist._phi[s] = phi;
          posti['spalla_' + s] = S;
          gam[s].spalla = phi; gam[s].scapola = cg[s].ruot; gam[s].gomito = flex; gam[s].presa = d0 - d; gam[s].prot = cg[s].prot;
        }
        if (cambia < 2) break;
      }
    }

    // --- misure ---
    const bacR = C.T1.clone().sub(Mr).applyMatrix4(new M4().extractRotation(Mb)).normalize();
    // anca: rotazione del femore nel sistema del bacino (Euler XZY: flessione, abduzione, rotazione assiale)
    const anca3 = s => {
      const R = new M4().extractRotation(Mb).invert().multiply(new M4().extractRotation(gam[s].Mf));
      const e = new THREE.Euler().setFromRotationMatrix(R, 'XZY'), sg = s === 'dx' ? -1 : 1;
      return { abd: sg * deg(e.z), er: sg * deg(e.y) };
    };
    for (const s of ['dx', 'sx']) {
      const g = L[s], m = gam[s];
      const cosc = m.H.clone().sub(m.K).normalize(), tib = m.K.clone().sub(m.A).normalize();
      const kh = scostamento(m.K, m.A, m.H);
      misure[s] = {
        caviglia: deg(tib.angleTo(UP)), ginocchio: m.fl,
        anca: deg(trR.angleTo(cosc)), anca_bacino: deg(bacR.angleTo(cosc)) - ANCA0,
        rot_tibia: m.rot, libera: s === 'dx' ? m.libera : -m.libera, varo: m.varo, gap_lat: m.gl, gap_med: m.gm, tendine: m.tendine, sottoastragalica: s === 'dx' ? m.stAng : -m.stAng, residuo: m.residuo, chiusura: m.chiusura, meso: m.meso, dorsi: m.dorsi ?? deg(tib.angleTo(UP)), anca_abd: anca3(s).abd, anca_er: anca3(s).er,
        ginocchio_oltre_punta: m.K.clone().sub(g.punta.clone().applyMatrix4(m.Pf)).dot(m.pole),
        ginocchio_vs_punta: m.fl > 20 && kh.length() > 5 ? deg(Math.atan2(new V3().crossVectors(m.pole, kh).y, m.pole.dot(kh))) : 0,
        spalla_rel: m.spalla, scapola: m.scapola, gomito: m.gomito, prot: m.prot, presa: m.presa, distacco_anca: Math.max(0, m.dist - tb[s].g[0].D),
      };
    }
    misure.retroversione = rho;
    misure.tronco = p.tronco;
    misure.anche_altezza = Mr.clone().applyMatrix4(Mt).y - terra;
    misure.anche_indietro = -indietro;
  }

  // ----- copione -----
  const DEF = `0.0 | = | = | = | =
0.5 | = | = | = | =
2.5 | 36 | 125 | 45 | 85
3.2 | 36 | 125 | 45 | 85
5.0 | = | = | = | =
5.5 | = | = | = | =`;
  const CH = ['caviglia', 'ginocchio', 'tronco', 'braccia'];
  let chiavi = [];
  const elCop = document.getElementById('copione'), elErr = document.getElementById('errore');
  function leggiCopione() {
    try {
      const k = elCop.value.trim().split('\n').filter(r => r.trim()).map((r, i) => {
        const c = r.split('|').map(x => x.trim());
        if (c.length !== 5) throw `riga ${i + 1}: servono 5 colonne`;
        const o = { t: parseFloat(c[0]) };
        CH.forEach((n, j) => { o[n] = c[j + 1] === '=' ? R0[n] : parseFloat(c[j + 1]); if (isNaN(o[n])) throw `riga ${i + 1}: ${n} non è un numero`; });
        if (isNaN(o.t)) throw `riga ${i + 1}: tempo non valido`;
        return o;
      }).sort((a, b) => a.t - b.t);
      if (k.length < 2) throw 'servono almeno 2 righe';
      chiavi = k; elErr.textContent = '';
      document.getElementById('scrub').max = k[k.length - 1].t;
    } catch (e) { elErr.textContent = e; }
  }
  const liscio = x => x * x * (3 - 2 * x);
  function aTempo(t) {
    let i = 0; while (i < chiavi.length - 2 && t > chiavi[i + 1].t) i++;
    const a = chiavi[i], b = chiavi[i + 1];
    const x = liscio(clamp((t - a.t) / Math.max(b.t - a.t, 1e-6), 0, 1));
    const p = {}; CH.forEach(n => p[n] = a[n] + (b[n] - a[n]) * x);
    return p;
  }
  elCop.value = DEF; elCop.oninput = leggiCopione; leggiCopione();

  // ----- comandi -----
  const RANGE = { caviglia: [-10, 50], ginocchio: [0, 150], tronco: [-10, 80], braccia: [-20, 180] };
  const NOMI = { caviglia: 'Caviglia (tibia in avanti)', ginocchio: 'Ginocchio (flessione)', tronco: 'Tronco (inclinazione)', braccia: 'Braccia (in avanti)' };
  const elCur = document.getElementById('cursori'), cur = {};
  for (const n of CH) {
    const d = document.createElement('div'); d.className = 'cursore';
    d.innerHTML = `<label>${NOMI[n]}<b></b></label><input type="range" min="${RANGE[n][0]}" max="${RANGE[n][1]}" step="0.5">`;
    cur[n] = d; elCur.appendChild(d);
    d.querySelector('input').oninput = () => { inPlay(false); posaDaCursori(); };
  }
  let pCorr = null;
  function scriviCursori(p) { for (const n of CH) { cur[n].querySelector('input').value = p[n]; cur[n].querySelector('b').textContent = p[n].toFixed(1) + '°'; } }
  function posaDaCursori() { const p = {}; for (const n of CH) p[n] = parseFloat(cur[n].querySelector('input').value); scriviCursori(p); posaTutto(p); }
  // equilibrio: il baricentro (corpo + bilanciere) resta sul punto scelto del piede.
  // La correzione si divide tra bacino, tronco, caviglia e braccia nelle percentuali scelte; chi arriva al limite si ferma e il resto lo fanno gli altri.
  const PASSO = { spost: 10, tronco: 2, caviglia: 2, braccia: 5 };
  const LIMG = { spost: [-400, 400], tronco: [-10, 80], caviglia: [-10, 50], braccia: [-20, 180] };
  function posaModello(p, ist, c) {
    const W = { spost: c.wBacino, tronco: c.wTronco, caviglia: c.wCaviglia, braccia: c.wBraccia };
    const somma = Object.values(W).reduce((a, b) => a + b, 0);
    const valuta = d => {
      const q = { ...p, spost: clamp(d.spost, ...LIMG.spost) };
      for (const k of ['tronco', 'caviglia', 'braccia']) q[k] = clamp(p[k] + d[k], ...LIMG[k]);
      posa(q, ist, c); return { b: baricentro(ist, c), q };
    };
    const zero = { spost: 0, tronco: 0, caviglia: 0, braccia: 0 };
    let r = valuta(zero), target = null, corr = null;
    if (c.equilibrio === 'vincolato' && somma > 0) {
      target = r.b.zT + c.puntoPiede / 100 * (r.b.zP - r.b.zT);
      // sensibilità del baricentro ai compensi: riusate dal fotogramma precedente se la configurazione è la stessa
      const chiave = JSON.stringify([W, c.bilanciere, c.caricoKg, c.pesoKg, c.sesso, c.presa, Math.sign(target - r.b.G.z)]);
      const dir = {}, r0 = r, riusa = !!(ist._eq && ist._eq.chiave === chiave);
      if (riusa) Object.assign(dir, ist._eq.dir);
      else for (const k of Object.keys(W)) {
        dir[k] = 0; if (!W[k]) continue;
        const h = PASSO[k] * Math.sign(target - r.b.G.z || 1);     // sensibilità nella direzione che serve (dall'altra parte può esserci un limite)
        const gk = (valuta({ ...zero, [k]: h }).b.G.z - r.b.G.z) / h;
        if (Math.abs(gk * PASSO[k]) > 1) dir[k] = W[k] / somma / gk;     // un compenso che non sposta il baricentro (es. bloccato da un limite) cede la sua quota
      }
      r = r0;
      const dDi = lam => Object.fromEntries(Object.keys(W).map(k => [k, lam * dir[k]]));
      const err = lam => { r = valuta(dDi(lam)); return r.b.G.z - target; };
      let l0 = 0, e0 = r.b.G.z - target, l1 = -e0, e1 = err(l1), it = 0;
      for (; it < 8 && Math.abs(e1) > 0.5; it++) {
        const l2 = Math.abs(e1 - e0) > 1e-6 ? l1 - e1 * (l1 - l0) / (e1 - e0) : l1 - e1;
        l0 = l1; e0 = e1; l1 = clamp(l2, -2000, 2000); e1 = err(l1);
      }
      // se la convergenza è stata lenta, al prossimo fotogramma le sensibilità si ricalcolano
      ist._eq = it <= 3 && Math.abs(e1) <= 0.5 ? { chiave, dir: { ...dir } } : null;
      corr = { spost: r.q.spost, tronco: r.q.tronco - p.tronco, caviglia: r.q.caviglia - p.caviglia, braccia: r.q.braccia - p.braccia, errore: e1 };
    }
    ist.bar = r.b; ist.corr = corr;
    // per gli avvisi: quali compensi non hanno potuto lavorare
    const NOMI = { spost: 'bacino', tronco: 'tronco', caviglia: 'caviglia', braccia: 'braccia' };
    const info = { somma, attivi: Object.keys(W).filter(k => W[k] > 0).map(k => NOMI[k]), saturi: [] };
    if (corr) {
      if (r.q.spost <= LIMG.spost[0] + 1 || r.q.spost >= LIMG.spost[1] - 1) info.saturi.push('bacino (spostamento massimo ±40 cm)');
      for (const k of ['tronco', 'caviglia', 'braccia']) if (W[k] > 0 && (r.q[k] <= LIMG[k][0] + 0.1 || r.q[k] >= LIMG[k][1] - 0.1)) info.saturi.push(`${NOMI[k]} (arrivato a ${r.q[k].toFixed(0)}°, fine corsa ${LIMG[k][0]}…${LIMG[k][1]}°)`);
      if (W.caviglia > 0 && ist.misure.dx && limite(c, 'dorsi') !== null && ist.misure.dx.dorsi >= limite(c, 'dorsi') - 0.5) info.saturi.push(`caviglia (dorsiflessione al limite di ${limite(c, 'dorsi')}°)`);
    }
    ist.misure.corr_info = info;
    Object.assign(ist.misure, { bar_perc: r.b.perc, bar_avampiede: r.b.avampiede, bar_altezza: r.b.altezza, bar_fuori: r.b.fuori,
      corr_bacino: corr ? corr.spost : undefined, corr_tronco: corr ? corr.tronco : undefined, corr_caviglia: corr ? corr.caviglia : undefined,
      corr_braccia: corr ? corr.braccia : undefined, corr_errore: corr ? corr.errore : undefined });
    disegnaBaricentro(ist, c, r.b, target);
  }
  function posaTutto(p) {
    pCorr = p;
    posaModello(p, IST.A, cfg.A);
    if (modo !== 'A') posaModello(p, IST.B, cfg.B);
    aggiornaMisure();
  }

  // ----- regole: pannello -----
  const gradi = v => v.toFixed(0) + '°';
  const REGOLE = [
    { sez: 'Ginocchio' },
    { k: 'rollback', min: 0, max: 1, step: 0.05, nome: 'Rollback dei condili (a 120°)', fmt: v => `${Math.round(v * 100)}% (${(v * 12).toFixed(0)} mm)` },
    { k: 'rotazione', min: 0, max: 1.5, step: 0.05, nome: 'Rotazione tibia (a 120°)', fmt: v => `${Math.round(v * 100)}% (${(v * 20).toFixed(0)}°)` },
    { k: 'varoValgo', scelte: [['libero', 'Varo-valgo libero: entrambi i condili appoggiati'], ['bloccato', 'Varo-valgo bloccato: appoggio solo dove è più vicino (v4)']] },
    { k: 'guida', scelte: [['punta', 'Ginocchio guidato sulla punta (controllo attivo dei rotatori d’anca)'], ['catena', 'Passivo: il ginocchio va dove lo portano piede e ginocchio']], se: c => c.astragalo === 'inman' },
    { k: 'ginPunta', min: -20, max: 15, step: 1, nome: 'Ginocchio rispetto alla punta (+ fuori, − valgo)', fmt: gradi, se: c => !(c.astragalo === 'inman' && c.guida === 'catena') },
    { sez: 'Piede e caviglia' },
    { k: 'astragalo', scelte: [['piede', 'Astragalo fermo col piede (rigido)'], ['cupola', 'Astragalo segue la tibia (v4)'], ['inman', 'Sottoastragalica sull\'asse di Inman']] },
    { k: 'stIncl', min: 20, max: 65, step: 1, nome: 'Asse sottoastragalica: inclinazione', fmt: gradi, se: c => c.astragalo === 'inman' },
    { k: 'stDev', min: 0, max: 45, step: 1, nome: 'Asse sottoastragalica: deviazione mediale', fmt: gradi, se: c => c.astragalo === 'inman' },
    { k: 'tallone', min: 0, max: 40, step: 1, nome: 'Tallone rialzato (scarpa)', fmt: v => v.toFixed(0) + ' mm' },
    { k: 'larghezza', min: 150, max: 600, step: 5, nome: 'Larghezza talloni (centro–centro)', fmt: v => v.toFixed(0) + ' mm' },
    { k: 'extrarot', min: 0, max: 45, step: 1, nome: 'Extrarotazione delle punte', fmt: gradi },
    { sez: 'Limiti articolari' },
    { k: 'limiti', scelte: [['nessuno', 'Nessun limite'], ['attivi', 'Limiti attivi (solo muscoli)'], ['passivi', 'Limiti passivi / sotto carico'], ['personalizzati', 'Personalizzati (cursori)']] },
    { k: 'adatta', scelte: [['anche', 'Caviglia al limite: le anche arretrano (talloni a terra)'], ['segnala', 'Solo segnalare (la posa del copione resta)']], se: c => c.limiti !== 'nessuno' && c.astragalo === 'inman' },
    ...LIMITI.map(l => ({ k: 'lim_' + l.k, min: 0, max: l.max, step: 1, nome: l.nome + (l.risolve ? '' : ' (solo segnalato)'), fmt: gradi, se: c => c.limiti === 'personalizzati' })),
    { sez: 'Peso e bilanciere' },
    { k: 'sesso', scelte: [['m', 'Uomo (masse di de Leva 1996)'], ['f', 'Donna (masse di de Leva 1996)']] },
    { k: 'pesoKg', min: 40, max: 160, step: 1, nome: 'Peso corporeo', fmt: v => v.toFixed(0) + ' kg' },
    { k: 'bilanciere', scelte: [['nessuno', 'Senza bilanciere'], ['front', 'Front squat (sui deltoidi anteriori)'], ['high', 'High bar (trapezio, sotto C7)'], ['low', 'Low bar (sotto la spina della scapola)']] },
    { k: 'caricoKg', min: 15, max: 400, step: 2.5, nome: 'Carico totale (bilanciere compreso)', fmt: v => v.toFixed(1).replace('.0', '') + ' kg', se: c => c.bilanciere !== 'nessuno' },
    { k: 'presa', min: 0, max: 900, step: 10, nome: 'Larghezza presa (centro mani; 0 = tipica dello stile)', fmt: v => v > 0 ? v.toFixed(0) + ' mm' : 'tipica', se: c => c.bilanciere !== 'nessuno' },
    { sez: 'Equilibrio sul piede' },
    { k: 'equilibrio', scelte: [['libero', 'Libero: il baricentro va dove lo porta il copione'], ['vincolato', 'Vincolato: il peso resta su un punto del piede']] },
    { k: 'puntoPiede', min: 0, max: 100, step: 1, nome: 'Punto del piede (% dal tallone alla punta)', fmt: v => v.toFixed(0) + '%', se: c => c.equilibrio === 'vincolato' },
    { k: 'wBacino', min: 0, max: 100, step: 5, nome: 'Compenso: bacino avanti / indietro', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { k: 'wTronco', min: 0, max: 100, step: 5, nome: 'Compenso: inclinazione del tronco', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { k: 'wCaviglia', min: 0, max: 100, step: 5, nome: 'Compenso: ginocchia avanti (caviglia)', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { k: 'wBraccia', min: 0, max: 100, step: 5, nome: 'Compenso: braccia (senza bilanciere)', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { sez: 'Bacino e colonna lombare' },
    { k: 'retro', min: 0, max: 30, step: 1, nome: 'Retroversione massima del bacino', fmt: gradi },
    { k: 'retroInizio', min: 60, max: 140, step: 1, nome: 'Inizia a (flessione tronco–coscia)', fmt: gradi, se: c => c.retro > 0 },
    { k: 'retroPiena', min: 80, max: 160, step: 1, nome: 'Piena a', fmt: gradi, se: c => c.retro > 0 },
  ];
  let scheda = 'A';
  function disegnaRegole() {
    document.querySelectorAll('#schede button').forEach(b => b.classList.toggle('on', b.dataset.k === scheda));
    const c = cfg[scheda];
    document.querySelectorAll('#preset button').forEach(b => b.classList.toggle('on', b.dataset.p === c.preset));
    const el = document.getElementById('regole'); el.innerHTML = '';
    for (const r of REGOLE) {
      if (r.sez) { const d = document.createElement('div'); d.className = 'sez'; d.textContent = r.sez; el.appendChild(d); continue; }
      if (r.se && !r.se(c)) continue;
      if (r.scelte) {
        const d = document.createElement('div'); d.className = 'scelte';
        for (const [v, t] of r.scelte) {
          const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', c[r.k] === v);
          b.onclick = () => { c[r.k] = v; c.preset = null; disegnaRegole(); rifai(); };
          d.appendChild(b);
        }
        el.appendChild(d); continue;
      }
      const d = document.createElement('div'); d.className = 'cursore';
      d.innerHTML = `<label>${r.nome}<b>${r.fmt(c[r.k])}</b></label><input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${c[r.k]}">`;
      const inp = d.querySelector('input');
      inp.oninput = () => { c[r.k] = parseFloat(inp.value); c.preset = null; d.querySelector('b').textContent = r.fmt(c[r.k]);
        document.querySelectorAll('#preset button').forEach(b => b.classList.remove('on')); rifai(); };
      el.appendChild(d);
    }
    etichette();
  }
  for (const k of ['A', 'B']) {
    const b = document.createElement('button'); b.dataset.k = k; b.textContent = 'Modello ' + k;
    b.onclick = () => { scheda = k; disegnaRegole(); }; document.getElementById('schede').appendChild(b);
  }
  for (const n of Object.keys(PRESET)) {
    const b = document.createElement('button'); b.dataset.p = n; b.textContent = n;
    b.onclick = () => { Object.assign(cfg[scheda], PRESET[n], { preset: n }); disegnaRegole(); rifai(); };
    document.getElementById('preset').appendChild(b);
  }
  { const b = document.createElement('button'); b.textContent = 'Copia nell\'altro';
    b.onclick = () => { const o = scheda === 'A' ? 'B' : 'A'; Object.assign(cfg[o], cfg[scheda]); rifai(); etichette(); };
    document.getElementById('preset').appendChild(b); }
  function rifai() { if (pCorr) posaTutto(pCorr); }

  // ----- confronto -----
  const MODI = { 'A': 'Solo A', 'fantasma': 'A + B fantasma', 'affiancati': 'Affiancati', 'B': 'Solo B' };
  let modo = 'fantasma', vistaCorr = 'Lato dx';
  function scegliModo(m) {
    modo = m; materialeB(m === 'fantasma');
    document.querySelectorAll('#modi button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    etichette(); adatta(); if (camera.position.lengthSq() > 0) vista(vistaCorr); rifai();
  }
  for (const [m, t] of Object.entries(MODI)) {
    const b = document.createElement('button'); b.dataset.m = m; b.textContent = t; b.onclick = () => scegliModo(m);
    document.getElementById('modi').appendChild(b);
  }
  const nomeCfg = k => cfg[k].preset || 'personalizzato';
  function etichette() {
    const e = document.getElementById('etichette');
    const A = `<span class="A">A · ${nomeCfg('A')}</span>`, B = `<span class="B">B · ${nomeCfg('B')}</span>`;
    document.getElementById('divisore').style.display = modo === 'affiancati' ? 'block' : 'none';
    e.innerHTML = modo === 'affiancati' ? `<div>${A}</div><div>${B}</div>`
      : modo === 'fantasma' ? `<div>${A} &nbsp; ${B.replace('</span>', ' (trasparente)</span>')}</div>`
      : `<div>${modo === 'A' ? A : B}</div>`;
  }

  function aggiornaMisure() {
    const a = IST.A.misure, b = IST.B.misure, conB = modo !== 'A';
    const r = (v, u = '°') => (v === undefined ? '–' : v.toFixed(0) + u);
    const riga = (nome, f, u) => `<tr><td>${nome}</td><td class="A">${r(f(a), u)}</td><td class="B">${conB ? r(f(b), u) : ''}</td></tr>`;
    document.getElementById('misure').innerHTML =
      `<tr><td></td><td class="A">A</td><td class="B">${conB ? 'B' : ''}</td></tr>` +
      riga('Caviglia (tibia dalla verticale)', m => m.dx.caviglia) +
      riga('Ginocchio (flessione)', m => m.dx.ginocchio) +
      riga('Rotazione interna tibia/femore', m => m.dx.rot_tibia) +
      riga('Varo (+) / valgo (−) femore–tibia', m => m.dx.varo) +
      riga('Spazio femore–tibia mediale / laterale', m => ({ toFixed: () => m.dx.gap_med.toFixed(1) + ' / ' + m.dx.gap_lat.toFixed(1) }), ' mm') +
      riga('Rotazione libera del ginocchio (adatta al piede)', m => m.dx.libera) +
      riga('Tendine rotuleo: allungamento richiesto', m => m.dx.tendine, ' mm') +
      riga('Ginocchio rispetto alla punta (+ fuori)', m => m.dx.ginocchio_vs_punta) +
      riga('Ginocchio oltre testa 2º metatarso', m => m.dx.ginocchio_oltre_punta, ' mm') +
      riga('Flessione tronco–coscia', m => m.dx.anca) +
      riga('Flessione femore–bacino', m => m.dx.anca_bacino) +
      riga('Retroversione bacino (= flessione lombare)', m => m.retroversione) +
      riga('Sottoastragalica (+ pronazione, − supinazione)', m => m.dx.sottoastragalica) +
      riga('Rotazione caviglia non assorbita', m => m.dx.residuo) +
      riga('Catena chiusa: dorsiflessione tibio-tarsica', m => m.dx.dorsi) +
      riga('Mesopiede: dorsiflessione', m => m.dx.meso) +
      riga('Catena chiusa: anca non raggiunta', m => m.dx.chiusura, ' mm') +
      riga('Spalla: elevazione sul tronco', m => m.dx.spalla_rel) +
      riga('Gomito: flessione', m => m.dx.gomito) +
      riga('Scapola: protrazione (+) / retrazione (−)', m => m.dx.prot) +
      riga('Mano lontana dalla sbarra', m => m.dx.presa, ' mm') +
      riga('Centro anche da terra', m => m.anche_altezza, ' mm') +
      riga('Anche arretrate per il limite di caviglia', m => m.anche_indietro, ' mm') +
      `<tr><td colspan="3" class="sez">Baricentro (corpo + bilanciere)</td></tr>` +
      riga('Sul piede: % dal tallone alla punta', m => m.bar_perc, '%') +
      riga('Carico sull’avampiede (leva tallone–teste metatarsali)', m => m.bar_avampiede, '%') +
      riga('Altezza (% della statura)', m => m.bar_altezza, '%') +
      riga('Correzione: bacino (+ avanti)', m => m.corr_bacino, ' mm') +
      riga('Correzione: tronco (+ più inclinato)', m => m.corr_tronco) +
      riga('Correzione: caviglia (+ ginocchia avanti)', m => m.corr_caviglia) +
      riga('Correzione: braccia', m => m.corr_braccia) +
      riga('Equilibrio non raggiunto', m => m.corr_errore === undefined ? undefined : Math.abs(m.corr_errore), ' mm') +
      `<tr><td colspan="3" class="sez">Limiti articolari (rosso = superato)</td></tr>` +
      LIMITI.map(l => {
        const cella = (m, k) => {
          if (k === 'B' && !conB) return `<td class="B"></td>`;
          const v = l.mis(m), lim = limite(cfg[k], l.k);
          const oltre = lim !== null && v > lim + 0.5;
          return `<td class="${k}${oltre ? ' oltre' : ''}">${v === undefined ? '–' : v.toFixed(0) + '°'}${lim !== null ? ' / ' + lim.toFixed(0) : ''}</td>`;
        };
        return `<tr><td>${l.nome}</td>${cella(a, 'A')}${cella(b, 'B')}</tr>`;
      }).join('');
    const h = (m, k) => `<div><span class="${k}">${k}</span>gin ${r(m.dx.ginocchio)} · anca ${r(m.dx.anca_bacino)} · retro ${r(m.retroversione)} · peso ${r(m.bar_perc, '%')}${avvisi(m, cfg[k]).length ? ' ⚠' : ''}</div>`;
    document.getElementById('hud').innerHTML = h(a, 'A') + (conB ? h(b, 'B') : '');
    const lista = [];
    if (modo !== 'B') lista.push(...avvisi(a, cfg.A).map(t => conB ? '<b class="A">A</b> ' + t : t));
    if (conB) lista.push(...avvisi(b, cfg.B).map(t => '<b class="B">B</b> ' + t));
    const el = document.getElementById('avvisi');
    // prima frase sempre visibile, spiegazione completa al tocco (sul telefono) o sempre (su schermo grande)
    el.innerHTML = lista.map(t => { const i = t.indexOf('. '); return i < 0 ? `<div>⚠ ${t}</div>` : `<div onclick="this.classList.toggle('aperto')">⚠ ${t.slice(0, i + 1)}<span class="dett"> ${t.slice(i + 2)}</span></div>`; }).join('');
    el.style.display = lista.length ? '' : 'none';
  }
  // messaggi che spiegano perché le impostazioni scelte non sono realizzabili dal modello (o da una persona)
  function avvisi(m, c) {
    const out = [], f0 = v => v.toFixed(0), dx = m.dx || {};
    const info = m.corr_info || {};
    if (c.equilibrio === 'vincolato') {
      if (!info.somma) out.push('Equilibrio vincolato ma tutti i compensi (bacino, tronco, caviglia, braccia) sono a 0%: il modello non ha niente da muovere per spostare il baricentro. Dai una percentuale ad almeno uno.');
      else if (m.corr_errore !== undefined && Math.abs(m.corr_errore) > 5) {
        const verso = m.corr_errore > 0 ? 'troppo avanti' : 'troppo indietro';
        out.push(`Il baricentro non arriva al ${f0(c.puntoPiede)}% del piede: resta al ${f0(m.bar_perc)}% (${verso} di ${f0(Math.abs(m.corr_errore))} mm). ` +
          (info.saturi && info.saturi.length ? `Compenso già al limite: ${info.saturi.join(', ')}. ` : `I compensi attivi (${info.attivi.join(', ')}) non bastano. `) +
          `Prova a dare più peso a un altro compenso, ad allargare i limiti articolari o a spostare il bersaglio verso ${m.corr_errore > 0 ? 'le punte' : 'il tallone'}.`);
      }
    } else if (m.bar_fuori) {
      out.push(`Baricentro fuori dalla base d'appoggio (${f0(m.bar_perc)}% del piede${m.bar_perc > 100 ? ', oltre la punta' : ', dietro il tallone'}): con questa posa e questo carico una persona cadrebbe ${m.bar_perc > 100 ? 'in avanti' : 'all\'indietro'}. Attiva "Equilibrio vincolato" o riduci il carico.`);
    }
    if (dx.chiusura > 2) out.push(`La gamba non chiude la catena: all'anca mancano ${f0(dx.chiusura)} mm. Con questi limiti (caviglia, sottoastragalica, lassità del ginocchio) il piede non può restare a terra in questa posizione. Allarga i limiti o usa "le anche arretrano".`);
    for (const l of LIMITI) {
      const v = l.mis(m), lim = limite(c, l.k);
      if (v === undefined || lim === null || v <= lim + 1) continue;
      out.push(`${l.nome} a ${f0(v)}°, oltre il limite scelto (${f0(lim)}°). ` + (l.risolve
        ? 'Il risolutore non riesce a rispettarlo con le altre regole attive (per esempio ginocchio guidato sulla punta o stance): la posa mostrata è fuori dal limite.'
        : 'Questo limite non entra nel calcolo: la posa segue il copione, ma una persona con questi limiti non ci arriverebbe. Riduci la profondità o compensa con altre articolazioni.'));
    }
    if (c.bilanciere !== 'nessuno' && dx.presa !== undefined) {
      const soglia = c.bilanciere === 'front' ? 80 : 10;      // nel front la mano resta a ~5 cm: dita rigide (limite noto)
      if (dx.presa > soglia) out.push(`Le mani non arrivano alla sbarra: mancano ${f0(dx.presa)} mm. ` + (c.bilanciere === 'front' ? 'Nel front rack serve più flessione del gomito o del polso di quella del modello (gomito 150°): stringi la presa.' : 'La presa è troppo larga per la lunghezza delle braccia: stringila.'));
      if (dx.presa < -10) out.push(`Presa troppo stretta: il gomito dovrebbe flettersi oltre 150° per portare la mano sulla sbarra (${f0(-dx.presa)} mm di troppo). Allarga la presa.`);
    }
    return out;
  }

  // ----- viste -----
  const box = new THREE.Box3(); for (const g of Object.values(IST.A.SEG)) box.expandByObject(g);
  const centro = box.getCenter(new V3()), alt = box.max.y - box.min.y;
  const VISTE = { 'Lato dx': [-1, 0.05, 0], 'Fronte': [0, 0.05, 1], '3/4 dx': [-0.75, 0.2, 0.65], 'Dietro': [0, 0.05, -1], 'Lato sx': [1, 0.05, 0] };
  function vista(nome) {
    if (modo !== 'affiancati' && camera.aspect < 1.2) {      // schermo verticale o stretto (telefono, finestra piccola): inquadra tutto il movimento
      if (camera.aspect < 0.8) vistaVideo(nome, 1.38, -0.05);     // spazio per etichette in alto e barra del tempo in basso
      else vistaVideo(nome, 1.2, -0.03);
      document.querySelectorAll('#viste button').forEach(b => b.classList.toggle('on', b.textContent === nome));
      return;
    }
    const dist = alt / 2 / Math.tan(rad(camera.fov / 2)) * (modo === 'affiancati' ? 1.6 : 1.18);
    let t = new V3(centro.x, centro.y - alt * 0.04, centro.z - 60);
    if (modo === 'affiancati') {     // inquadra la posa corrente (le braccia escono dalla sagoma in piedi)
      IST.A.scene.updateMatrixWorld(true);
      const bb = new THREE.Box3(); for (const g of Object.values(IST.A.SEG)) bb.expandByObject(g);
      t = bb.getCenter(new V3());
    }
    camera.position.copy(t).addScaledVector(new V3(...VISTE[nome]).normalize(), dist);
    controls.target.copy(t); camera.lookAt(t); controls.update(); vistaCorr = nome;
    document.querySelectorAll('#viste button').forEach(b => b.classList.toggle('on', b.textContent === nome));
  }
  for (const n of Object.keys(VISTE)) {
    const b = document.createElement('button'); b.textContent = n; b.onclick = () => vista(n);
    document.getElementById('viste').appendChild(b);
  }
  function vistaSu(nome, punto, raggio) {
    const t = IST.A.posti[punto].clone();
    const dist = raggio / Math.tan(rad(camera.fov / 2));
    camera.position.copy(t).addScaledVector(new V3(...VISTE[nome]).normalize(), dist);
    controls.target.copy(t); camera.lookAt(t); controls.update();
  }

  // inquadratura fissa che contiene tutto il movimento del modello A (per i video): niente tagli, nessun tremolio
  function vistaVideo(nome, margine = 1.08, giu = 0) {    // giu: lascia spazio in basso (barra del tempo)
    const d = new V3(...VISTE[nome]).normalize(), r = new V3().crossVectors(UP, d).normalize(), u = new V3().crossVectors(d, r);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], fine = chiavi[chiavi.length - 1].t, tPrima = tCorr, giaInPlay = play;
    play = false;
    for (let i = 0; i <= 40; i++) {
      vaiA(fine * i / 40); IST.A.scene.updateMatrixWorld(true);
      for (const g of Object.values(IST.A.SEG)) g.traverse(m => {
        if (!m.isMesh || !m.visible) return;
        const pos = m.geometry.attributes.position, v = new V3();
        for (let k = 0; k < pos.count; k += 7) {
          v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
          const q = [v.dot(r), v.dot(u), v.dot(d)];
          for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], q[j]); hi[j] = Math.max(hi[j], q[j]); }
        }
      });
    }
    vaiA(tPrima); play = giaInPlay;
    const c = [0, 1, 2].map(j => (lo[j] + hi[j]) / 2); c[1] -= giu * (hi[1] - lo[1]);
    const t = new V3().addScaledVector(r, c[0]).addScaledVector(u, c[1]).addScaledVector(d, c[2]);
    const tg = Math.tan(rad(camera.fov / 2));
    const dist = Math.max((hi[1] - lo[1]) / 2 / tg, (hi[0] - lo[0]) / 2 / (tg * camera.aspect)) * margine + (hi[2] - lo[2]) / 2;
    camera.position.copy(t).addScaledVector(d, dist); controls.target.copy(t); camera.lookAt(t); controls.update(); vistaCorr = nome;
  }

  // ----- tempo e disegno -----
  let play = true, t0 = performance.now(), tCorr = 0;
  const scrub = document.getElementById('scrub'), elT = document.getElementById('t'), bPlay = document.getElementById('play');
  function inPlay(v) { play = v; bPlay.textContent = v ? 'Pausa' : 'Play'; if (v) t0 = performance.now() - tCorr * 1000; }
  bPlay.onclick = () => inPlay(!play);
  function vaiA(t) { tCorr = t; scrub.value = t; elT.textContent = t.toFixed(2) + ' s'; const p = aTempo(t); scriviCursori(p); posaTutto(p); }
  function vistaDiNuovo() { vista(vistaCorr); }
  scrub.oninput = () => { inPlay(false); vaiA(parseFloat(scrub.value)); };
  let W = 1, Hh = 1;
  function adatta() {
    W = stage.clientWidth; Hh = stage.clientHeight;
    renderer.setSize(W, Hh, false);
    camera.aspect = (modo === 'affiancati' ? W / 2 : W) / Hh; camera.updateProjectionMatrix();
  }
  addEventListener('resize', () => { adatta(); if (camera.position.lengthSq() > 0) vista(vistaCorr); });
  function luci() {
    for (const k of ['A', 'B']) {
      const l = IST[k].luce;
      l.position.copy(camera.localToWorld(new V3(400, 600, 300)));
      l.target.position.copy(controls.target);
    }
  }
  function disegna() {
    luci();
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, Hh); renderer.clear();
    if (modo === 'affiancati') {
      renderer.setScissorTest(true);
      for (const [k, x] of [['A', 0], ['B', W / 2]]) {
        renderer.setViewport(x, 0, W / 2, Hh); renderer.setScissor(x, 0, W / 2, Hh);
        renderer.render(IST[k].scene, camera);
      }
      renderer.setScissorTest(false);
    } else if (modo === 'B') {
      renderer.render(IST.B.scene, camera);
    } else {
      renderer.render(IST.A.scene, camera);
      if (modo === 'fantasma') renderer.render(IST.B.scene, camera);
    }
  }
  disegnaRegole(); scegliModo('fantasma'); adatta(); vista('Lato dx'); vaiA(0);
  (function ciclo() {
    if (play) { const dur = chiavi[chiavi.length - 1].t; vaiA(((performance.now() - t0) / 1000) % dur); }
    controls.update(); disegna(); requestAnimationFrame(ciclo);
  })();

  document.getElementById('note').innerHTML = `
    <b>Da dove vengono le regole.</b> Ginocchio: asse di flessione = asse geometrico dei condili posteriori (centri delle sfere adattate, raggi ~18 mm). Varo-valgo “libero”: il ginocchio si inclina sul piano frontale finché compartimento mediale e laterale sono entrambi a 5 mm. Rotula: tendine = lunghezza della rotula (Insall-Salvati 1,0; il dataset ha 0,56). La rotula scorre anche di lato: a ogni angolo si sposta lungo l'asse dei condili fin dove scende più a fondo nella troclea / gola intercondilica (entra tra 0 e 30°; risultato: ~8 mm in dentro in flessione profonda). Tabelle di contatto calcolate sulle mesh (spazio femore–tibia 5 mm, rotula–femore 5 mm, tendine rotuleo a lunghezza costante) per ogni combinazione di rollback e rotazione, qui interpolate. Rotazione “100%”: circa 20° di rotazione interna della tibia a 120° con perno sul piatto mediale (Johal 2005, J Biomech 38:269); comprende lo screw-home nei primi 20° (stima: circa 10°). Rollback 100%: 12 mm medi a 120° più 9 mm fino a 150°. Rotula: 70% della flessione del ginocchio, scorre solo nel piano sagittale: se una combinazione di rollback e rotazione allontana troppo la tuberosità tibiale, la riga “Tendine rotuleo: allungamento richiesto” lo segnala (sopra 2 mm la combinazione non è compatibile con un tendine inestensibile).<br><br>
    Caviglia: tibio-tarsica a cerniera sull'asse dei malleoli (Sheehan 2010), 2,3 mm per la cartilagine. Sottoastragalica “Inman”: 1 grado di libertà, asse inclinato ~42° e deviato ~23° in dentro (valori medi, in vivo molto variabili); la parte di rotazione tibia–piede che l'asse non riesce a spiegare entro il range della sottoastragalica (supinazione/pronazione massime regolabili, valori indicativi) la prende il ginocchio come rotazione assiale libera (entro il limite scelto: a ginocchio flesso la rotazione passiva è di decine di gradi); quello che resta è mostrato come “non assorbita”. <b>Catena chiusa:</b> con la sottoastragalica di Inman la gamba si risolve come catena chiusa piede → sottoastragalica → tibio-tarsica → tibia (vincolata al mortaio) → ginocchio (tabelle + lassità assiale) → femore → anca: incognite dorsiflessione, sottoastragalica, flessione e lassità, condizione “testa del femore nel centro dell'anca”. Con “ginocchio guidato sulla punta” si cerca anche la direzione voluta del ginocchio, ma in fondo allo squat la tibia è quasi parallela all'asse della sottoastragalica, che allora la fa solo ruotare su se stessa: la direzione del ginocchio la decide l'asse dei malleoli (con queste ossa 6–10° dentro la linea del 2º dito). Si dà la precedenza all'anca centrata.<br><br>
    Bacino: la retroversione ruota il bacino attorno all'asse delle anche e si scarica in parti uguali sui 6 livelli lombari (T12–S1); il torace mantiene l'inclinazione comandata. Valori di letteratura scarsi (compenso che inizia intorno a 110° di flessione d'anca: PMC10987311): da tarare.<br><br>
    <b>Limiti articolari</b> (attivo / passivo, gradi; dove non c'è fonte il valore è a memoria e va verificato): dorsiflessione tibio-tarsica 20 / 38: attiva a catena aperta ~20° (a memoria); passiva = blocco osseo calcolato dalle mesh: cartilagine di 1,1 mm sull'astragalo e 1,16 mm sulla tibia (Millington 2007, cadavere, PubMed 16949841), quindi 2,3 mm sulla cupola e nessuna sul collo dell'astragalo, che non è articolare; il bordo anteriore della tibia tocca il collo a ~33° nelle mesh; il limite è messo a 38°, media della letteratura per la sola tibio-tarsica (91,8% di 39–45°), accettando ~4 mm di compenetrazione in fondo. In letteratura il weight-bearing lunge dà 39–45° di inclinazione tibiale (PubMed 28108266, Bennell 1998), di cui il 91,8% alla tibio-tarsica (Ward 2019, JOSPT, PubMed 31337266): il blocco a 30° di queste mesh è quindi più basso del reale, probabilmente per la cerniera rigida. Mesopiede 2 / 4: il retropiede (calcagno + astragalo) ruota sull'appoggio del tallone, l'arco si abbassa; contribuisce l'8,2% del totale (Ward 2019), cioè ~9% della tibio-tarsica; in cammino talonavicolare ~7–8° e calcaneocuboidea ~2–8° sagittali (Lundgren 2008; revisione J Foot Ankle Res 2009); i limiti 2 / 4 sono stime. Cartilagine/spazi: ginocchio 5 mm (spazio radiografico in carico 4,8–5,7 mm, PMC2542509; MRI: femore 2,34 mm + tibia ~1,6 mm), anca 3,8 mm medi tra testa e acetabolo nelle mesh (letteratura 1,3–3,0 + 0,8–2,3 mm), femoro-rotulea 5 mm (dati scarsi: troclea 3,6–4,4 mm in giovani). sottoastragalica: arco totale eversione–inversione 37,3±5,9° sotto carico (Beimers 2008, TC) e 31,5±9,1° (TC in carico, Sci Rep 2020); la ripartizione supinazione 20–25 / pronazione 8–12 è a memoria; rotazione assiale passiva del ginocchio a 90°: 4,0±2,0° con 2,5 Nm (PLoS One 2016, PMC4965218), 17,5–20° con 4 Nm (studio robotico): uso 15° come passivo, 0 come attivo; flessione del ginocchio: attiva 137,7° M / 141,9° F a 20–44 anni (Soucie 2011, CDC), passiva ~152–156° in accosciata e inginocchiamento, con contatto coscia–polpaccio da ~130° (PubMed 17512647); anca (passivi, supino, AAOS riportati in Sports Health, PMC8167346): flessione 128,4±6,7°, abduzione 33,0±4,8°, rotazione interna 42,1±9,6°, esterna 43,9±8,4°; Soucie 2011: flessione 130,4° M / 133,8° F; i valori attivi dell'anca sono a memoria; colonna lombare: per livello mediana 6,6° (studio radiologico, 602 pazienti, PMC8009657) → ~40° su 6 livelli; 55° passivo a memoria. I limiti di caviglia, sottoastragalica e lassità del ginocchio entrano nel calcolo; gli altri sono solo segnalati (la posa li prende dal copione). Abduzione e rotazione dell'anca: angoli di Euler del femore nel bacino rispetto alla stazione eretta del dataset (con la stance larga partono già diversi da zero).<br><br>
    <b>Baricentro</b>: masse e posizione del baricentro di ogni segmento da de Leva 1996 (J Biomech 29:1223, tabelle uomo/donna, file BMClab/BMC), tronco diviso in tre parti (C7–xifoide, xifoide–ombelico, ombelico–centro anche), testa vertice–C7. L'ombelico non è sullo scheletro: stimato all'altezza del disco L3-L4, 20 mm davanti alla linea xifoide–sinfisi. In piedi il baricentro risulta al 55% della statura (uomo) e 55% (donna). Il campione di de Leva/Zatsiorsky sono giovani studenti di educazione fisica, non powerlifter. Squat lento: il punto di pressione sul piede coincide con la proiezione del baricentro (equilibrio statico); l'inerzia non è considerata. Carico sull'avampiede: leva semplice tra tallone e teste metatarsali (stima). <b>Bilanciere</b>: high bar sul trapezio subito sotto C7 (centro della sbarra 20 mm sotto e 35 mm dietro l'apice della spinosa), low bar sotto la spina della scapola sul deltoide posteriore (45 mm sotto il punto più posteriore della spina, 30 mm dietro; ~5 cm più in basso dell'high bar), front sui deltoidi anteriori (10 mm sopra la clavicola, 35 mm davanti): i repere sono quelli descritti in letteratura (Glassbrook 2017, JSCR; Medicina 2026), le distanze sono stime. Le braccia seguono il copione e restano tese: non impugnano il bilanciere (nel back squat spostano il baricentro di ~1 cm in avanti). <b>Equilibrio vincolato</b>: la correzione per portare il baricentro sul punto scelto si divide tra bacino, tronco, caviglia e braccia nelle proporzioni scelte; un compenso bloccato da un limite (es. caviglia a fine corsa) cede la sua quota agli altri.<br><br>
    Limiti: le mesh non hanno cartilagini né menischi (spazi lasciati vuoti); spalla con ritmo scapolo-omerale fisso.<br><br>
    BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.<br>Laboratorio squat v0 di Lorenzo Di Maio (@dmax23), codice MIT: github.com/dmax23-it/laboratorio-squat. Se lo usi per video o reel, citami: mi fa piacere.`;

  window.squat = {
    centro: D.centro, R0, cfg, PRESET, chiavi: () => chiavi, vista, vistaSu, vistaVideo, vaiA, inPlay,
    modo: scegliModo, preset: (k, n) => { Object.assign(cfg[k], PRESET[n], { preset: n }); disegnaRegole(); rifai(); },
    imposta: (k, o) => { Object.assign(cfg[k], o, { preset: null }); disegnaRegole(); rifai(); },
    get misure() { return IST.A.misure; }, misureB: () => IST.B.misure,
    segmenti: () => Object.fromEntries(Object.entries(IST.A.SEG).map(([k, g]) => [k, g.children.map(m => m.userData.f)])),
    matrici: (k = 'A') => Object.fromEntries(Object.entries(IST[k].SEG).map(([n, g]) => [n, g.matrix.elements.slice()])),
  };
})();
