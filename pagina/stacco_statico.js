// Laboratorio squat e stacco: due modelli (A e B) dello stesso scheletro con regole articolari diverse.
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
  // misure del bilanciere e dei dischi (IPF Technical Rulebook 2026, 2.3 e 2.4)
  const BIL = { totale: 2200, interno: 1315, manicotto: 50, tacche: 810, larghezzaTacca: 5, massa: 25, collare: { diam: 90, sp: 60 } };   // collare: misure stimate
  // dischi (IPF 2.3: Ø ≤ 45 cm; ≥ 20 kg spessi ≤ 6 cm, ≤ 15 kg ≤ 3 cm; colori: 25 rosso, 20 blu, 15 giallo, 10 kg e meno liberi).
  // 25/20/15 a diametro pieno; spessori dei dischi Eleiko IPF (27/20/19/19 mm); 10 kg Ø 325, 5 kg Ø 228, 2,5 kg Ø 190 (XMARK),
  // 1,25 kg Ø 160 e spessori 21/16/12 mm (Strength Shop); colori dei dischi piccoli come Eleiko (10 verde, 5 bianco, 2,5 nero, 1,25 cromo)
  const DISCHI = [{ kg: 25, diam: 450, sp: 27, col: 0xd22b2b }, { kg: 20, diam: 450, sp: 20, col: 0x1f5fd1 }, { kg: 15, diam: 450, sp: 19, col: 0xf2c814 },
    { kg: 10, diam: 325, sp: 19, col: 0x2e9e4f }, { kg: 5, diam: 228, sp: 21, col: 0xf2f2f2 }, { kg: 2.5, diam: 190, sp: 16, col: 0x3c3c3c },
    { kg: 1.25, diam: 160, sp: 12, col: 0xc0c4ca }];
  const media = P => P.reduce((t, p) => t.add(p), new V3()).multiplyScalar(1 / P.length);
  function risolvi(A, b) {      // eliminazione di Gauss con pivot parziale
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let t = M[r][n]; for (let k = r + 1; k < n; k++) t -= M[r][k] * x[k]; x[r] = t / M[r][r]; }
    return x;
  }
  function sferaFit(P) {        // sfera ai minimi quadrati (forma algebrica |p|² = 2p·c + k)
    const o = media(P), A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], b = [0, 0, 0, 0];
    for (const q of P) { const p = q.clone().sub(o), r = [2 * p.x, 2 * p.y, 2 * p.z, 1], y = p.lengthSq();
      for (let i = 0; i < 4; i++) { b[i] += r[i] * y; for (let j = 0; j < 4; j++) A[i][j] += r[i] * r[j]; } }
    const x = risolvi(A, b), c = new V3(x[0], x[1], x[2]);
    return { c: c.clone().add(o), r: Math.sqrt(Math.max(0, x[3] + c.lengthSq())) };
  }
  function assePCA(P) {         // asse principale di una nuvola di punti (iterazione di potenza)
    const o = media(P), C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const q of P) { const p = [q.x - o.x, q.y - o.y, q.z - o.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += p[i] * p[j]; }
    let v = [1, 0.7, 0.3];
    for (let it = 0; it < 40; it++) { const w = [0, 1, 2].map(i => C[i][0] * v[0] + C[i][1] * v[1] + C[i][2] * v[2]); const l = Math.hypot(...w); v = w.map(x => x / l); }
    return new V3(...v);
  }

  // ----- render -----
  const stage = document.getElementById('stage');
  // Non usiamo il buffer conservato per esportare immagini: mantenerlo forza
  // sincronizzazioni ReadPixels e può bloccare la GPU durante il playback.
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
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
  const DORS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
  const CERVN = ['Atlas', 'Axis', 'Third cervical vertebra', 'Fourth cervical vertebra', 'Fifth cervical vertebra', 'Sixth cervical vertebra', 'Seventh cervical vertebra'];
  const DITA = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'], ORDN = ['first', 'second', 'third', 'fourth', 'fifth'];
  // segmenti delle dita: dito<i><j>_ con i = 0 pollice … 4 mignolo, j = 0, 1, 2 dal più prossimale (pollice: 1º metacarpo, falange prossimale, distale)
  const DSEG = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) DSEG.push(`dito${i}${j}_`);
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
    if (n.includes('radius')) return 'radio_' + s;
    if (n.includes('ulna')) return 'ulna_' + s;
    const fal = n.match(/(proximal|middle|distal) phalanx of (?:right|left) (thumb|index finger|middle finger|ring finger|little finger)/);
    if (fal) { const i = DITA.indexOf(fal[2]); return `dito${i}${i === 0 ? (fal[1] === 'proximal' ? 1 : 2) : ['proximal', 'middle', 'distal'].indexOf(fal[1])}_` + s; }
    if (n.includes('first metacarpal')) return 'dito00_' + s;
    if (o.r === 'arto superiore') return 'mano_' + s;      // carpo, metacarpi, falangi: ruotano sul polso
    if (n.includes('clavicle')) return 'clavicola_' + s;
    if (n.includes('scapula')) return 'scapola_' + s;
    if (n.includes('hip bone') || n === 'sacrum' || n.includes('coccy')) return 'bacino';
    const l = LOMB.findIndex(w => o.en === w + ' lumbar vertebra');
    if (l >= 0) return 'L' + (l + 1);
    const d = DORS.findIndex(w => o.en === w + ' thoracic vertebra'); if (d >= 0) return 'T' + (d + 1);
    if (/ rib$/.test(n)) return 'costole';                 // si deformano tra la loro vertebra e lo sterno
    const k = CERVN.indexOf(o.en); if (k >= 0) return 'C' + (k + 1);
    if (/sternum|manubrium|xiphoid|costal cartilage/.test(n)) return 'tronco';      // "tronco" = sterno e cartilagini (porta clavicole e braccia)
    return 'testa';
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
    const sn = segmento(o);
    if (sn === 'costole') {      // pesi: dietro segue la vertebra (ossa 0-11 = T1-T12), davanti lo sterno (12); 11ª e 12ª sono libere
      const r = DORS.findIndex(w => o.en.toLowerCase().includes(' ' + w.toLowerCase() + ' rib')), bb = g.boundingBox, ix = new Uint16Array(n * 4), we = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { let u = r >= 10 ? 0 : (pos[i * 3 + 2] - bb.min.z) / (bb.max.z - bb.min.z); u = u * u * (3 - 2 * u); ix[i * 4] = r; ix[i * 4 + 1] = 12; we[i * 4] = 1 - u; we[i * 4 + 1] = u; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(ix, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(we, 4));
    }
    geo.push({ g, o, sn });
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
      coste: new THREE.MeshStandardMaterial({ color: colOsso, roughness: 0.62, skinning: true }),
    };
    const ossaCoste = Array.from({ length: 13 }, () => new THREE.Bone()), schel = new THREE.Skeleton(ossaCoste, ossaCoste.map(() => new M4()));
    const SEG = {};
    for (const { g, o, sn } of geo) {
      const m = sn === 'costole' ? new THREE.SkinnedMesh(g, mat.coste) : new THREE.Mesh(g, o.c === 'cartilagine' ? mat.cart : mat.osso);
      if (sn === 'costole') { m.bind(schel, new M4()); m.frustumCulled = false; }
      m.userData = o;
      if (!SEG[sn]) { SEG[sn] = new THREE.Group(); SEG[sn].matrixAutoUpdate = false; scene.add(SEG[sn]); }
      SEG[sn].add(m);
    }
    return { nome, scene, luce, mat, SEG, ossaCoste, misure: {}, posti: {} };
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
    // bilanciere IPF (Technical Rulebook 2026, 2.3): lungo al massimo 2,2 m, 1,31–1,32 m tra le facce dei collari,
    // impugnatura 28–29 mm, manicotti 50–52 mm, bilanciere + collari 25 kg, tacche a 81 cm
    const sbarra = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, BIL.interno, 24), mBar); sbarra.rotation.z = Math.PI / 2; barra.add(sbarra);
    for (const sg of [-1, 1]) {
      const lung = BIL.totale / 2 - BIL.interno / 2;
      const man = new THREE.Mesh(new THREE.CylinderGeometry(BIL.manicotto / 2, BIL.manicotto / 2, lung, 24), mBar);
      man.rotation.z = Math.PI / 2; man.position.x = sg * (BIL.interno / 2 + lung / 2); barra.add(man);
      const tacca = new THREE.Mesh(new THREE.CylinderGeometry(14.8, 14.8, BIL.larghezzaTacca, 24), new THREE.MeshStandardMaterial({ color: 0xf4f6f8, emissive: 0x666a70, metalness: 0.2, roughness: 0.3 }));   // tacche lisce a 81 cm (IPF 2.3.a.6)
      tacca.rotation.z = Math.PI / 2; tacca.position.x = sg * BIL.tacche / 2; tacca.userData.tacca = true; barra.add(tacca);
      const battuta = new THREE.Mesh(new THREE.CylinderGeometry(37, 37, 25, 24), mBar);     // collare interno del bilanciere (misure stimate)
      battuta.rotation.z = Math.PI / 2; battuta.position.x = sg * (BIL.interno / 2 - 12.5); barra.add(battuta);
    }
    const carico = new THREE.Group(); barra.add(carico);
    const matDisco = {};   // un materiale per colore, semitrasparente: i dischi non coprono le ossa
    const matBordo = {};
    const dischi = { gruppo: carico, chiave: null, bordo: col => matBordo[col] || (matBordo[col] = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, transparent: true, opacity: 0.8 })), mat: col => matDisco[col] || (matDisco[col] = new THREE.MeshStandardMaterial({ color: col, metalness: 0.25, roughness: 0.55, transparent: true, opacity: col === 0xc0c4ca ? 0.5 : 0.1, depthWrite: false, emissive: col === 0x3c3c3c ? 0x222222 : 0x000000 })) };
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
      const kr = (c.sbarraMm || 29) / 29; z.barra.children[0].scale.set(kr, 1, kr);
      for (const t of z.barra.children) if (t.userData.tacca) t.scale.set(kr, 1, kr);
      // dischi: i più pesanti dentro, poi a scalare (regola IPF), collare da 2,5 kg all'esterno
      const chiave = String(c.caricoKg);
      if (z.dischi.chiave !== chiave) {
        const g = z.dischi.gruppo; while (g.children.length) { const o = g.children.pop(); o.geometry.dispose(); }
        let lato = Math.max(0, (c.caricoKg - BIL.massa) / 2);
        const pila = []; for (const d of DISCHI) while (lato >= d.kg - 1e-6) { pila.push(d); lato -= d.kg; }
        for (const sg of [-1, 1]) {
          let x = BIL.interno / 2;
          for (const d of pila) {
            const m = new THREE.Mesh(new THREE.CylinderGeometry(d.diam / 2, d.diam / 2, d.sp, 48), z.dischi.mat(d.col));
            m.rotation.z = Math.PI / 2; m.position.x = sg * (x + d.sp / 2); g.add(m);
            const bordo = new THREE.Mesh(new THREE.TorusGeometry(d.diam / 2 - 3, 3, 8, 72), z.dischi.bordo(d.col)); bordo.rotation.y = Math.PI / 2; bordo.position.x = m.position.x; g.add(bordo); x += d.sp;
          }
          const col = new THREE.Mesh(new THREE.CylinderGeometry(BIL.collare.diam / 2, BIL.collare.diam / 2, BIL.collare.sp, 24), z.dischi.mat(0xc0c4ca));
          col.rotation.z = Math.PI / 2; col.position.x = sg * (x + BIL.collare.sp / 2); g.add(col);
        }
        z.dischi.chiave = chiave;
      }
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
    {   // gomito: asse di flessione per i centri di troclea e capitello; avambraccio: il radio ruota attorno all'asse testa del radio – testa dell'ulna (script/asse_gomito.py)
      const [m, l] = D.centri['gomito_asse_' + s].map(T), [tr, tu] = D.centri['avambraccio_asse_' + s].map(T);
      g.asseG = m.clone().sub(l).normalize(); g.E = m.clone().addScaledVector(g.asseG, g.E.clone().sub(m).dot(g.asseG));   // centro del gomito: punto dell'asse più vicino al centro degli epicondili
      g.testaR = tr; g.asseA = tu.clone().sub(tr).normalize();
    }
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
    ['T12', cv[0].clone().multiplyScalar(1.5).sub(cv[1].clone().multiplyScalar(0.5))], // T12-L1
  ];
  // dorsali e cervicali: centro del corpo vertebrale stimato dalla faccia anteriore, giunto a metà tra due corpi
  const corpo = (nome, prof) => { const P = []; for (const e of geo) if (e.o.en === nome) { const a = e.g.attributes.position; for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i) - Mr.x) < 9) P.push([a.getY(i), a.getZ(i)]); }
    const zM = Math.max(...P.map(q => q[1])), Y = P.filter(q => q[1] > zM - prof).map(q => q[0]); return new V3(Mr.x, (Math.min(...Y) + Math.max(...Y)) / 2, zM - prof / 2); };
  const cDors = DORS.map(w => corpo(w + ' thoracic vertebra', 26)), cCerv = CERVN.map(w => corpo(w, w === 'Atlas' ? 10 : 15));
  const medio = (a, b) => a.clone().add(b).multiplyScalar(0.5);
  // quota di flessione per livello: più mobili i due livelli bassi (stima: Shoji 2025 trova che col carico cede soprattutto la dorsale bassa)
  const GDORS = []; for (let i = 10; i >= 0; i--) GDORS.push(['T' + (i + 1), medio(cDors[i + 1], cDors[i]), i >= 9 ? 1.5 : 1]);
  const SDORS = GDORS.reduce((t, g) => t + g[2], 0);
  const GCERV = [['C7', medio(cDors[0], cCerv[6])]]; for (let i = 5; i >= 0; i--) GCERV.push(['C' + (i + 1), medio(cCerv[i + 1], cCerv[i])]);
  GCERV.push(['testa', cCerv[0].clone().add(new V3(0, 12, 0))]);
  const STERNO = (bbox['Manubrium'] || C.T1).clone();

  const COLLO_MAX = { m: 57, f: 64 };      // estensione attiva del collo: 57,2 ± 9,9° uomini, 63,8 ± 9,6° donne (Zárate-Tejero 2023)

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
  // gomito: direzione tipica del gomito (x verso l'esterno); presa: distanza tra gli indici sulla sbarra (mm); phi: elevazione dell'omero di partenza
  const PRON_TERRA = 60;      // stacco: pronazione (mano prona) o supinazione (mano supinata) dell'avambraccio, stima entro gli 80° di escursione
  const SCAP = {
    // stacco: braccia appese e tese, scapole portate un po' avanti dal carico (stime)
    terra: { prot: 0, elev: -3, sPalmo: 0, gancio: { mcp: 55, x: 0.66 }, polso: 0, gomito: [0.6, 0, -0.8], presa: 460, phi: 60 },
    high: { prot: -15, elev: -8, sPalmo: 8, polso: -35, gomito: [0.35, -1, -0.45], presa: 600, phi: 60 },
    low: { prot: -25, elev: -10, sPalmo: 30, polso: -35, gomito: [0.4, -0.75, -0.75], presa: 750, phi: 45 },     // polso piegato verso il dorso (indicazione di Lorenzo), sbarra nel palmo, gomiti dietro
    front: { prot: 23, elev: 0, sPalmo: -25, polso: -75, dita: [0, 1, 2, 3, 4], gomito: [0.2, 0.1, 1], presa: 580, phi: 88 },     // front rack (foto di Lorenzo): mani appena fuori dalle spalle, sbarra sulle dita, polso verso il dorso, omero quasi orizzontale
  };
  // sPalmo: dove appoggia la sbarra lungo la mano (vedi presaMano) (mm prossimali alle teste dei metacarpi; negativo = sulle dita)

  // ----- mano: polso, dita, presa sulla sbarra -----
  // Spessore palmare dei tessuti molli (pelle, grasso, tendini flessori, muscoli) misurato sulla pelle di BodyParts3D 4.0
  // (FJ2810): distanza mediana pelle–osso sul lato palmare, mano destra. [pollice: 1º metacarpo, prossimale, distale]
  const TESS = { palmo: 16.6, dita: [[12.4, 9.4, 7.7], [10.7, 7.1, 11.7], [8.8, 6.3, 9.8], [10.2, 7.6, 11.7], [8.8, 6.3, 9.0]] };
  // escursioni attive (°): polso flessione 80 / estensione 70, deviazione radiale 20 / ulnare 30, prono-supinazione 80/80;
  // dita MCP 90, PIP 105, DIP 70; pollice CMC 15, MCP 50, IP 80 (valori clinici di riferimento AAOS)
  const ROM = { polsoF: 80, polsoE: 70, polsoEP: { m: 84, f: 91 }, rad: 20, uln: 30, pron: 80, sup: 80, dita: [[15, 50, 80], [90, 105, 70], [90, 105, 70], [90, 105, 70], [90, 105, 70]] };
  const MANO = {};
  for (const s of ['dx', 'sx']) {
    const Lr = s === 'dx' ? 'right' : 'left';
    const pts = n => vertici(e => e.o.en.toLowerCase() === n);
    const W0 = RP['WJC_' + s];
    const asseOsso = P => { const ax = assePCA(P), c = media(P); if (ax.dot(c.clone().sub(W0)) < 0) ax.negate(); return ax; };
    const testa = (P, ax, lung) => {       // centro della testa articolare: sfera sui punti dell'estremità distale
      let mx = -1e9; for (const q of P) mx = Math.max(mx, q.dot(ax));
      const cap = P.filter(q => q.dot(ax) > mx - lung), f = sferaFit(cap);
      return f.r > 2 && f.r < 14 && isFinite(f.c.x) ? f : { c: media(cap).addScaledVector(ax, -lung * 0.6), r: lung * 0.7 };
    };
    const dita = [], mcp = [], palmoP = [];
    let rTesta = 0;
    for (let i = 0; i < 5; i++) {
      const nomi = i === 0 ? [`${Lr} first metacarpal bone`, `proximal phalanx of ${Lr} thumb`, `distal phalanx of ${Lr} thumb`]
        : [`proximal phalanx of ${Lr} ${DITA[i]}`, `middle phalanx of ${Lr} ${DITA[i]}`, `distal phalanx of ${Lr} ${DITA[i]}`];
      const B = nomi.map(pts), A = B.map(asseOsso);
      let C, prima;
      if (i === 0) {
        let mn = 1e9; for (const q of B[0]) mn = Math.min(mn, q.dot(A[0]));
        C = [media(B[0].filter(q => q.dot(A[0]) < mn + 4)), testa(B[0], A[0], 8).c, testa(B[1], A[1], 5).c];
        prima = null;
      } else {
        const meta = pts(`${Lr} ${ORDN[i]} metacarpal bone`), Am = asseOsso(meta), t0 = testa(meta, Am, 9);
        C = [t0.c, testa(B[0], A[0], 5).c, testa(B[1], A[1], 4).c];
        mcp[i] = t0.c; rTesta += t0.r / 4; prima = Am;
        meta.forEach((q, k) => { if (k % 2 === 0) palmoP.push(q); });
      }
      let tip = B[2][0]; for (const q of B[2]) if (q.dot(A[2]) > tip.dot(A[2])) tip = q;
      dita.push({ C, A, prima, tip, P: B.map(P => P.filter((_, k) => k % 2 === 0)), tess: TESS.dita[i] });
    }
    const Cm = media(mcp.slice(1));
    // asse della mano = 3º metacarpo; la sbarra attraversa il palmo perpendicolare a questo asse (le dita ulnari compensano flettendo di più)
    const u = mcp[2].clone().sub(W0).normalize();
    const e1 = mcp[1].clone().sub(mcp[4]); e1.addScaledVector(u, -e1.dot(u)).normalize();   // dal mignolo all'indice: verso il pollice
    const n = new V3().crossVectors(e1, u);
    // lato palmare: il pisiforme sta sul lato palmare del piramidale (non dipende da come sono orientate le mani nel dataset)
    const pis = media(pts(`${Lr} pisiform`)).sub(media(pts(`${Lr} triquetral`)));
    const pal = pis.dot(n) > 0 ? n.clone() : n.clone().negate();
    for (const i of [1, 2, 3, 4, 0]) {      // il pollice per ultimo: usa l'asse dell'indice
      const d = dita[i], ud = d.tip.clone().sub(d.C[0]).normalize();
      const a = i === 0 ? dita[1].a.clone() : new V3().crossVectors(ud, pal).normalize();
      if (d.tip.clone().applyMatrix4(rotAttorno(a, 10, d.C[0])).sub(d.tip).dot(pal) < 0) a.negate();    // + = flessione verso il palmo
      d.a = a;
      // pollice "senza presa": prima si porta parallelo all'indice nel piano del palmo (adduzione alla CMC),
      // poi si flette attorno allo stesso asse delle dita, dallo stesso lato della sbarra
      d.pre = new M4();
      if (i === 0) {
        const piano = v => v.clone().addScaledVector(pal, -v.dot(pal)).normalize();
        const ut = piano(d.tip.clone().sub(d.C[0])), ui = piano(dita[1].tip.clone().sub(dita[1].C[0]));
        d.pre = rotAttorno(pal, deg(Math.atan2(new V3().crossVectors(ut, ui).dot(pal), ut.dot(ui))), d.C[0]);
      }
      d.Cp = d.C.map(c => c.clone().applyMatrix4(d.pre)); d.Pp = d.P.map(P => P.map(q => q.clone().applyMatrix4(d.pre)));
      // flessione già presente a riposo (angolo tra gli assi delle ossa vicine) e massimo residuo
      const fless = (x, y) => { const xp = x.clone().addScaledVector(a, -x.dot(a)), yp = y.clone().addScaledVector(a, -y.dot(a)); return deg(Math.atan2(new V3().crossVectors(xp, yp).dot(a), xp.dot(yp))); };
      d.riposo = [d.prima ? fless(d.prima, d.A[0]) : 0, fless(d.A[0], d.A[1]), fless(d.A[1], d.A[2])];
      d.max = ROM.dita[i].map((r, j) => Math.max(0, r - Math.max(0, d.riposo[j])));
    }
    const w0 = L[s].w0, palAv = pal.clone().addScaledVector(w0, -pal.dot(w0)).normalize();   // lato palmare dell'avambraccio a riposo
    // angoli del polso già presenti a riposo nel dataset (si misurano le differenze da qui)
    const polso0 = deg(Math.atan2(-w0.dot(pal), w0.dot(u))), dev0 = deg(Math.asin(clamp(-w0.dot(e1), -1, 1)));
    // prono-supinazione già presente a riposo, rispetto all'asse del gomito: neutra = palmo parallelo all'asse (verso il corpo)
    const med = L[s].asseG.clone().addScaledVector(w0, -L[s].asseG.dot(w0)).normalize(), sg = s === 'dx' ? 1 : -1;
    const pron0 = -sg * deg(Math.atan2(new V3().crossVectors(med, palAv).dot(w0), med.dot(palAv)));
    MANO[s] = { W0, Cm, e1, u, n, pal, rTesta, dita, palmoP, cache: {}, palAv, polso0, dev0, pron0 };
  }
  // linea della sbarra nel sistema a riposo della mano e flessione delle dita fino al contatto (dipende solo da diametro,
  // compressione dei tessuti e punto d'appoggio: si calcola una volta e resta in memoria)
  function presaMano(s, R, comp, sp, attive = [0, 1, 2, 3, 4], ob = 0, gancio = null) {    // attive: dita che avvolgono la sbarra; ob: sbarra in diagonale nel palmo (gradi, multipli di 5)
    const h = MANO[s], key = R + '|' + comp + '|' + sp + '|' + attive.join('') + '|' + ob + '|' + (gancio ? gancio.mcp + ',' + gancio.x : '');
    if (h.cache[key]) return h.cache[key];
    // asse della sbarra nel sistema della mano: trasverso (e1) ruotato attorno alla normale del palmo di −ob
    const ax = ob ? h.e1.clone().applyAxisAngle(h.pal.clone().normalize(), -rad(ob)).normalize() : h.e1;
    const dist = (q, L) => { const v = q.clone().sub(L); return v.addScaledVector(ax, -v.dot(ax)).length(); };
    const tP = TESS.palmo * (1 - comp) + R;
    const Lp = h.Cm.clone().addScaledVector(h.pal, h.rTesta + tP).addScaledVector(h.u, -sp);   // sp > 0: prossimale alle teste dei metacarpi (nel palmo)
    if (gancio) {      // stacco: la sbarra pende dalle dita, appoggiata sulla prima falange del medio (gancio.x della lunghezza) con la MCP flessa
      const d = h.dita[2], dir = d.Cp[1].clone().sub(d.Cp[0]), len = dir.length(), rot = rotAttorno(d.a, gancio.mcp, new V3());
      const dr = dir.normalize().applyMatrix4(rot), pr = h.pal.clone().normalize().applyMatrix4(rot); pr.addScaledVector(dr, -pr.dot(dr)).normalize();
      Lp.copy(d.Cp[0]).addScaledVector(dr, gancio.x * len).addScaledVector(pr, 4.5 + d.tess[0] * (1 - comp) + R);
    }
    // il palmo (metacarpi) non deve entrare nella sbarra + tessuti
    let pen = 0; for (const q of h.palmoP) pen = Math.max(pen, tP - dist(q, Lp));
    if (pen > 0) Lp.addScaledVector(h.pal, pen);
    const ang = h.dita.map((d, i) => {
      const a = [0, 0, 0], contatto = [false, false, false];
      if (!attive.includes(i)) return { a, contatto, libero: true };
      for (let j = 0; j < 3; j++) {
        // distanza minima ossa–asse sbarra meno (raggio + tessuti) con il giunto j a phi: conta l'osso j e quelli
        // più distali (che a questo punto sono ancora dritti), ognuno con il suo spessore di tessuti
        const margine = phi => {
          const M = new M4(); for (let k = 0; k <= j; k++) M.multiply(rotAttorno(d.a, k === j ? phi : a[k], d.Cp[k]));
          let m = 1e9; const v = new V3();
          for (let jj = j; jj < 3; jj++) {
            const tt = d.tess[jj] * (1 - comp) + R;
            for (const q of d.Pp[jj]) { v.copy(q).applyMatrix4(M).sub(Lp); m = Math.min(m, v.addScaledVector(ax, -v.dot(ax)).length() - tt); }
          }
          return m;
        };
        if (margine(0) <= 0) {        // già dentro la sbarra (es. pollice): si estende finché esce
          let phi = 0; while (phi > -45 && margine(phi) <= 0) phi -= 3;
          a[j] = phi; contatto[j] = true; continue;
        }
        let lo = 0, hi = null;
        for (let phi = 3; phi <= d.max[j] + 1e-6; phi += 3) { if (margine(phi) <= 0) { hi = phi; break; } lo = phi; }
        if (hi === null) { a[j] = d.max[j]; continue; }
        for (let it = 0; it < 10; it++) { const m = (lo + hi) / 2; if (margine(m) <= 0) hi = m; else lo = m; }
        a[j] = lo; contatto[j] = true;
      }
      // verifica finale: margine minimo di tutto il dito (ossa + tessuti) dalla sbarra
      let min = 1e9; const M = new M4(), v = new V3();
      for (let j = 0; j < 3; j++) {
        M.multiply(rotAttorno(d.a, a[j], d.Cp[j])); const tt = d.tess[j] * (1 - comp) + R;
        for (const q of d.Pp[j]) { v.copy(q).applyMatrix4(M).sub(Lp); min = Math.min(min, v.addScaledVector(ax, -v.dot(ax)).length() - tt); }
      }
      return { a, contatto, min };
    });
    return h.cache[key] = { Lp, ang, pen };
  }
  // braccio: cinematica inversa spalla–gomito–polso, gomito sul cerchio delle soluzioni dalla parte di "hint"
  function ik(S, W, Lu, Lw, hint, psi = 0) {    // psi: rotazione del gomito attorno all'asse spalla–polso
    const dmin = Math.sqrt(Lu * Lu + Lw * Lw - 2 * Lu * Lw * Math.cos(rad(25))), dmax = Lu + Lw - 0.5;   // gomito al massimo 155° (passivo, Cejudo 2022); oltre 150° (attivo) costa
    const v = W.clone().sub(S), d0 = v.length(), d = clamp(d0, dmin, dmax), a = v.normalize();
    const x = (Lu * Lu - Lw * Lw + d * d) / (2 * d), r = Math.sqrt(Math.max(0, Lu * Lu - x * x));
    let n = hint.clone().addScaledVector(a, -hint.dot(a)); n = n.length() > 1e-6 ? n.normalize() : new V3(0, 0, 1);
    if (psi) n.applyAxisAngle(a, psi);
    const E = S.clone().addScaledVector(a, x).addScaledVector(n, r), Wr = S.clone().addScaledVector(a, d);
    const d1 = E.clone().sub(S).normalize(), f1 = Wr.clone().sub(E).normalize();
    let w1 = f1.clone().addScaledVector(d1, -d1.dot(f1)); w1 = w1.length() > 0.05 ? w1.normalize() : n.clone().negate();
    let wfE = d1.clone().negate().addScaledVector(f1, f1.dot(d1)); wfE = wfE.length() > 0.05 ? wfE.normalize() : n.clone().negate();
    return { E, Wr, d1, f1, w1, wfE, flex: deg(d1.angleTo(f1)), manca: d0 - d };
  }
  // stacco: gomito esteso e avambraccio a pronT gradi dalla neutra. Il braccio è un corpo rigido: si allinea spalla–polso e si gira su quella linea finché il palmo è quello della mano
  function braccioTeso(s, S, W, nPal, pronT) {
    const g = L[s], h = MANO[s], a = g.asseG, ro = (s === 'dx' ? 1 : -1) * (h.pron0 - pronT), Mro = rotAttorno(g.asseA, ro, g.testaR);
    const v0 = h.W0.clone().applyMatrix4(Mro).sub(g.E).normalize(), k0 = a.dot(g.d0) * a.dot(v0);
    const fi = Math.atan2(g.d0.dot(new V3().crossVectors(a, v0)), g.d0.dot(v0) - k0);      // estensione: avambraccio il più possibile in linea con l'omero (resta il valgo fisiologico)
    const Mu0 = rotAttorno(a, deg(fi), g.E), Mr0 = Mu0.clone().multiply(Mro), c0 = h.W0.clone().applyMatrix4(Mr0).sub(g.S), portata = c0.length(); c0.divideScalar(portata);
    const u = W.clone().sub(S), dist = u.length(); u.divideScalar(dist);
    const Mo = rigido(base3(c0, h.palAv.clone().applyMatrix4(new M4().extractRotation(Mr0))), base3(u, nPal), g.S, S), Mra = Mo.clone().multiply(Mr0), E = g.E.clone().applyMatrix4(Mo);
    return { Mo, Mu: Mo.clone().multiply(Mu0), Mra, ro, pron: pronT, portata, manca: dist - portata, E, d1: E.clone().sub(S).normalize(), f1: h.W0.clone().applyMatrix4(Mra).sub(E).normalize() };
  }
  // omero, ulna e radio: l'omero ruota sul suo asse finché la cerniera del gomito porta l'avambraccio sulla mano, l'ulna segue solo
  // la flessione, il radio (con la mano) ruota attorno all'ulna di ro gradi finché il suo lato palmare è quello del palmo.
  // Ruotando, il polso si sposta attorno alla testa dell'ulna: la distanza gomito–polso cambia e il gomito si ricalcola.
  function braccioOssa(s, S, W, nPal, hint, psi) {
    const g = L[s], h = MANO[s], a = g.asseG; let ro = 0, r = null;
    for (let it = 0; it < 12; it++) {
      const Mro = rotAttorno(g.asseA, ro, g.testaR), v0 = h.W0.clone().applyMatrix4(Mro).sub(g.E), Lw = v0.length(); v0.divideScalar(Lw);
      const k = ik(S, W, g.Lu, Lw, hint, psi);
      // angolo di cerniera fi: d0 · Rot(a, fi) v0 = cos(flessione)
      const k0 = a.dot(g.d0) * a.dot(v0), A = g.d0.dot(v0) - k0, B = g.d0.dot(new V3().crossVectors(a, v0));
      const base = Math.atan2(B, A), ar = Math.acos(clamp((Math.cos(rad(k.flex)) - k0) / Math.hypot(A, B), -1, 1));
      const davanti = f => v0.clone().applyAxisAngle(a, f).z, fi = davanti(base + ar) > davanti(base - ar) ? base + ar : base - ar;    // la flessione porta l'avambraccio in avanti
      const v = v0.clone().applyAxisAngle(a, fi);
      const Mo = rigido(base3(g.d0, v), base3(k.d1, k.f1), g.E, k.E), Mu = Mo.clone().multiply(rotAttorno(a, deg(fi), g.E)), Mra = Mu.clone().multiply(Mro);
      const perp = x => x.addScaledVector(k.f1, -x.dot(k.f1)).normalize();
      const p = perp(h.palAv.clone().applyMatrix4(new M4().extractRotation(Mra))), b = perp(nPal.clone());
      const d = deg(Math.atan2(new V3().crossVectors(p, b).dot(k.f1), p.dot(b)));
      r = { k, Mo, Mu, Mra, ro, fi: deg(fi), errore: Math.abs(d) };
      if (Math.abs(d) < 0.02) break;
      ro += d;
    }
    r.pron = h.pron0 - (s === 'dx' ? 1 : -1) * r.ro;
    return r;
  }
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
        const seg = !s ? (nome === 'testa' ? 'testa' : nome === 'tronco alto' ? 'T6' : segTronco(P.y))
          : nome === 'coscia' ? 'coscia_' + s : nome === 'gamba' ? 'gamba_' + s : nome === 'piede' ? 'piede_' + s : nome === 'braccio' ? 'braccio_' + s : nome === 'mano' ? 'mano_' + s : 'ulna_' + s;
        out.push({ nome, s, m, P, seg });
      }
    }
    MASSE[sesso] = out;
  }
  // Appoggio del bilanciere sulla pelle (non sull'osso): la sbarra è un cilindro di raggio R che si posa sul profilo
  // della pelle del tronco (BodyParts3D FJ2810, script/pelle_appoggio.py), poi affonda di una parte dello spessore dei
  // tessuti sotto il punto di contatto (compressione sotto carico). L'altezza viene dai repere ossei (vedi note).
  function appoggio(yScena, R, comp, dietro) {
    const Pl = D.pelle, hb = yScena + D.centro[2];
    let best = null;
    for (let i = 0; i < Pl.post.length; i++) {
      const dh = Pl.h0 + (i + 0.5) * Pl.passo - hb;
      if (Math.abs(dh) > R) continue;
      const w = Math.sqrt(R * R - dh * dh);
      const y = dietro ? Pl.post[i] + w : Pl.ant[i] - w, t = dietro ? Pl.tpost[i] : Pl.tant[i];
      if (!best || (dietro ? y > best.y : y < best.y)) best = { y, t };
    }
    const yBP = best.y + (dietro ? -1 : 1) * comp * best.t;      // affonda nei tessuti verso il corpo
    return { z: -(yBP - D.centro[1]), t: best.t };
  }
  // posizione del bilanciere (asse della sbarra) a riposo, per lato
  // ----- tessuti molli (script/tessuti_molli.py): "tubi" di pelle per coscia, gamba e addome, scalati con ANSUR II -----
  // Ogni tubo: sezioni perpendicolari a un asse, raggio della pelle in NA direzioni. Le circonferenze seguono peso, statura
  // e percentile (regressioni log-log su ANSUR II); il contatto è la compenetrazione tra i tubi, la "compressione" è
  // la compenetrazione divisa per lo spessore dei tessuti dei due lati.
  const TM = (() => {
    const d = D.tessuti; if (!d) return null;
    const mk = (tb, sp) => {
      const mx = v => sp ? new V3(2 * Mr.x - v.x, v.y, v.z) : v, mv = v => sp ? new V3(-v.x, v.y, v.z) : v;
      const A = mx(T(tb.A)), B = mx(T(tb.B));
      const o = { A, n: B.clone().sub(A).normalize(), e1: mv(Tv(tb.e1)).normalize(), e2: mv(Tv(tb.e2)).normalize(), t: tb.sez.map(s => s.t), r: tb.sez.map(s => s.r) };
      o.t0 = o.t[0]; o.dt = o.t[1] - o.t[0]; o.L = A.distanceTo(B); return o;
    };
    const addome = mk(d.addome, false);
    // le sezioni dell'addome seguono il segmento lombare alla loro altezza
    addome.seg = addome.t.map(t => segTronco(addome.A.y + t * addome.n.y));
    addome.tratti = []; addome.seg.forEach((s, i) => { const u = addome.tratti[addome.tratti.length - 1]; if (u && u.seg === s) u.i1 = i; else addome.tratti.push({ seg: s, i0: i, i1: i }); });
    return { d, NA: d.NA, coscia: { dx: mk(d.coscia, false), sx: mk(d.coscia, true) }, gamba: { dx: mk(d.gamba, false), sx: mk(d.gamba, true) }, addome };
  })();
  const zDaPerc = p => {      // percentile → z (normale standard)
    const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
    let a = -4, b = 4; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (0.5 * (1 + erf(m / Math.SQRT2)) < p) a = m; else b = m; } return (a + b) / 2;
  };
  function scalaTessuti(c) {      // rapporto tra la circonferenza voluta e quella della pelle del dataset (≈ uomo di 80 kg)
    const R = TM.d.ansur[c.sesso], m = TM.d.modello, W = c.pesoKg, H = STATURA;
    const pred = (v, z) => Math.exp(R[v].a + R[v].b * Math.log(W) + R[v].c * Math.log(H) + z * R[v].sd);
    const zc = zDaPerc(clamp(c.percCosce ?? 50, 1, 99) / 100), za = zDaPerc(clamp(c.percAddome ?? 50, 1, 99) / 100);
    const s = { coscia: pred('thighcircumference', zc) / m.thighcircumference, gamba: pred('calfcircumference', zc) / m.calfcircumference,
      vita: pred('waistcircumference', za) / m.waistcircumference, prof: pred('waistdepth', za) / m.waistdepth };
    s.add = a => s.vita * Math.sin(a) ** 2 + s.prof * Math.cos(a) ** 2;     // e1 = avanti: la profondità conta davanti e dietro
    s.circ = { coscia: pred('thighcircumference', zc), gamba: pred('calfcircumference', zc), vita: pred('waistcircumference', za) };
    return s;
  }
  const scalaDi = (sc, a) => typeof sc === 'number' ? sc : sc(a);
  function raggioTubo(tb, fi, ang, sc) {
    const NA = TM.NA, i0 = clamp(Math.floor(fi), 0, tb.r.length - 2), w = clamp(fi - i0, 0, 1);
    const ka = ((ang / (2 * Math.PI) * NA) % NA + NA) % NA, j0 = Math.floor(ka) % NA, j1 = (j0 + 1) % NA, v = ka - Math.floor(ka);
    const R0 = tb.r[i0], R1 = tb.r[i0 + 1];
    return ((R0[j0] * (1 - v) + R0[j1] * v) * (1 - w) + (R1[j0] * (1 - v) + R1[j1] * v) * w) * scalaDi(sc, ang);
  }
  function puntiTubo(tb, sc, filtroSez, filtroAng, passo = 1) {      // punti della superficie (coordinate a riposo)
    const P = [], NA = TM.NA;
    for (let i = 0; i < tb.r.length; i += passo) {
      if (!filtroSez(tb.t[i], i)) continue;
      for (let j = 0; j < NA; j += passo) {
        const a = j * 2 * Math.PI / NA; if (filtroAng && !filtroAng(a)) continue;
        const r = tb.r[i][j] * scalaDi(sc, a);
        P.push({ p: tb.A.clone().addScaledVector(tb.n, tb.t[i]).addScaledVector(tb.e1, r * Math.cos(a)).addScaledVector(tb.e2, r * Math.sin(a)), r, i });
      }
    }
    return P;
  }
  function dentroTubo(tb, sc, q, fiMin, fiMax) {      // q a riposo nel sistema del tubo: compenetrazione (mm, > 0 dentro) e raggio
    const d = q.clone().sub(tb.A), t = d.dot(tb.n), fi = (t - tb.t0) / tb.dt;
    if (fi < fiMin || fi > fiMax) return null;
    d.addScaledVector(tb.n, -t);
    const x = d.dot(tb.e1), y = d.dot(tb.e2), R = raggioTubo(tb, fi, Math.atan2(y, x), sc);
    return { pen: R - Math.hypot(x, y), R };
  }
  const OSSO = 15;      // raggio dell'osso al centro del tubo (mm): sotto non c'è tessuto da comprimere
  const spessore = R => clamp(R - OSSO, 5, 90);
  // contatto tra una nuvola di punti (con la sua matrice) e un tubo (con la sua matrice): compenetrazione e compressione massime
  function contattoPunti(P, Mp, tb, sc, Minv, fiMin, fiMax, extra) {
    let pen = -Infinity, comp = -Infinity;
    const M = Minv.clone().multiply(Mp);
    for (const x of P) {
      const q = x.p.clone().applyMatrix4(extra ? extra : M);
      const r = dentroTubo(tb, sc, extra ? q.applyMatrix4(Minv) : q, fiMin, fiMax);
      if (!r) continue;
      if (r.pen > pen) pen = r.pen;
      const k = r.pen / (spessore(r.R) + spessore(x.r));
      if (k > comp) comp = k;
    }
    return { pen, comp };
  }
  // zone escluse vicino alle articolazioni (lì la pelle si piega con il giunto, non è contatto tra masse): mm
  const ESCL = { ginC: 100, ginG: 80, ancaC0: 160, ancaC1: 260, add0: 100 };
  const cacheTess = {};
  function preparaTessuti(c) {      // punti e scale per la configurazione (cambiano solo con peso, sesso, percentili)
    const ch = [c.sesso, c.pesoKg, c.percCosce, c.percAddome, JSON.stringify(ESCL)].join('|');
    if (cacheTess[ch]) return cacheTess[ch];
    const sc = scalaTessuti(c), out = { sc };
    for (const s of ['dx', 'sx']) {
      const tc = TM.coscia[s], tg = TM.gamba[s];
      // ginocchio: si escludono gli ultimi ESCL.ginC mm della coscia e i primi ESCL.ginG mm della gamba (lì i tessuti si piegano con l'articolazione)
      const iCmax = (tc.L - ESCL.ginC - tc.t0) / tc.dt, iGmin = (ESCL.ginG - tg.t0) / tg.dt;
      out[s] = {
        iCmax, iGmin,
        gamba: puntiTubo(tg, sc.gamba, t => t >= ESCL.ginG),
        coscia: puntiTubo(tc, sc.coscia, t => t <= tc.L - ESCL.ginC),
        // anca: metà anteriore della coscia, fino a metà femore
        cosciaAnt: puntiTubo(tc, sc.coscia, t => t >= ESCL.ancaC0 && t <= ESCL.ancaC1, a => Math.cos(a) > -0.2),
      };
    }
    out.addome = TM.addome.tratti.map(tr => ({ ...tr, P: puntiTubo(TM.addome, sc.add, (t, i) => i >= tr.i0 && i <= tr.i1 && t >= ESCL.add0, a => Math.cos(a) > -0.2) }));
    return (cacheTess[ch] = out);
  }
  // flessione aggiuntiva (gradi) → compressione: il segmento distale ruota attorno al suo asse di flessione
  function contattiTessuti(ist, c, s = 'dx', soloAnca = false) {
    const pr = preparaTessuti(c), SEG = ist.SEG, sc = pr.sc, ps = pr[s];
    const Mf = SEG['coscia_' + s].matrix, Mg = SEG['gamba_' + s].matrix, Mb = SEG.bacino.matrix;
    const tc = TM.coscia[s], tg = TM.gamba[s], ta = TM.addome;
    const iMf = Mf.clone().invert(), iMg = Mg.clone().invert();
    const iMa = {}; for (const tr of ta.tratti) iMa[tr.seg] = SEG[tr.seg].matrix.clone().invert();
    // ginocchio: asse degli epicondili, centro del ginocchio
    const ep = D.centri['epicondili_' + s].map(T);
    const Kw = L[s].K.clone().applyMatrix4(Mf), Hw = L[s].H.clone().applyMatrix4(Mf);
    let aK = ep[1].clone().sub(ep[0]).applyMatrix4(new M4().extractRotation(Mf)).normalize();
    { const Aw = L[s].A.clone().applyMatrix4(Mg), A2 = Aw.clone().applyMatrix4(rotAttorno(aK, 10, Kw)); if (A2.distanceTo(Hw) > Aw.distanceTo(Hw)) aK.negate(); }
    const ginocchio = dg => {
      const Rg = rotAttorno(aK, dg, Kw).multiply(Mg);
      const a = contattoPunti(ps.gamba, Rg, tc, sc.coscia, iMf, -0.5, ps.iCmax);
      // coscia nel tubo della gamba ruotata
      const b = contattoPunti(ps.coscia, Mf, tg, sc.gamba, Rg.clone().invert(), ps.iGmin, tg.r.length - 1);
      return { pen: Math.max(a.pen, b.pen), comp: Math.max(a.comp, b.comp) };
    };
    // anca: asse trasversale del bacino nel centro dell'anca
    let aH = XAX.clone().applyMatrix4(new M4().extractRotation(Mb)).normalize();
    { const tr = C.T1.clone().applyMatrix4(Mb).sub(Hw), K2 = Kw.clone().applyMatrix4(rotAttorno(aH, 10, Hw)); if (K2.clone().sub(Hw).angleTo(tr) > Kw.clone().sub(Hw).angleTo(tr)) aH.negate(); }
    const anca = dg => {
      const Rf = rotAttorno(aH, dg, Hw).multiply(Mf);
      let pen = -Infinity, comp = -Infinity;
      for (const tr of ta.tratti) {
        const a = contattoPunti(ps.cosciaAnt, Rf, ta, sc.add, iMa[tr.seg], Math.max(tr.i0 - 0.5, (ESCL.add0 - ta.t0) / ta.dt), tr.i1 + 0.5);
        pen = Math.max(pen, a.pen); comp = Math.max(comp, a.comp);
      }
      const iRf = Rf.clone().invert();
      for (const tr of pr.addome) {
        const b = contattoPunti(tr.P, SEG[tr.seg].matrix, tc, sc.coscia, iRf, (ESCL.ancaC0 - tc.t0) / tc.dt, (ESCL.ancaC1 - tc.t0) / tc.dt);
        pen = Math.max(pen, b.pen); comp = Math.max(comp, b.comp);
      }
      return { pen, comp };
    };
    if (soloAnca) return anca(0).comp;
    const kMax = (c.compMolli ?? 50) / 100;
    // angolo (in più rispetto ad ora) a cui inizia il contatto e a cui la compressione arriva al massimo:
    // si parte dalla posa attuale e ci si allarga a passi di 6° finché il segno cambia, poi bisezione (i valori calcolati si riusano)
    const soglie = (f, lo, hi) => {
      const memo = new Map(), F = d => { if (!memo.has(d)) memo.set(d, f(d)); return memo.get(d); };
      const radice = g => {
        let a, b;
        if (g(F(0)) >= 0) { b = 0; a = -6; while (a > lo && g(F(a)) >= 0) { b = a; a -= 6; } if (a <= lo && g(F(Math.max(a, lo))) >= 0) return lo; a = Math.max(a, lo); }
        else { a = 0; b = 6; while (b < hi && g(F(b)) < 0) { a = b; b += 6; } if (b >= hi) { b = hi; if (g(F(b)) < 0) return Infinity; } }
        for (let it = 0; it < 6; it++) { const m = (a + b) / 2; if (g(f(m)) >= 0) b = m; else a = m; }
        return (a + b) / 2;
      };
      return { ora: F(0), inizio: radice(r => r.pen), massimo: radice(r => r.comp - kMax) };
    };
    const m = ist.misure[s] || {};
    const sk = soglie(ginocchio, -Math.max(0, m.ginocchio ?? 0), 50), sa = soglie(anca, -Math.max(0, m.anca_bacino ?? 0), 50);
    return {
      ginInizio: (m.ginocchio ?? 0) + sk.inizio, ginMax: (m.ginocchio ?? 0) + sk.massimo, ginComp: Math.max(0, sk.ora.comp) * 100, ginPen: sk.ora.pen,
      ancaInizio: (m.anca_bacino ?? 0) + sa.inizio, ancaMax: (m.anca_bacino ?? 0) + sa.massimo, ancaComp: Math.max(0, sa.ora.comp) * 100, ancaPen: sa.ora.pen,
      circ: pr.sc.circ,
    };
  }
  // posa + vincolo dei tessuti: se un contatto supera la compressione massima, il ginocchio si flette meno e il tronco si raddrizza
  function posaT(q, ist, c) {
    posa(q, ist, c);
    if (!TM || c.molli !== 'si' || c.tessuti === 'ignora') { ist.misure.tess = null; return q; }
    if (!ist._rapido || !ist._limT) ist._limT = contattiTessuti(ist, c);
    let lim = ist._limT, qq = q;
    const rid = { gin: 0, tronco: 0 };
    if (c.tessuti === 'blocca') {
      // ginocchio: la flessione si ferma dove la compressione coscia–polpaccio arriva al massimo
      for (let it = 0; it < 3; it++) {
        const eK = ist.misure.dx.ginocchio - lim.ginMax;
        if (!(eK > 0.3)) break;
        qq = { ...qq, ginocchio: qq.ginocchio - eK }; rid.gin += eK; posa(qq, ist, c);
      }
      // tronco: l'addome è attaccato ai segmenti lombari, quindi il contatto dipende da tutto il tronco e non solo dall'anca:
      // si cerca (bisezione) l'inclinazione più alta con compressione addome–coscia entro il massimo
      const kMax = (c.compMolli ?? 50) / 100, comp = () => contattiTessuti(ist, c, 'dx', true);
      if (comp() > kMax) {
        const t0 = qq.tronco, prova = t => { qq = { ...qq, tronco: t }; posa(qq, ist, c); return comp() <= kMax; };
        let lo = -10, hi = t0;
        if (ist._tMax !== undefined && ist._tMax < t0) {     // parte dal limite del fotogramma (o della prova) precedente
          const a = Math.max(lo, ist._tMax - 4), b = Math.min(hi, ist._tMax + 4);
          if (prova(b)) lo = b; else { hi = b; if (prova(a)) lo = a; else hi = a; }
        }
        for (let it = 0; it < 7 && hi - lo > (ist._rapido ? 1.5 : 0.4); it++) { const m = (lo + hi) / 2; if (prova(m)) lo = m; else hi = m; }
        if (qq.tronco !== lo) prova(lo);
        ist._tMax = lo; rid.tronco = t0 - lo;
      }
    }
    if (!ist._rapido && (rid.gin || rid.tronco)) lim = ist._limT = { ...contattiTessuti(ist, c), ginMax: lim.ginMax, ancaMax: lim.ancaMax };
    ist.misure.tess = { ...lim, rid };
    if (rid.tronco > 0.3) ist.misure.tess.ancaMax = ist.misure.dx.anca_bacino;   // blocco reale trovato dalla bisezione sul tronco
    return qq;
  }
  // volumi visibili (semitrasparenti) attaccati ai segmenti
  const matVol = new THREE.MeshStandardMaterial({ color: 0xd8a48c, roughness: 0.8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  function geoTubo(tb, sc, i0, i1) {
    const NA = TM.NA, pos = [], ind = [];
    for (let i = i0; i <= i1; i++) for (let j = 0; j < NA; j++) {
      const a = j * 2 * Math.PI / NA, r = tb.r[i][j] * scalaDi(sc, a);
      const p = tb.A.clone().addScaledVector(tb.n, tb.t[i]).addScaledVector(tb.e1, r * Math.cos(a)).addScaledVector(tb.e2, r * Math.sin(a));
      pos.push(p.x, p.y, p.z);
    }
    for (let i = 0; i < i1 - i0; i++) for (let j = 0; j < NA; j++) {
      const a = i * NA + j, b = i * NA + (j + 1) % NA, c2 = a + NA, d2 = b + NA; ind.push(a, b, c2, b, d2, c2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); return g;
  }
  function aggiornaVolumi(ist, c) {
    const ch = c.molli === 'si' && c.volumi === 'si' && TM ? [c.sesso, c.pesoKg, c.percCosce, c.percAddome].join('|') : '';
    if (ist._volCh === ch) return;
    ist._volCh = ch;
    for (const g of Object.values(ist.SEG)) for (const m of [...g.children]) if (m.userData.volume) { g.remove(m); m.geometry.dispose(); }
    if (!ch) return;
    const sc = scalaTessuti(c), add = (seg, geo) => { const m = new THREE.Mesh(geo, matVol); m.userData = { volume: true }; m.renderOrder = 2; ist.SEG[seg].add(m); };
    for (const s of ['dx', 'sx']) {
      add('coscia_' + s, geoTubo(TM.coscia[s], sc.coscia, 0, TM.coscia[s].r.length - 1));
      add('gamba_' + s, geoTubo(TM.gamba[s], sc.gamba, 0, TM.gamba[s].r.length - 1));
    }
    for (const tr of TM.addome.tratti) add(tr.seg, geoTubo(TM.addome, sc.add, tr.i0, Math.min(tr.i1 + 1, TM.addome.r.length - 1)));
  }

  // ----- stacco: profilo anteriore della gamba e altezza della sbarra a terra -----
  const COMP_COSCIA = 0.2;     // la sbarra affonda nel quadricipite del 20% dello spessore (stima)
  const PELLE_ROTULA = 6;      // mm di pelle e borsa davanti alla rotula (stima)
  const cacheLinee = {};
  const rotulaP = (() => { const P = []; for (const m of IST.A.SEG.rotula_dx.children) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) P.push(new V3().fromBufferAttribute(a, i)); } return P; })();
  function lineeGamba(c) {      // generatrici anteriori dei tubi di pelle (coordinate a riposo, gamba destra: la sinistra è speculare)
    const ch = [c.sesso, c.pesoKg, c.percCosce].join('|'); if (cacheLinee[ch]) return cacheLinee[ch];
    const sc = scalaTessuti(c), out = [];
    for (const [seg, tb, k] of [['gamba_dx', TM.gamba.dx, sc.gamba], ['coscia_dx', TM.coscia.dx, sc.coscia]])
      for (let j = 0; j < TM.NA; j++) { const a = j * 2 * Math.PI / TM.NA; if (Math.cos(a) < 0) continue;
        out.push({ seg, P: tb.t.map((t, i) => { let r = tb.r[i][j] * k; if (seg === 'coscia_dx') r -= COMP_COSCIA * Math.max(0, r - OSSO); return tb.A.clone().addScaledVector(tb.n, t).addScaledVector(tb.e1, r * Math.cos(a)).addScaledVector(tb.e2, r * Math.sin(a)); }) }); }
    return (cacheLinee[ch] = out);
  }
  const PY = 4, NY = 300;      // profilo campionato ogni 4 mm da terra
  function profiloGambe(SEG, c, R) {      // y → z dell'asse della sbarra quando sfiora la gamba
    const pr = new Float64Array(NY).fill(-1e9), v = new V3(), w = new V3();
    for (const l of lineeGamba(c)) {
      const M = SEG[l.seg].matrix; v.copy(l.P[0]).applyMatrix4(M);
      for (let i = 1; i < l.P.length; i++) {
        w.copy(l.P[i]).applyMatrix4(M);
        const a = v.y < w.y ? v : w, b = v.y < w.y ? w : v, i0 = Math.max(0, Math.ceil((a.y - terra) / PY)), i1 = Math.min(NY - 1, Math.floor((b.y - terra) / PY));
        for (let k = i0; k <= i1; k++) { const u = (terra + k * PY - a.y) / Math.max(1e-6, b.y - a.y), z = a.z + (b.z - a.z) * u; if (z > pr[k]) pr[k] = z; }
        v.copy(w);
      }
    }
    const Mr2 = SEG.rotula_dx.matrix;
    for (const q of rotulaP) { v.copy(q).applyMatrix4(Mr2); const k = Math.round((v.y - terra) / PY); for (let j = -1; j <= 1; j++) if (k + j >= 0 && k + j < NY && v.z + PELLE_ROTULA > pr[k + j]) pr[k + j] = v.z + PELLE_ROTULA; }
    // i vuoti tra coscia, rotula e gamba si chiudono in linea retta
    let u = -1; for (let k = 0; k < NY; k++) if (pr[k] > -1e8) { if (u >= 0 && k - u > 1) for (let j = u + 1; j < k; j++) pr[j] = pr[u] + (pr[k] - pr[u]) * (j - u) / (k - u); u = k; }
    const ult = u; for (let k = ult + 1; k < NY; k++) pr[k] = pr[ult];
    const tocca = y => { let z = -1e9; const k0 = (y - terra) / PY, n = Math.ceil(R / PY);
      for (let k = Math.floor(k0) - n; k <= k0 + n + 1; k++) { if (k < 0 || k >= NY) continue; const d = (k - k0) * PY; if (Math.abs(d) < R) z = Math.max(z, pr[k] + Math.sqrt(R * R - d * d)); }
      return z; };
    // la sbarra non segue gli incavi e non fa spigoli: corda tesa tra i punti sporgenti entro ±10 cm, poi media pesata
    const PS = 10, NS = Math.ceil(NY * PY / PS), zt = Array.from({ length: NS }, (_, i) => tocca(terra + i * PS)), N = 10, teso = zt.slice();
    for (let i = 0; i < NS; i++) for (let a = 1; a <= N; a++) for (let b = 1; b <= N; b++) if (i - a >= 0 && i + b < NS) teso[i] = Math.max(teso[i], (zt[i - a] * b + zt[i + b] * a) / (a + b));
    profiloGambe.dbg = { zt, teso }; const lis = teso.map((_, i) => { let v = 0, w = 0; for (let k = -6; k <= 6; k++) { const q = Math.exp(-k * k / 18); v += q * teso[clamp(i + k, 0, NS - 1)]; w += q; } return Math.max(v / w, zt[i] - 3); });
    return y => { const u = clamp((y - terra) / PS, 0, NS - 1.001), i = Math.floor(u); return lis[i] + (lis[i + 1] - lis[i]) * (u - i); };
  }
  const altezzaTerra = c => {      // asse della sbarra col bilanciere a terra: raggio del disco più grande
    const lato = (c.caricoKg - BIL.massa) / 2, d = DISCHI.find(x => lato >= x.kg - 1e-6); return terra + (d ? d.diam : 2 * 37) / 2; };
  const DELT = { osso: 25, tessuti: 25 };       // mm sopra il centro della spalla con l'omero orizzontale: testa dell'omero e deltoide (misurati su osso e pelle BodyParts3D)
  const spallaFront = (s, c) => {                    // centro della spalla nel front rack (omero a 90°), sistema del tronco a riposo: stessi passaggi di cingolo()
    const g = L[s], st = SCAP.front, d = s === 'dx', el = st.elev + 0.05 * 90, prot = c.protFront ?? st.prot;
    return g.S.clone().applyMatrix4(rotAttorno(UP, d ? prot : -prot, g.SC).multiply(rotAttorno(new V3(0, 0, 1), d ? -el : el, g.SC)).multiply(rotAttorno(g.nScap, 0.4 * 60, g.AC)));
  };
  const BARRA = {
    high: (s, c) => { const y = RP.CERV.y - 20; return { P: new V3(RP['SPINA_' + s].x, y, appoggio(y, (c.sbarraMm || 29) / 2, (c.compTess ?? 20) / 100, true).z), seg: 'tronco' }; },
    low: (s, c) => { const y = RP['SPINA_' + s].y - 45; return { P: new V3(RP['SPINA_' + s].x, y, appoggio(y, (c.sbarraMm || 29) / 2, (c.compTess ?? 20) / 100, true).z), seg: 'scapola_' + s }; },
    // front rack: sopra i deltoidi anteriori (spalla già protratta ed elevata, omero circa orizzontale) e contro la base del collo
    front: (s, c) => { const R = (c.sbarraMm || 29) / 2, comp = (c.compTess ?? 20) / 100, y = spallaFront(s, c).y + DELT.osso + DELT.tessuti * (1 - comp) + R; return { P: new V3(L[s].S.x, y, appoggio(y, R, 0, false).z), seg: 'tronco' }; },      // contro il collo si appoggia senza affondare
  };
  function baricentro(ist, c) {
    const SEG = ist.SEG, M = c.pesoKg;
    let tot = new V3(), mt = 0;
    for (const q of MASSE[c.sesso]) { tot.addScaledVector(q.P.clone().applyMatrix4(SEG[q.seg].matrix), q.m * M); mt += q.m * M; }
    let barra = null;
    if (c.bilanciere !== 'nessuno') {
      const b = c.bilanciere === 'terra' ? [ist._barra, ist._barra] : ['dx', 'sx'].map(s => { const r = BARRA[c.bilanciere](s, c); return r.P.clone().applyMatrix4(SEG[r.seg].matrix); });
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
    { k: 'dorsi', nome: 'Tibio-tarsica: dorsiflessione', att: 12, pas: 38, max: 70, mis: m => m.dx.dorsi, risolve: true },
    { k: 'meso', nome: 'Mesopiede: dorsiflessione (arco che si abbassa)', att: 5, pas: 5, max: 10, mis: m => m.dx.meso, risolve: true },
    { k: 'sup', nome: 'Sottoastragalica: supinazione', att: 20, pas: 25, max: 45, mis: m => -m.dx.sottoastragalica, risolve: true },
    { k: 'pro', nome: 'Sottoastragalica: pronazione', att: 8, pas: 12, max: 30, mis: m => m.dx.sottoastragalica, risolve: true },
    { k: 'lassita', nome: 'Ginocchio: rotazione passiva oltre l’accoppiata (±)', att: 0, pas: 15, max: 30, mis: m => Math.abs(m.dx.libera), risolve: true },
    { k: 'ginFless', nome: 'Ginocchio: flessione', att: 141, pas: 155, max: 165, mis: m => m.dx.ginocchio },
    { k: 'ancaFless', nome: 'Anca: flessione (femore sul bacino)', att: 121, pas: 130, max: 150, mis: m => m.dx.anca_bacino },
    { k: 'ancaAbd', nome: 'Anca: abduzione', att: 41, pas: 41, max: 60, mis: m => m.dx.anca_abd },
    { k: 'ancaER', nome: 'Anca: rotazione esterna', att: 44, pas: 44, max: 70, mis: m => m.dx.anca_er },
    { k: 'ancaIR', nome: 'Anca: rotazione interna', att: 44, pas: 44, max: 60, mis: m => -m.dx.anca_er },
    { k: 'lombare', nome: 'Colonna lombare: flessione (T12–S1)', att: 51, pas: 51, max: 80, mis: m => m.retroversione },
  ];
  const limite = (c, k) => c.limiti === 'attivi' ? LIMITI.find(l => l.k === k).att : c.limiti === 'passivi' ? LIMITI.find(l => l.k === k).pas
    : c.limiti === 'personalizzati' ? c['lim_' + k] : null;
  const LIM0 = Object.fromEntries(LIMITI.map(l => ['lim_' + l.k, l.pas]));

  const BAR_SQ = { testa: 60, protFront: 23, molli: 'no', percCosce: 50, percAddome: 50, tessuti: 'blocca', compMolli: 50, volumi: 'no', sesso: 'm', pesoKg: 80, bilanciere: 'nessuno', caricoKg: 100, presa: 0, sbarraMm: 29, compTess: 20, equilibrio: 'libero', puntoPiede: 45, wBacino: 30, wTronco: 60, wCaviglia: 10, wBraccia: 0 };
  const BAR0 = { molli: 'no', percCosce: 50, percAddome: 50, tessuti: 'blocca', compMolli: 50, volumi: 'no', sesso: 'm', pesoKg: 80, bilanciere: 'terra', presaTipo: 'prona', caricoKg: 185, presa: 0, sbarraMm: 29, compTess: 45, equilibrio: 'vincolato', puntoPiede: 50, wBacino: 30, wTronco: 60, wCaviglia: 10, wBraccia: 0 };
  // correzioni [rotazione, inclinazione] in gradi: polinomio in scapole (p), dorsale (d) e rotazione verso l'alto (r), adattato alle distanze scapola–coste sulle mesh
  const APP = [[-0.994, 0.252, 3.934, -1.877, -1.258], [0.978, -0.694, -2.362, 0.773, 0.735]];
  function appoggioScapola(prot, tau, ruot) {
    if (!APP) return [0, 0];
    const p = prot / 10, d = tau / 10, r = ruot / 10, b = [p, d, r, p * p, p * d];
    return APP.map(k => b.reduce((t, x, i) => t + x * k[i], 0));
  }
  // distanza margine mediale–linea mediana (mm, misurata sulle mesh) ogni 5° da −20° a +25°
  const MARG = [37, 49, 60, 72, 82, 90, 97, 101, 104, 103], margineScapola = v => { const u = clamp((v + 20) / 5, 0, 8.999), i = Math.floor(u); return MARG[i] + (MARG[i + 1] - MARG[i]) * (u - i); };
  // curve in partenza: gradi rispetto alla stazione eretta (+ flessione). "leggera": ogni curva trascina l'altra di una quota
  const curve = c => { const k = c.influenza === 'leggera' ? c.trascina / 100 : 0; return { lombare: c.retro + k * c.dorso, dorsale: c.dorso + k * c.retro }; };
  const STACCO0 = { limiti: 'passivi', adatta: 'anche', ...LIM0, rollback: 0.5, rotazione: 1, astragalo: 'inman', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, liberaMax: 0, varoValgo: 'libero', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 320, extrarot: 14,
    retroInizio: 20, retroPiena: 110, influenza: 'separate', trascina: 20, testa: 60, inclBraccio: 10, regola: 'tronco', cavigliaStacco: 'copioneTronco', guidaStacco: 'automatico', motoreStacco: 'compatibilita', stileStacco: 0.5 };
  const PRESETS = {
    squat: {
      'Rigido': { ...BAR_SQ, limiti: 'nessuno', adatta: 'anche', ...LIM0, rollback: 0, rotazione: 0, astragalo: 'piede', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, retro: 0, retroInizio: 110, retroPiena: 130, liberaMax: 0, varoValgo: 'bloccato', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 380, extrarot: 25 },
      'Versione 4': { ...BAR_SQ, limiti: 'nessuno', adatta: 'anche', ...LIM0, rollback: 1, rotazione: 0, astragalo: 'cupola', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, retro: 0, retroInizio: 110, retroPiena: 130, liberaMax: 0, varoValgo: 'bloccato', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 380, extrarot: 25 },
      'Realistico': { ...BAR_SQ, limiti: 'passivi', adatta: 'anche', ...LIM0, rollback: 0.5, rotazione: 1, astragalo: 'inman', stIncl: 42, stDev: 23, stSup: 25, stPro: 10, retro: 15, retroInizio: 110, retroPiena: 130, liberaMax: 0, varoValgo: 'libero', guida: 'punta', ginPunta: 0, tallone: 0, larghezza: 380, extrarot: 25 },
    },
    stacco: {
      'Curve come in piedi': { ...BAR0, ...STACCO0, retro: 0, dorso: 0, scapole: 0 },
      'Agonisti (70%)': { ...BAR0, ...STACCO0, retro: 33, dorso: 0, scapole: 0 },
      'Dorso arrotondato': { ...BAR0, ...STACCO0, retro: 33, dorso: 25, scapole: 20 },
    },
  };
  let PRESET = PRESETS.squat;
  const daPreset = (e, n) => ({ ...PRESETS[e][n], preset: n });
  const cfg = { A: daPreset('squat', 'Realistico'), B: daPreset('squat', 'Rigido') };      // regole dei due modelli, dell'esercizio attivo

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
  const K_MESO = 0.082 / 0.918;    // quota del mesopiede rispetto alla tibio-tarsica nel lunge in carico (Smith et al. 2019, JOSPT)
  const retropiede = (g, Pf, de) => Pf.clone().multiply(rotAttorno(g.trasv, de, g.calcBasso));
  const mesopiede = (g, Pf, de) => Pf.clone().multiply(rotAttorno(g.trasv, de / 2, g.calcBasso));
  function catenaChiusa(g, s, c, tbs, H, Pf, u, x0, meta, senzaDorsi, flVoluta = null) {   // meta: direzione voluta del ginocchio (null = passivo)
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
    // Nel copione il ginocchio è un ingresso del modello: questo peso è solo numerico
    // e serve a scegliere la posa coerente quando la chiusura ha più soluzioni vicine.
    const pesoGinCopione = Number.isFinite(flVoluta) ? 20 : 0;
    const res = x => {
      const k = catena(x), h = g.H.clone().applyMatrix4(k.Mf).sub(H);
      let rk = 0;
      if (meta) {        // ginocchio guidato: lo scostamento dalla linea anca-caviglia punta dove vuole il soggetto
        const At = g.A.clone().applyMatrix4(k.Mg), oh = scostamento(g.K.clone().applyMatrix4(k.Mf), At, H);
        const peso = clamp((k.fl - 30) / 30, 0, 1);     // la direzione del ginocchio conta solo a ginocchio flesso
        if (peso > 0 && oh.length() > 1e-6) rk = 2 * peso * deg(Math.atan2(new V3().crossVectors(meta, oh).y, meta.dot(oh)));
      }
      // equazioni (anca raggiunta, direzione del ginocchio) quasi rigide; la lassità costa poco ma si usa solo se serve
      return [20 * h.x, 20 * h.y, 20 * h.z, 2 * rk, pesoGinCopione * (x[2] - flVoluta), 100 * ecc(x[1], bLo, bHi), 100 * ecc(x[2], 0, 150), 0.25 * x[3], 100 * ecc(x[3], -lax, lax), 100 * ecc(-x[0], -90, dmax), 3 * (x[4] - K_MESO * Math.max(0, -x[0])), 100 * ecc(x[4], -1, mmax)];
    };
    const costo = x => res(x).reduce((t, v) => t + v * v, 0);
    // Il minimo può avere più bacini di attrazione vicino all'estensione del ginocchio.
    // Provo tre semi numerici fissi (stessa posa => stessi candidati), poi tengo il costo
    // geometrico minore; la distanza dal seme atteso risolve solo i pareggi numerici.
    const risolvi = seed => lm(res, seed, 60);
    let x = risolvi(x0), cx = costo(x), atteso = Number.isFinite(flVoluta) ? clamp(flVoluta, 0, 150) : clamp(x0[2], 0, 150);
    for (const fl0 of [...new Set([0, 150, atteso])]) {
      const y = risolvi([x0[0], x0[1], fl0, x0[3], x0[4]]), cy = costo(y);
      if (cy < cx - 1e-8 || (Math.abs(cy - cx) <= 1e-8 && Math.abs(y[2] - atteso) < Math.abs(x[2] - atteso))) { x = y; cx = cy; }
    }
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
        const r = catenaChiusa(g, 'dx', c, tb.dx, H, Pf.dx, u0, x0 || [0, 0, flessioneDaDistanza(tb.dx, H.distanceTo(Aw.dx)), 0, 0], meta0, true, p.ginocchio);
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
        cc = catenaChiusa(g, s, c, tb[s], H, Pf[s], u, x0, meta, false, p.ginocchio);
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
    // Nello squat l'equilibrio non deve spostare la soglia che attiva la retroversione.
    const phi0 = p._phiRetro ?? (ancaRigida('dx') + ancaRigida('sx')) / 2;
    const stacco = c.bilanciere === 'terra';
    let xr, rho, tau = 0, collo = 0, Mb, Mtor;
    if (!stacco) {
      xr = clamp((phi0 - c.retroInizio) / Math.max(1, c.retroPiena - c.retroInizio), 0, 1);
      rho = c.retro * xr * xr * (3 - 2 * xr);
      Mb = Mt.clone().multiply(rotAttorno(XAX, -rho, Mr));
      SEG.bacino.matrix.copy(Mb);
      Mtor = Mb;
      for (const [nome, cg] of GIUNTI) { Mtor = Mtor.clone().multiply(rotAttorno(XAX, rho / GIUNTI.length, cg)); SEG[nome].matrix.copy(Mtor); }
      // torace, collo e testa rigidi: stesso orientamento comandato, spostati dalla catena lombare
      for (const [nome] of GDORS) SEG[nome].matrix.copy(Mtor);
      // testa: il collo si estende di una parte dell'inclinazione del torace, al massimo COLLO_MAX
      const vT = new V3(0, 1, 0).transformDirection(Mtor); collo = clamp(deg(Math.atan2(vT.z, vT.y)) * (c.testa ?? 0) / 100, 0, COLLO_MAX[c.sesso] || COLLO_MAX.m);
      let Mc7 = Mtor; for (const [nome, cg] of GCERV) { Mc7 = Mc7.clone().multiply(rotAttorno(XAX, -collo / GCERV.length, cg)); SEG[nome].matrix.copy(Mc7); }
      SEG.tronco.matrix.copy(Mtor); SEG.costole.matrix.identity();
      if (ist.ossaCoste) for (const o of ist.ossaCoste) o.matrixWorld.copy(Mtor);
    } else {
      // quota delle curve in questo momento: piena in partenza, zero in chiusura (petto fuori, spalle indietro)
      xr = clamp((phi0 - c.retroInizio) / Math.max(1, c.retroPiena - c.retroInizio), 0, 1); xr = xr * xr * (3 - 2 * xr);
      const cu = curve(c); rho = cu.lombare * xr; tau = cu.dorsale * xr;
      // "tronco" = inclinazione della linea anche–T1: la colonna si piega e poi ruota tutta sulle anche finché quella linea è dove dice il copione
      const catena = Mt0 => {
        const out = { bacino: Mt0.clone() }; let Mv = Mt0.clone();
        for (const [nome, cg] of GIUNTI) out[nome] = Mv = Mv.clone().multiply(rotAttorno(XAX, rho / GIUNTI.length, cg));
        for (const [nome, cg, w] of GDORS) out[nome] = Mv = Mv.clone().multiply(rotAttorno(XAX, tau * w / SDORS, cg));
        return out;
      };
      const Mhip = Mr.clone().applyMatrix4(Mt), t1p = C.T1.clone().applyMatrix4(catena(Mt).T1).sub(Mhip), t1v = C.T1.clone().applyMatrix4(Mt).sub(Mhip);
      Mb = rotAttorno(XAX, deg(sag(t1v) - sag(t1p)), Mhip).multiply(Mt); const col = catena(Mb);
      for (const k in col) SEG[k].matrix.copy(col[k]);
      // sterno: segue in media le prime 7 vertebre dorsali (le coste vere)
      const inclV = M => deg(sag(new V3(0, 1, 0).transformDirection(M)));
      let aS = 0; const pS = new V3(); for (let i = 1; i <= 7; i++) { aS += inclV(col['T' + i]) / 7; pS.addScaledVector(STERNO.clone().applyMatrix4(col['T' + i]), 1 / 7); }
      Mtor = new M4().makeTranslation(pS.x, pS.y, pS.z).multiply(new M4().makeRotationX(rad(aS))).multiply(new M4().makeTranslation(-STERNO.x, -STERNO.y, -STERNO.z));
      SEG.tronco.matrix.copy(Mtor); SEG.costole.matrix.identity();
      if (ist.ossaCoste) { for (let i = 0; i < 12; i++) ist.ossaCoste[i].matrixWorld.copy(col['T' + (i + 1)]); ist.ossaCoste[12].matrixWorld.copy(Mtor); }
      // testa: il collo si estende di una parte dell'inclinazione di T1, al massimo COLLO_MAX
      collo = clamp(inclV(col.T1) * (c.testa ?? 0) / 100, 0, COLLO_MAX[c.sesso] || COLLO_MAX.m);
      let Mc7 = col.T1; for (const [nome, cg] of GCERV) { Mc7 = Mc7.clone().multiply(rotAttorno(XAX, -collo / GCERV.length, cg)); SEG[nome].matrix.copy(Mc7); }
    }
    const giu = new V3(0, -1, 0).applyMatrix4(new M4().extractRotation(Mtor));

    // --- braccia e cingolo scapolare ---
    // senza bilanciere: braccia tese come da copione. Con il bilanciere: le scapole si posizionano (retrazione nel back squat,
    // protrazione ed elevazione nel front rack), le mani impugnano la sbarra e il gomito si risolve con una cinematica inversa a 2 segmenti.
    const Rtor = new M4().extractRotation(Mtor);
    const stile = c.bilanciere !== 'nessuno' ? SCAP[c.bilanciere] : null;
    const cingolo = (s, phi) => {
      const g = L[s], dx = s === 'dx', ruot = 0.4 * Math.max(0, phi - 30);
      const elev = stile ? stile.elev + 0.05 * phi + (stacco && ist._elv ? ist._elv[s] : 0) : 0.1 * phi, prot = c.bilanciere === 'terra' ? c.scapole * xr : c.bilanciere === 'front' ? c.protFront ?? stile.prot : stile ? stile.prot : 0;
      const Mc = Mtor.clone().multiply(rotAttorno(UP, dx ? prot : -prot, g.SC)).multiply(rotAttorno(new V3(0, 0, 1), dx ? -elev : elev, g.SC));
      let Ms = Mc.clone().multiply(rotAttorno(g.nScap, ruot, g.AC));
      if (c.bilanciere === 'terra') {      // la scapola scorre sul torace: rotazione e inclinazione sull'acromion-claveare che la tengono appoggiata alle coste
        const [w, t] = appoggioScapola(prot, tau, ruot), O = g.AC.clone().applyMatrix4(Mc).applyMatrix4(Mtor.clone().invert());
        Ms = Mtor.clone().multiply(rotAttorno(UP, dx ? w : -w, O)).multiply(rotAttorno(XAX, t, O)).multiply(Mtor.clone().invert()).multiply(Ms);
      }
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
        SEG['braccio_' + s].matrix.copy(Mbr); SEG['radio_' + s].matrix.copy(Mbr); SEG['ulna_' + s].matrix.copy(Mbr); SEG['mano_' + s].matrix.copy(Mbr);
        for (const k of DSEG) SEG[k + s].matrix.copy(Mbr);
        posti['spalla_' + s] = S;
        gam[s].spalla = phi; gam[s].scapola = ruot; gam[s].gomito = 0; gam[s].presa = 0; gam[s].prot = 0; gam[s].polso = undefined;
      }
    } else if (c.bilanciere === 'terra') {
      // stacco: braccia tese e appese. L'altezza della sbarra è quella a cui arrivano le mani; avanti-indietro la sbarra sfiora la gamba.
      const presa = (c.presa > 0 ? c.presa : stile.presa) / 2, R = (c.sbarraMm || 29) / 2, comp = (c.compTess ?? 20) / 100;
      const zG = profiloGambe(SEG, c, R);
      // Dopo il distacco la sbarra mantiene la coordinata sagittale della partenza.
      // La sbarra parte dalla coordinata sagittale imposta dal contatto iniziale.
      // Superato il ginocchio, però, la tibia non è più l'ostacolo: la sbarra
      // rientra gradualmente verso la coscia seguendo il profilo calcolato.
      // Questo evita sia il salto iniziale sia la sbarra sospesa davanti alle
      // cosce nella chiusura.
      const zProfilo = y => {
        const zGamba = zG(y);
        if (!Number.isFinite(c._barraZFissa) || !c._forzaSollevamento) return Number.isFinite(c._barraZFissa) ? c._barraZFissa : zGamba;
        const yGin = ist.posti?.ginocchio_dx?.y, yAnca = ist.posti?.anca_dx?.y;
        if (!Number.isFinite(yGin) || !Number.isFinite(yAnca) || yAnca <= yGin + 1) return c._barraZFissa;
        const rientro = clamp((y - yGin) / (yAnca - yGin), 0, 1);
        return c._barraZFissa + rientro * (zGamba - c._barraZFissa);
      };
      ist._phi = ist._phi || { dx: stile.phi, sx: stile.phi }; ist._fb = ist._fb || { dx: new V3(0, -1, 0), sx: new V3(0, -1, 0) };
      ist._elv = ist._elv || { dx: 0, sx: 0 };      // presa mista: il braccio supinato è più lungo di qualche mm, la differenza la assorbono le spalle (1-2°)
      const cavigliaImpostata = Number.isFinite(p.caviglia) && c.cavigliaStacco !== 'equilibrio' && !p._autoCaviglia;
      const yTerra = altezzaTerra(c), zTerra = zG(yTerra);
      const quotaImpostata = Number.isFinite(c._altezzaBarra) ? yTerra + Math.max(0, c._altezzaBarra) : null;
      let y = quotaImpostata !== null ? quotaImpostata : (ist._barra ? ist._barra.y : C.S_dx ? C.S_dx.y - 600 : terra + 600), z = zProfilo(y), fin = null, cg;
      const provaBraccia = (yy, zz) => {
        cg = { dx: cingolo('dx', ist._phi.dx), sx: cingolo('sx', ist._phi.sx) };
        let err = 0; fin = {};
        for (const s of ['dx', 'sx']) {
          const g = L[s], h = MANO[s], lat = s === 'dx' ? -1 : 1, sgn = s === 'dx' ? 1 : -1, S = cg[s].S;
          const sup = c.presaTipo === 'mista' && s === 'sx';
          const bm = new V3(-lat * (sup ? -1 : 1), 0, 0), u = ist._fb[s];
          const e = bm.clone().addScaledVector(u, -bm.dot(u)).normalize();
          const Rq = new M4().makeBasis(e, u, new V3().crossVectors(e, u)).multiply(new M4().makeBasis(h.e1, h.u, h.n).transpose());
          const ax = bm.clone().applyMatrix4(Rq.clone().transpose()), pal = h.pal.clone().normalize();
          const ob = -deg(Math.atan2(new V3().crossVectors(h.e1, ax).dot(pal), h.e1.dot(ax)));
          ist._ob = ist._ob || {}; if (ist._ob[s] === undefined || Math.abs(ob - ist._ob[s]) > 4) ist._ob[s] = clamp(Math.round(ob / 5) * 5, -35, 35);
          const ph = presaMano(s, R, comp, 0, undefined, ist._ob[s], stile.gancio);
          const di = h.dita[1], Mi = new M4(), qi = new V3();
          for (let j = 0; j < 3; j++) { qi.add(di.Cp[j].clone().applyMatrix4(Mi)); Mi.multiply(rotAttorno(di.a, ph.ang[1].a[j], di.Cp[j])); }
          qi.multiplyScalar(1 / 3).sub(ph.Lp);
          const P0 = new V3(Mr.x + lat * presa - qi.clone().applyMatrix4(Rq).x, yy, zz);
          const Mh = new M4().makeTranslation(P0.x, P0.y, P0.z).multiply(Rq).multiply(new M4().makeTranslation(-ph.Lp.x, -ph.Lp.y, -ph.Lp.z));
          const W = h.W0.clone().applyMatrix4(Mh), k = braccioTeso(s, S, W, h.pal.clone().applyMatrix4(Rq), sup ? -PRON_TERRA : PRON_TERRA);
          const dy = (W.distanceTo(S) - k.portata) / Math.max(0.5, (S.y - W.y) / W.distanceTo(S)); err += dy / 2;
          fin[s] = { k, Mh, P0, ph, Rq, S, W, qi, sgn, h, g };
          ist._fb[s] = k.f1.clone(); ist._phi[s] = deg(k.d1.angleTo(giu));
        }
        const dif = (fin.dx.k.manca - fin.sx.k.manca) / 2;
        return { err, dif };
      };
      const limiteSollevata = c._forzaSollevamento && !c._vincolaTerra ? yTerra + 2 : -Infinity;
      for (let pass = 0; pass < 14; pass++) {
        const { err, dif } = provaBraccia(y, z);
        ist._barra = new V3(Mr.x, y, z);
        if (Math.abs(err) < 0.15 && Math.abs(dif) < 0.15 && pass > 1) break;
        ist._elv.dx = clamp(ist._elv.dx - dif / 2.6, -5, 5); ist._elv.sx = -ist._elv.dx;
        y = quotaImpostata !== null ? quotaImpostata : Math.max(limiteSollevata, y + clamp(err, -150, 150));
        z = zProfilo(y);
      }
      if (c._forzaSollevamento && c._liftBlend !== undefined && c._liftBlend < 1) {
        // La quota già risolta dalle braccia è la condizione primaria: interpolare
        // nuovamente verso il terreno lasciava le mani staccate dalla sbarra.
        for (let pass = 0; pass < 10; pass++) {
          const q = provaBraccia(y, z);
          if (Math.abs(q.err) < 0.15 && Math.abs(q.dif) < 0.15) break;
          ist._elv.dx = clamp(ist._elv.dx - q.dif / 2.6, -5, 5); ist._elv.sx = -ist._elv.dx;
          y = quotaImpostata !== null ? quotaImpostata : Math.max(limiteSollevata, y + clamp(q.err, -80, 80));
          z = zProfilo(y);
        }
        ist._barra = new V3(Mr.x, y, z);
      }
      if (c._forzaSollevamento && !c._vincolaTerra && y < yTerra + 2) {
        y = yTerra + 2;
        z = zProfilo(y);
        provaBraccia(y, z);
        ist._barra = new V3(Mr.x, y, z);
      }
      // Quando la sbarra è sollevata segue la verticale del centro delle spalle.
      // La partenza resta invece libera di usare il punto di contatto a terra.
      // Nel deadlift il vincolo primario è il contatto continuo con la gamba:
      // la verticale delle spalle è diagnostica, non può spostare la sbarra fuori
      // dal profilo tibia–ginocchio–coscia.
      if (c._forzaSollevamento && !c._vincolaTerra && y >= yTerra + 1 && fin) {
        for (let pass = 0; pass < 5; pass++) {
          z = zProfilo(y);
          const q = provaBraccia(y, z);
          y = quotaImpostata !== null ? quotaImpostata : Math.max(limiteSollevata, y + clamp(q.err, -80, 80));
          ist._barra = new V3(Mr.x, y, z);
        }
      }
      if (c._vincolaTerra && Math.abs(y - yTerra) > 1) {
        y = yTerra;
        z = zTerra;
        provaBraccia(y, z);
        ist._barra = new V3(Mr.x, y, z);
      }
      let barraScivola = 0;
      if (cavigliaImpostata && !c._forzaSollevamento && (c._altezzaBarra === undefined || c._altezzaBarra <= 1) && (y > yTerra + 1 || c._vincolaTerra)) {
        // Se la caviglia richiesta porta la sbarra fuori dalla quota del pavimento,
        // si cerca la presa alla quota del pavimento, anche quando si è sollevata.
        // L'eventuale differenza sagittale è lo scivolamento: parte dal primo contatto del profilo della gamba.
        y = yTerra; z = zTerra;
        // La derivata locale della portata perde affidabilità quando la tibia è
        // molto avanti. Cerchiamo quindi direttamente la posizione in avanti
        // che chiude meglio le due mani, senza arretrare mai la sbarra.
        const costoPresa = q => Math.max(Math.abs(fin.dx?.k?.manca || 0), Math.abs(fin.sx?.k?.manca || 0));
        let migliore = { z: zTerra, score: Infinity, q: null };
        for (let zz = zTerra; zz <= zTerra + 1000; zz += 5) {
          const qz = provaBraccia(y, zz);
          const score = 10 * costoPresa(qz) + Math.abs(qz.err) + Math.abs(qz.dif);
          if (score < migliore.score) migliore = { z: zz, score, q: qz };
        }
        z = migliore.z;
        let q = migliore.q || provaBraccia(y, z);
        // Rifinitura locale, mantenendo il limite di scorrimento in avanti.
        for (let pass = 0; pass < 8; pass++) {
          ist._elv.dx = clamp(ist._elv.dx - q.dif / 2.6, -5, 5); ist._elv.sx = -ist._elv.dx;
          q = provaBraccia(y, z);
          if (Math.abs(q.err) < 0.15 && Math.abs(q.dif) < 0.15) break;
          let bestZ = z, bestScore = 10 * costoPresa(q) + Math.abs(q.err) + Math.abs(q.dif);
          for (const dz of [-20, -10, -5, 5, 10, 20]) {
            const zz = clamp(z + dz, zTerra, zTerra + 1000), qz = provaBraccia(y, zz);
            const score = 10 * costoPresa(qz) + Math.abs(qz.err) + Math.abs(qz.dif);
            if (score < bestScore) { bestZ = zz; bestScore = score; q = qz; }
          }
          if (bestZ === z) break;
          z = bestZ;
        }
        barraScivola = Math.max(0, z - zTerra);
        ist.misure.barra_scivola = barraScivola;
        ist._barra = new V3(Mr.x, y, z);
      } else ist.misure.barra_scivola = 0;
      if (!cavigliaImpostata) ist.misure.barra_scivola = 0;
      for (const s of ['dx', 'sx']) {
        const { k, Mh, P0, ph, Rq, S, qi, h } = fin[s], f = k.f1;
        const nPal = h.pal.clone().applyMatrix4(Rq), uH = h.u.clone().applyMatrix4(Rq);
        SEG['braccio_' + s].matrix.copy(k.Mo); SEG['ulna_' + s].matrix.copy(k.Mu); SEG['radio_' + s].matrix.copy(k.Mra);
        SEG['mano_' + s].matrix.copy(Mh);
        for (let i = 0; i < 5; i++) { const d = h.dita[i], M = Mh.clone(); for (let j = 0; j < 3; j++) { M.multiply(rotAttorno(d.a, ph.ang[i].a[j], d.Cp[j])); SEG[`dito${i}${j}_${s}`].matrix.copy(M).multiply(d.pre); } }
        posti['mano_' + s] = P0.clone(); posti['indice_' + s] = qi.clone().applyMatrix4(Rq).add(P0); posti['spalla_' + s] = S; posti['gomito_' + s] = k.E.clone(); posti['polso_' + s] = h.W0.clone().applyMatrix4(Mh);
        const dm = j => ph.ang.slice(1).reduce((t, x) => t + x.a[j], 0) / 4;
        Object.assign(gam[s], { spalla: ist._phi[s], scapola: cg[s].ruot, gomito: 0, presa: k.manca, prot: cg[s].prot,
          polso: deg(Math.atan2(-f.dot(nPal), f.dot(uH))) - h.polso0, deviazione: deg(Math.asin(clamp(-f.dot(h.e1.clone().applyMatrix4(Rq)), -1, 1))) - h.dev0, pronazione: k.pron, radioUlna: k.ro,
          mcp: dm(0), pip: dm(1), dip: dm(2), margineDita: Math.min(...ph.ang.map(x => x.libero ? 1e9 : x.min)), ditaSenzaContatto: 0, palmoSpinto: ph.pen });
      }
      const Sm = fin.dx.S;
      Object.assign(misure, { barra_y: ist._barra.y - terra, barra_z: ist._barra.z, braccio_vert: deg(Math.atan2(Sm.z - ist._barra.z, Sm.y - ist._barra.y)), spalla_barra: Sm.z - ist._barra.z, leva_anca: ist._barra.z - gam.dx.H.z, leva_ginocchio: ist._barra.z - gam.dx.K.z });
    } else {
      // con il bilanciere: la mano si appoggia sulla sbarra (palmo e dita a contatto con i tessuti molli, non con l'osso),
      // la rotazione della mano attorno alla sbarra si sceglie per tenere polso e avambraccio dentro le escursioni,
      // il braccio arriva al polso con la cinematica inversa
      const presa = (c.presa > 0 ? c.presa : stile.presa) / 2;
      const R = (c.sbarraMm || 29) / 2, comp = (c.compTess ?? 20) / 100;
      ist._phi = ist._phi || { dx: stile.phi, sx: stile.phi };
      // la soluzione del fotogramma precedente vale solo con lo stesso bilanciere e la stessa presa (altrimenti ricerca completa)
      const chiaveMani = [c.sesso, c.protFront, c.bilanciere, c.presa, c.sbarraMm, c.compTess].join('|');
      if (ist._thChiave !== chiaveMani) { ist._th = {}; ist._phi = { dx: stile.phi, sx: stile.phi }; ist._thChiave = chiaveMani; }
      for (let pass = 0; pass < (ist._rapido ? 1 : 2); pass++) {
        const cg = { dx: cingolo('dx', ist._phi.dx), sx: cingolo('sx', ist._phi.sx) };
        const bp = ['dx', 'sx'].map(s => { const r = BARRA[c.bilanciere](s, c); return r.P.clone().applyMatrix4(SEG[r.seg].matrix); });
        const barC = bp[0].clone().add(bp[1]).multiplyScalar(0.5); barC.x = Mr.x;
        let cambia = 0;
        for (const s of ['dx', 'sx']) {
          const g = L[s], h = MANO[s], lat = s === 'dx' ? -1 : 1, sgn = s === 'dx' ? 1 : -1, S = cg[s].S;
          const ph = presaMano(s, R, comp, stile.sPalmo, stile.dita);
          // la presa si misura tra gli indici ("indici a 81 cm"): punto medio dell'indice chiuso, rispetto al punto d'appoggio del palmo
          const di = h.dita[1], Mi = new M4(), qi = new V3(), ai = stile.dita && !stile.dita.includes(1) ? [0, 0, 0] : ph.ang[1].a;
          for (let j = 0; j < 3; j++) { qi.add(di.Cp[j].clone().applyMatrix4(Mi)); Mi.multiply(rotAttorno(di.a, ai[j], di.Cp[j])); }
          qi.multiplyScalar(1 / 3).sub(ph.Lp);
          const bm = new V3(-lat, 0, 0);                                     // lungo la sbarra verso il centro: lato del pollice
          const p1 = UP.clone().applyMatrix4(Rtor); p1.addScaledVector(bm, -p1.dot(bm)).normalize();
          const p2 = new V3().crossVectors(bm, p1);
          const hint = new V3(lat * stile.gomito[0], stile.gomito[1], stile.gomito[2]).applyMatrix4(Rtor).normalize();
          const FrT = new M4().makeBasis(h.e1, h.u, h.n).transpose();
          // gomito più alto della spalla: possibile solo nel front (gomiti alti); nel back squat è penalizzato
          const avanti = new V3(0, 0, 1).applyMatrix4(Rtor), su = UP.clone().applyMatrix4(Rtor), pen = (x, soglia) => Math.max(0, (soglia - x) / 0.2) ** 2;
          // nel back squat il gomito non sale sopra la spalla e non va davanti alla spalla (gomiti giù e indietro)
          // nel front rack i gomiti stanno avanti e alti (omero circa orizzontale)
          const alto = E => { const d = E.clone().sub(S);
            const p = (x) => Math.max(0, x / 25) ** 2;
            return 3 * (c.bilanciere === 'front' ? (Math.max(0, -d.y - 20) / 70) ** 2 + p(d.dot(su) - 110) + (Math.max(0, 240 - d.dot(avanti)) / 70) ** 2 + (Math.max(0, -10 - lat * d.x) / 40) ** 2      // gomiti alti e avanti, non davanti allo sterno
              : c.bilanciere === 'low' ? p(d.y) + p(d.dot(avanti) + 60) + p(30 - lat * d.x)                 // gomiti indietro, non sopra la spalla, fuori dalla spalla (non dietro la schiena)
              : p(d.y) + p(d.dot(avanti)) + p(30 - lat * d.x)); };
          // come si prende la sbarra: nel back squat il polso sta sotto la sbarra (dita verso l'alto che la avvolgono da dietro),
          // nel front rack la sbarra appoggia sulle dita con il palmo verso l'alto
          const verso = (uH, nP) => c.bilanciere === 'front'
            ? pen((nP.dot(su) - nP.dot(avanti)) / Math.SQRT2, 0.5)          // palmo verso l'alto e verso la spalla, sbarra sulle dita
                        : pen(uH.dot(su), 0.4) + pen(nP.dot(avanti), 0.3);          // dita in su, palmo in avanti (mano dietro la sbarra)
          // ob: la sbarra può attraversare il palmo in diagonale (rotazione della mano attorno alla normale del palmo, nel back squat fino a ±35°)
          const OB = rad(35);
          const prova = (th, psi, ob = 0) => {
            ob = clamp(ob, -OB, OB);
            const u = p1.clone().multiplyScalar(Math.cos(th)).addScaledVector(p2, Math.sin(th));
            let Rq = new M4().makeBasis(bm, u, new V3().crossVectors(bm, u)).multiply(FrT);
            if (ob) Rq = new M4().makeRotationAxis(h.pal.clone().applyMatrix4(Rq).normalize(), ob).multiply(Rq);
            const P0 = barC.clone(); P0.x += lat * presa - qi.clone().applyMatrix4(Rq).x;      // appoggio del palmo sull'asse della sbarra, con l'indice alla distanza scelta
            const Mh = new M4().makeTranslation(P0.x, P0.y, P0.z).multiply(Rq).multiply(new M4().makeTranslation(-ph.Lp.x, -ph.Lp.y, -ph.Lp.z));
            const W = h.W0.clone().applyMatrix4(Mh), k = ik(S, W, g.Lu, g.Lw, hint, psi), f = k.f1;
            const nPal = h.pal.clone().applyMatrix4(Rq), uH = h.u.clone().applyMatrix4(Rq);
            const polso = deg(Math.atan2(-f.dot(nPal), f.dot(uH))) - h.polso0;     // + flessione (verso il palmo), − estensione
            const e1W = h.e1.clone().applyMatrix4(Rq);
            const dev = deg(Math.asin(clamp(-f.dot(e1W), -1, 1))) - h.dev0;         // + radiale (verso il pollice), − ulnare (asse trasverso della mano)
            const b = nPal.clone().addScaledVector(f, -nPal.dot(f)).normalize();
            // angolo dal palmo in supinazione completa (lato anteriore dell'avambraccio verso l'omero); la posizione neutra (pollice in su) è a 90°
            let pron = -sgn * deg(Math.atan2(new V3().crossVectors(k.wfE, b).dot(f), k.wfE.dot(b))) - 90;   // + pronazione, − supinazione dalla neutra
            if (pron <= -180) pron += 360;
            const q = (v, pos, neg) => v > 0 ? v / pos : -v / neg;
            const cF = q(polso, ROM.polsoF, c.bilanciere === 'front' ? (ROM.polsoEP[c.sesso] || ROM.polsoEP.m) : ROM.polsoE), cD = q(dev, ROM.rad, ROM.uln), cP = q(pron, ROM.pron, ROM.sup);
            const fuori = x => Math.max(0, x - 1) ** 2 * (c.bilanciere === 'front' ? 3000 : 200);     // nel back squat le escursioni non si superano se c'è un'alternativa
            // comfort: posizione del polso scelta spontaneamente per la presa di forza (O'Driscoll 1992: ~35° estensione, ~7° ulnare);
            // fuori dalle escursioni la penalità cresce in fretta; il gomito preferisce la direzione tipica dello stile
            const costo = ((polso - stile.polso) / (polso > stile.polso ? (c.bilanciere === 'low' ? 12 : 25) : 60)) ** 2 +   // nel back squat la flessione del polso sotto la sbarra si evita (foto di riferimento)
               ((dev + 7) / 25) ** 2 + 0.5 * cP * cP + 0.3 * (deg(psi) / 90) ** 2 + alto(k.E) + verso(uH, nPal) + 2 * Math.max(0, (k.flex - 150) / 10) ** 2 + fuori(cF) + fuori(cD) + fuori(cP) + 0.3 * (deg(ob) / 35) ** 2 + (c.bilanciere !== 'front' ? (deg(Math.asin(clamp(Math.abs(f.dot(bm)), 0, 1))) / 20) ** 2 : 0) +   // back squat: avambracci quasi verticali visti da dietro (foto)
               (Math.abs(k.manca) > 0.5 ? 100 + Math.abs(k.manca) : 0);
            if (s === 'dx' && ist._dbgScan) ist._dbgScan.push([deg(th), deg(psi), costo, polso, dev, pron, k.manca, k.flex, k.E.z - P0.z, k.E.y - P0.y, verso(uH, nPal), alto(k.E), ...f.toArray(), ...uH.toArray(), ...nPal.toArray(), ...W.clone().sub(P0).toArray()]);
            return { th, psi, ob, costo, Mh, W, k, polso, dev, pron, nPal, P0 };
          };
          // due gradi di libertà: rotazione della mano attorno alla sbarra (th) e rotazione del gomito attorno all'asse spalla–polso (psi).
          // Ricerca a griglia sul giro completo (prima volta o se la soluzione si perde), altrimenti attorno al fotogramma precedente.
          const prec = ist._th[s];
          let best = null;
          const prendi = r => { if (!best || r.costo < best.costo) best = r; };
          // orientamento della mano tipico dello stile (direzione delle dita): la ricerca resta entro ±45° da qui
          const tDir = c.bilanciere === 'front' ? avanti.clone().negate().addScaledVector(su, -1).normalize()                                // palmo in su, dita orizzontali verso la spalla
            : su.clone();   // back squat: dita in su
          const th0 = Math.atan2(tDir.dot(p2), tDir.dot(p1)), TH = rad(c.bilanciere === 'front' ? 55 : c.bilanciere === 'low' ? 60 : 40);
          const thOk = th => th0 + clamp(Math.atan2(Math.sin(th - th0), Math.cos(th - th0)), -TH, TH);
          const passi = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
          const affina = r => { for (let passo = rad(6); passo > rad(0.25); passo /= 2) for (let it = 0; it < 8; it++) {
              const r0 = r;
              for (const [a, b, o] of passi) { const n = prova(thOk(r.th + a * passo), clamp(r.psi + b * passo, rad(-180), rad(180)), r.ob + o * passo); if (n.costo < r.costo - 1e-9) r = n; }
              if (r === r0) break; }
            return r; };
          // ricerca completa: griglia, poi si affinano i 5 candidati migliori lontani tra loro (il risultato non dipende da dove si parte)
          const griglia = () => {
            const tutti = []; for (let a = -6; a <= 6; a++) for (let b = -6; b < 6; b++) for (const o of OB ? [-1, -0.5, 0, 0.5, 1] : [0]) tutti.push(prova(th0 + a * TH / 6, b * rad(30), o * OB));
            tutti.sort((x, y) => x.costo - y.costo);
            const scelti = []; for (const r of tutti) { if (scelti.length >= 5) break; if (scelti.every(q => Math.abs(q.th - r.th) + Math.abs(q.psi - r.psi) + Math.abs(q.ob - r.ob) > rad(40))) scelti.push(r); }
            scelti.forEach(r => prendi(affina(r)));
          };
          if (ist._rapido && prec) best = prova(prec.th, prec.psi, prec.ob || 0);      // passi del risolutore dell'equilibrio: mano del fotogramma precedente
          else {
            if (prec) { for (let a = -4; a <= 4; a++) for (let b = -2; b <= 2; b++) prendi(prova(thOk(prec.th + a * rad(10)), prec.psi + b * rad(10), prec.ob || 0)); }
            else griglia();
            best = affina(best);
            if (best.costo > 50 && prec) griglia();
            ist._th[s] = { th: best.th, psi: best.psi, ob: best.ob };
          }
          posti['mano_' + s] = best.P0.clone(); posti['indice_' + s] = qi.clone().applyMatrix4(new M4().extractRotation(best.Mh)).add(best.P0);
          const oss = braccioOssa(s, S, best.W, best.nPal, hint, best.psi), k = oss.k;
          let Mh = best.Mh;
          if (Math.abs(k.manca) > 0.5) { const sh = k.Wr.clone().sub(best.W); Mh = new M4().makeTranslation(sh.x, sh.y, sh.z).multiply(Mh); }  // il braccio non arriva: la mano resta col polso
          {   // angoli del polso con l'avambraccio definitivo
            const Rh = new M4().extractRotation(best.Mh);
            best.polso = deg(Math.atan2(-k.f1.dot(best.nPal), k.f1.dot(h.u.clone().applyMatrix4(Rh)))) - h.polso0;
            best.dev = deg(Math.asin(clamp(-k.f1.dot(h.e1.clone().applyMatrix4(Rh)), -1, 1))) - h.dev0; best.pron = oss.pron;
          }
          SEG['braccio_' + s].matrix.copy(oss.Mo);
          SEG['ulna_' + s].matrix.copy(oss.Mu); SEG['radio_' + s].matrix.copy(oss.Mra);
          SEG['mano_' + s].matrix.copy(Mh);
          const phD = best.ob ? presaMano(s, R, comp, stile.sPalmo, stile.dita, Math.round(deg(best.ob) / 5) * 5) : ph;   // dita chiuse sulla sbarra in diagonale
          posti['gomito_' + s] = k.E.clone(); posti['polso_' + s] = h.W0.clone().applyMatrix4(Mh); posti['mcp_' + s] = h.Cm.clone().applyMatrix4(Mh); posti['palmo_' + s] = h.Cm.clone().add(h.pal).applyMatrix4(Mh);
          for (let i = 0; i < 5; i++) {
            const d = h.dita[i], M = Mh.clone();
            for (let j = 0; j < 3; j++) { M.multiply(rotAttorno(d.a, phD.ang[i].a[j], d.Cp[j])); SEG[`dito${i}${j}_${s}`].matrix.copy(M).multiply(d.pre); }
          }
          const phi = deg(k.d1.angleTo(giu));
          cambia = Math.max(cambia, Math.abs(phi - ist._phi[s])); ist._phi[s] = phi;
          posti['spalla_' + s] = S;
          const dm = j => phD.ang.slice(1).reduce((t, x) => t + x.a[j] + Math.max(0, h.dita[phD.ang.indexOf(x)].riposo[j]), 0) / 4;
          Object.assign(gam[s], { spalla: phi, scapola: cg[s].ruot, gomito: k.flex, presa: k.manca, prot: cg[s].prot,
            polso: best.polso, deviazione: best.dev, pronazione: best.pron, radioUlna: oss.ro, erroreRadio: oss.errore, mcp: dm(0), pip: dm(1), dip: dm(2),
            margineDita: Math.min(...phD.ang.map(x => x.libero ? 1e9 : x.min)), ditaSenzaContatto: phD.ang.slice(1).filter(x => !x.libero && !x.contatto[0] && !x.contatto[1] && !x.contatto[2]).length, palmoSpinto: ph.pen });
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
        spalla_rel: m.spalla, scapola: m.scapola, gomito: m.gomito, prot: m.prot, presa: m.presa,
        margineDita: m.margineDita, polso: m.polso, deviazione: m.deviazione, pronazione: m.pronazione, radioUlna: m.radioUlna, erroreRadio: m.erroreRadio, mcp: m.mcp, pip: m.pip, dip: m.dip, ditaSenzaContatto: m.ditaSenzaContatto, palmoSpinto: m.palmoSpinto, distacco_anca: Math.max(0, m.dist - tb[s].g[0].D),
      };
    }
    misure.phi0 = phi0; misure.retroversione = rho; misure.dorsale = tau; misure.collo = collo;
    { // linea anca–spalla sull'orizzontale e angoli dei segmenti come in Escamilla 2000/2001; margine mediale della scapola–spinose
      const S = posti.spalla_dx, H = gam.dx.H, K = gam.dx.K, A = gam.dx.A, el = (a, b) => deg(Math.atan2(b.y - a.y, b.z - a.z));
      misure.esc = { tronco: el(H, S), coscia: el(K, H), tibia: el(A, K), levaCav: ist._barra ? ist._barra.z - A.z : undefined };
    }
    misure.tronco = p.tronco;
    misure.anche_altezza = Mr.clone().applyMatrix4(Mt).y - terra;
    misure.anche_indietro = -indietro;
  }

  // ----- stato dell'interfaccia (famiglie aperte, avvisi): ricordato nel browser se si può -----
  const UI = (() => { try { return JSON.parse(localStorage.getItem('labSquatUI')) || {}; } catch (e) { return {}; } })();
  let uiPronta = false;
  const salvaUI = () => { try { localStorage.setItem('labSquatUI', JSON.stringify(UI)); } catch (e) { } };
  UI.aperte = UI.aperte || { vista: true, movimento: true, regole: true };
  if (UI.aperte.contributi === undefined) UI.aperte.contributi = true;
  if (UI.aperte.schermo === undefined) UI.aperte.schermo = false;
  if (UI.panelWidth === undefined) UI.panelWidth = 340;
  if (UI.stageHeight === undefined) UI.stageHeight = 70;
  if (UI.etichette === undefined) UI.etichette = true;
  if (UI.hud === undefined) UI.hud = true;
  if (UI.tempo === undefined) UI.tempo = true;
  if (!['bottom', 'top', 'left', 'right'].includes(UI.tempoPos)) UI.tempoPos = 'bottom';
  function aggiornaSchermo() {
    const root = document.documentElement, pw = clamp(Number(UI.panelWidth) || 340, 260, 520), sh = clamp(Number(UI.stageHeight) || 70, 55, 85);
    root.style.setProperty('--panel-width', pw + 'px'); root.style.setProperty('--stage-height', sh + 'dvh');
    const e = document.getElementById('etichette'), h = document.getElementById('hud'), t = document.getElementById('tempo');
    if (e) e.style.display = UI.etichette ? '' : 'none';
    if (h) h.style.display = UI.hud ? '' : 'none';
    if (t) { t.style.display = UI.tempo ? '' : 'none'; t.classList.remove('tempo-top', 'tempo-left', 'tempo-right'); if (UI.tempoPos !== 'bottom') t.classList.add('tempo-' + UI.tempoPos); }
    const set = (id, text, on) => { const b = document.getElementById(id); if (b) { b.textContent = text; b.classList.toggle('on', on); } };
    set('etichetteSw', 'Etichette: ' + (UI.etichette ? 'sì' : 'no'), UI.etichette);
    set('hudSw', 'Misure: ' + (UI.hud ? 'sì' : 'no'), UI.hud);
    set('tempoSw', 'Barra: ' + (UI.tempo ? 'visibile' : 'nascosta'), UI.tempo);
    const pv = document.getElementById('panelWidthV'), sv = document.getElementById('stageHeightV'), ps = document.getElementById('panelWidth'), ss = document.getElementById('stageHeight'), tp = document.getElementById('tempoPos');
    if (pv) pv.textContent = pw + ' px'; if (sv) sv.textContent = sh + '%'; if (ps) ps.value = pw; if (ss) ss.value = sh; if (tp) tp.value = UI.tempoPos;
  }
  document.getElementById('panelWidth').oninput = e => { UI.panelWidth = +e.target.value; salvaUI(); aggiornaSchermo(); adatta(); };
  document.getElementById('stageHeight').oninput = e => { UI.stageHeight = +e.target.value; salvaUI(); aggiornaSchermo(); adatta(); };
  document.getElementById('etichetteSw').onclick = () => { UI.etichette = !UI.etichette; salvaUI(); aggiornaSchermo(); };
  document.getElementById('hudSw').onclick = () => { UI.hud = !UI.hud; salvaUI(); aggiornaSchermo(); };
  document.getElementById('tempoSw').onclick = () => { UI.tempo = !UI.tempo; salvaUI(); aggiornaSchermo(); };
  document.getElementById('tempoPos').onchange = e => { UI.tempoPos = e.target.value; salvaUI(); aggiornaSchermo(); };
  aggiornaSchermo();
  function apribile(el, k) {      // <details> che ricorda se è aperto
    el.open = !!UI.aperte[k];
    el.addEventListener('toggle', () => { UI.aperte[k] = el.open; salvaUI(); });
  }
  document.querySelectorAll('details.fam').forEach(d => apribile(d, d.dataset.k));

  // ----- copione: divisioni (tempo + 4 angoli; null = stazione eretta) -----
  const TERRA = 999;      // tronco "terra": l'inclinazione la decide il modello, con la sbarra appoggiata a terra
  // i due esercizi: ognuno ha i suoi canali del copione, il copione, le regole di A e B e il tipo di confronto
  const ESER = {
    squat: { nome: 'Squat', CH: ['caviglia', 'ginocchio', 'tronco', 'braccia'], modo: 'fantasma', tipoPasso: 'fermate', cfg: { ...cfg },
      DEF: [[0, null, null, null, null], [0.5, null, null, null, null], [2.5, 36, 125, 45, 85], [3.2, 36, 125, 45, 85], [5, null, null, null, null], [5.5, null, null, null, null]],
      RANGE: { caviglia: [-10, 50], ginocchio: [0, 150], tronco: [-10, 80], braccia: [-20, 180] } },
    stacco: { nome: 'Stacco', CH: ['caviglia', 'ginocchio', 'tronco', 'altezza'], modo: 'A', tipoPasso: 'continua', cfg: { A: daPreset('stacco', 'Agonisti (70%)'), B: daPreset('stacco', 'Curve come in piedi') },
      DEF: [[0, null, 72, 71], [0.8, null, 72, 71], [2, null, 25, 64], [2.8, null, 12, 34], [3.6, null, 0, 0], [4.6, null, 0, 0], [5.4, null, 12, 34], [6.2, null, 25, 64], [7.4, null, 72, 71], [8, null, TERRA, TERRA]],
      RANGE: { caviglia: [-10, 50], ginocchio: [0, 150], tronco: [-10, 95], altezza: [0, 1000] } },
  };
  const ESER_INTERP = { squat: 'fermate', stacco: 'continua' };
  // Tre esempi costruiti solo con il formato attuale del copione (tempo + caviglia, ginocchio, tronco).
  // I valori angolari riusano quelli già presenti nel copione predefinito; non sono limiti anatomici.
  const COPIONI_STACCO = {
    squat: ESER.stacco.DEF.map(r => [...r]),
    hipHinge: ESER.stacco.DEF.map(r => [r[0], r[1], r[2], r[3], r[4]]),
    sedutaSculata: [
      [0, null, 125, 45, 0], [0.8, null, 125, 45, 0], [2, null, 72, 71, 180], [2.8, null, 25, 64, 360],
      [3.6, null, 0, 0, 360], [4.6, null, 0, 0, 360], [5.4, null, 12, 34, 360], [6.2, null, 25, 64, 180], [7.4, null, 72, 71, 0], [8, null, TERRA, TERRA, 0]
    ]
  };
  let es = 'squat', CH = ESER.squat.CH, tipoPasso = ESER.squat.tipoPasso;      // tipoPasso: come si passa da una divisione all'altra ('fermate' o 'continua')
  // I copioni dello stacco precedenti all'altezza avevano tre valori dopo il tempo.
  // La colonna opzionale mancante resta vuota (= quota calcolata come prima).
  const daArray = (a, CH = ESER[es].CH) => a.map(r => ({ t: r[0], v: Object.fromEntries(CH.map((n, j) => [n, r[j + 1] === undefined ? null : r[j + 1]])) }));
  let righe = daArray(ESER.squat.DEF), chiavi = [], sel = -1;
  const elTab = document.getElementById('copTab'), elCop = document.getElementById('copione'), elErr = document.getElementById('errore');
  const num = x => x === null ? '' : x === TERRA ? 'terra' : String(+x.toFixed(2));
  const leggiCampo = x => { x = x.trim(); if (es === 'stacco' && /^t(erra)?$/i.test(x)) return TERRA; if (es === 'stacco' && /^auto$/i.test(x)) return null; return x === '' || x === '=' ? null : (/^-?\d*([.,]\d*)?$/.test(x) ? parseFloat(x.replace(',', '.')) : NaN); };
  const testo = () => righe.map(r => [num(r.t), ...CH.map(n => r.v[n] === null ? '=' : num(r.v[n]))].join(' | ')).join('\n');
  function aggiornaChiavi() {
    const errori = [];
    righe.forEach((r, i) => { if (!Number.isFinite(r.t) || r.t < 0) errori.push(`divisione ${i + 1}: tempo non valido`); CH.forEach(n => { if (Number.isNaN(r.v[n])) errori.push(`divisione ${i + 1}: ${n} non è un numero`); }); });
    if (righe.length < 2) errori.push('servono almeno 2 divisioni');
    elErr.textContent = errori.join(' · ');
    if (errori.length) return false;
    chiavi = righe.map(r => ({ t: r.t, ...Object.fromEntries(CH.map(n => [n,
      r.v[n] === null ? (es === 'stacco' && n === 'caviglia' ? TERRA : n === 'altezza' ? null : R0[n]) :
        (es === 'stacco' && n === 'altezza' && r.v[n] === TERRA ? 0 : r.v[n])])) })).sort((a, b) => a.t - b.t);
    document.getElementById('scrub').max = chiavi[chiavi.length - 1].t;
    if (document.activeElement !== elCop) elCop.value = testo();
    return true;
  }
  function ordina() { const r = righe[sel]; righe.sort((a, b) => a.t - b.t); sel = r ? righe.indexOf(r) : -1; }
  function evidenzia() {      // riga selezionata e divisione in cui si trova il tempo attuale
    const rr = elTab.querySelectorAll('.cr:not(.int)');
    let ora = -1; for (let i = 0; i < righe.length; i++) if (tCorr >= righe[i].t - 1e-6) ora = i;
    rr.forEach((d, i) => { d.classList.toggle('sel', i === sel); d.classList.toggle('ora', i === ora); });
    // i cursori stanno sotto la riga selezionata; senza selezione tornano al loro posto
    if (sel >= 0 && rr[sel]) { if (elCur.previousElementSibling !== rr[sel]) { rr[sel].after(elCur); elCur.classList.add('dentro'); } }
    else if (elCur.parentElement === elTab) { document.getElementById('curNota').after(elCur); elCur.classList.remove('dentro'); }
    document.getElementById('curTitolo').textContent = sel >= 0 ? `Cursori: modificano la divisione ${sel + 1} (${num(righe[sel].t)} s)` : 'Cursori (uguali per A e B)';
    document.getElementById('curNota').textContent = sel >= 0 ? 'Premi Play o muovi la barra del tempo per uscire dalla modifica.' : 'Senza una divisione selezionata i cursori provano una posa libera; l\'animazione si ferma.';
  }
  function seleziona(i) {
    sel = i; inPlay(false);
    if (i >= 0) vaiA(righe[i].t); else evidenzia();
  }
  const UNITA = { caviglia: '°', ginocchio: '°', tronco: '°', braccia: '°', altezza: ' mm' };
  function disegnaCopione() {
    if (elCur.parentElement === elTab) { document.getElementById('curNota').after(elCur); elCur.classList.remove('dentro'); }
    elTab.innerHTML = `<div class="cr int"><span>tempo s</span>${CH.map(n => `<span>${n}</span>`).join('')}<span></span></div>`; elTab.style.setProperty('--nc', CH.length);
    righe.forEach((r, i) => {
      const d = document.createElement('div'); d.className = 'cr';
      const campi = [['t', r.t], ...CH.map(n => [n, r.v[n]])];
      for (const [k, v] of campi) {
        const inp = document.createElement('input'); inp.inputMode = 'decimal'; inp.value = num(v); inp.dataset.k = k;
        inp.placeholder = k === 't' ? 's' : '='; inp.title = k === 't' ? 'Tempo (secondi)' : `${NOMI[k]} (gradi; vuoto = ${es === 'stacco' && k === 'caviglia' ? 'caviglia dall’equilibrio' : 'stazione eretta'}${es === 'stacco' ? ', terra = sbarra a terra' : ''})`;
        if (k === 't') inp.className = 'tt';
        inp.addEventListener('pointerdown', e => { if (sel !== i) { e.preventDefault(); seleziona(i); } });     // primo tocco: seleziona (niente tastiera)
        inp.onfocus = () => { if (sel !== i) seleziona(i); };
        inp.oninput = () => {
          const x = leggiCampo(inp.value); inp.classList.toggle('err', Number.isNaN(x) || (k === 't' && x === null));
          if (k === 't') r.t = x === null ? NaN : x; else r.v[k] = x;
          if (aggiornaChiavi() && !play) vaiA(sel >= 0 ? righe[sel].t : tCorr);
        };
        inp.onchange = () => { if (k === 't' && Number.isFinite(r.t)) { ordina(); disegnaCopione(); evidenzia(); } };
        d.appendChild(inp);
      }
      const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Elimina questa divisione';
      x.onclick = () => {
        if (righe.length <= 2) { elErr.textContent = 'servono almeno 2 divisioni'; return; }
        righe.splice(i, 1); sel = -1; disegnaCopione(); aggiornaChiavi(); evidenzia(); if (!play) vaiA(Math.min(tCorr, chiavi[chiavi.length - 1].t));
      };
      d.appendChild(x); elTab.appendChild(d);
    });
    if (uiPronta) aggiornaBraccia();
  }
  function valoreRiga(n, x) {
    if (es === 'stacco' && n === 'caviglia') return Math.round(x * 2) / 2;
    if (es === 'stacco' && n === 'altezza') return Math.max(0, Math.round(x));
    return Math.abs(x - R0[n]) < 0.05 ? null : Math.round(x * 2) / 2;
  }
  document.getElementById('copQui').onclick = () => {
    const t = Math.round(tCorr * 100) / 100, gia = righe.findIndex(r => Math.abs(r.t - t) < 0.005);
    if (gia >= 0) { seleziona(gia); return; }
    const p = es === 'stacco' ? IST.A.qEff : pCorr || aTempo(t);
    righe.push({ t, v: Object.fromEntries(CH.map(n => [n, valoreRiga(n, p[n])])) });
    sel = righe.length - 1; ordina(); disegnaCopione(); aggiornaChiavi(); seleziona(sel);
  };
  document.getElementById('copFondo').onclick = () => {
    const u = righe.reduce((a, b) => (b.t > a.t ? b : a));
    righe.push({ t: Math.round((u.t + 1) * 100) / 100, v: { ...u.v } });
    sel = righe.length - 1; ordina(); disegnaCopione(); aggiornaChiavi(); seleziona(sel);
  };
  // le finestre di conferma del browser non funzionano ovunque: il pulsante chiede un secondo tocco
  function conferma(b, domanda, fai) {
    let t = 0; const testo0 = b.textContent;
    b.onclick = () => { if (t) { clearTimeout(t); t = 0; b.textContent = testo0; b.classList.remove('sicuro'); fai(); return; }
      b.textContent = domanda; b.classList.add('sicuro'); t = setTimeout(() => { t = 0; b.textContent = testo0; b.classList.remove('sicuro'); }, 5000); };
  }
  conferma(document.getElementById('copReset'), 'Le modifiche si perdono: tocca ancora', () => { usaRighe(daArray(ESER[es].DEF), ESER_INTERP[es]); });
  elCop.oninput = () => {      // testo → divisioni
    try {
      const nuove = elCop.value.trim().split('\n').filter(r => r.trim()).map((r, i) => {
        const c = r.split('|').map(x => x.trim());
        if (c.length !== CH.length + 1) throw `riga ${i + 1}: servono ${CH.length + 1} colonne`;
        return [leggiCampo(c[0]), ...c.slice(1).map(leggiCampo)];
      });
      righe = daArray(nuove); sel = -1; disegnaCopione();
      if (aggiornaChiavi() && !play) vaiA(Math.min(tCorr, chiavi[chiavi.length - 1].t));
    } catch (e) { elErr.textContent = e; }
  };
  const liscio = x => x * x * (3 - 2 * x);
  function aTempo(t) {
    let i = 0; while (i < chiavi.length - 2 && t > chiavi[i + 1].t) i++;
    const a = chiavi[i], b = chiavi[i + 1];
    const x = liscio(clamp((t - a.t) / Math.max(b.t - a.t, 1e-6), 0, 1)), p = { t };
    if (tipoPasso === 'continua' && es === 'squat') { const T = chiavi.map(k => k.t); CH.forEach(n => p[n] = pchip(T, chiavi.map(k => k[n]), t)); }
    else CH.forEach(n => {
      if (es === 'stacco' && n === 'altezza') {
        const aa = Number.isFinite(a[n]) ? a[n] : null, bb = Number.isFinite(b[n]) ? b[n] : null;
        p[n] = aa === null && bb === null ? null : aa === null ? bb : bb === null ? aa : aa + (bb - aa) * x;
      } else p[n] = a[n] + (b[n] - a[n]) * x;
    });
    return p;
  }

  // ----- cursori -----
  const NOMI = { caviglia: 'Caviglia (tibia in avanti)', ginocchio: 'Ginocchio (flessione)', tronco: 'Tronco (inclinazione)', braccia: 'Braccia (in avanti)', altezza: 'Altezza sbarra' };
  const elCur = document.getElementById('cursori'), cur = {};
  for (const n of [...ESER.squat.CH, 'altezza']) {
    const d = document.createElement('div'); d.className = 'cursore';
    d.dataset.es = 'stacco';
    const range = ESER.squat.RANGE[n] || ESER.stacco.RANGE[n];
    d.innerHTML = `<label>${NOMI[n]}<b></b></label><input type="range" min="${range[0]}" max="${range[1]}" step="${n === 'altezza' ? 1 : 0.5}">`;
    const descrizione = {
      caviglia: 'Inclinazione della tibia richiesta dal copione. La posa effettiva può essere adattata dai vincoli della caviglia e dall’equilibrio.',
      ginocchio: 'Flessione del ginocchio richiesta nella divisione selezionata del copione. I vincoli del modello possono modificare la posa effettiva.',
      tronco: 'Inclinazione del tronco richiesta dal copione. Nello stacco il riferimento è la linea anche–T1; l’assetto di partenza può essere calcolato con il valore terra.',
      braccia: 'Posizione delle braccia senza bilanciere. Con la sbarra la presa determina la posizione delle mani e questo comando viene ignorato.',
      altezza: 'Quota della sbarra in millimetri sopra il terreno. Vuoto = quota calcolata come prima; 0 o terra = sbarra a terra.'
    };
    d.querySelector('label').appendChild(pulsanteInfo(NOMI[n], descrizione[n]));
    cur[n] = d; elCur.appendChild(d);
    d.querySelector('input').oninput = () => {
      inPlay(false);
      if (sel >= 0) {      // modifica la divisione selezionata
        const v = parseFloat(d.querySelector('input').value); righe[sel].v[n] = valoreRiga(n, v);
        const f = elTab.querySelectorAll('.cr:not(.int)')[sel].querySelector(`input[data-k="${n}"]`); if (f) { f.value = num(righe[sel].v[n]); f.classList.remove('err'); }
        aggiornaChiavi();
      }
      posaDaCursori();
    };
  }
  function aggiornaBraccia() {      // con il bilanciere le braccia seguono la sbarra: colonna e cursore non contano
    if (es !== 'squat') return;
    const vis = modo === 'A' ? ['A'] : modo === 'B' ? ['B'] : ['A', 'B'];
    const ign = vis.every(k => cfg[k].bilanciere !== 'nessuno');
    cur.braccia.classList.toggle('muto', ign);
    cur.braccia.querySelector('label').firstChild.textContent = NOMI.braccia + (ign ? ' · ignorato con il bilanciere' : '');
    elTab.querySelectorAll('.cr').forEach(r => { const c = r.children[4]; if (c) c.style.opacity = ign ? .4 : ''; });
  }
  disegnaCopione(); aggiornaChiavi();
  document.getElementById('avvisiSw').onclick = () => { UI.avvisi = UI.avvisi === false; salvaUI(); aggiornaMisure(); };
  let pCorr = null;
  function scriviCursori(p) { for (const n of CH) { const v = Number.isFinite(p[n]) ? p[n] : null; cur[n].querySelector('input').value = v === null ? '' : v; cur[n].querySelector('b').textContent = v === null ? 'auto' : v.toFixed(n === 'altezza' ? 0 : 1) + (UNITA[n] || '°'); } }
  const effettiva = p => es === 'stacco' ? (modo === 'B' ? IST.B : IST.A).qEff : p;      // nello stacco una parte della posa la calcola il modello
  function posaDaCursori() { const p = { t: tCorr, _manuale: true }; for (const n of CH) p[n] = parseFloat(cur[n].querySelector('input').value); posaTutto(p); scriviCursori(effettiva(p)); }
  // equilibrio: il baricentro (corpo + bilanciere) resta sul punto scelto del piede.
  // La correzione si divide tra bacino, tronco, caviglia e braccia nelle percentuali scelte; chi arriva al limite si ferma e il resto lo fanno gli altri.
  const PASSO = { spost: 10, tronco: 2, caviglia: 2, braccia: 5 };
  const LIMG = { spost: [-400, 400], tronco: [-10, 80], caviglia: [-10, 50], braccia: [-20, 180] };
  // ----- stacco: la caviglia può venire dal copione oppure dall'equilibrio -----
  function cavigliaCopione(c, t) {
    if (c.cavigliaStacco === 'equilibrio' || !chiavi.length) return null;
    let i = 0; while (i < chiavi.length - 2 && t > chiavi[i + 1].t) i++;
    const a = chiavi[i].caviglia, b = chiavi[i + 1].caviglia;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a === TERRA || b === TERRA) return null; // auto in almeno uno dei due estremi
    return a + (b - a) * liscio(clamp((t - chiavi[i].t) / Math.max(chiavi[i + 1].t - chiavi[i].t, 1e-6), 0, 1));
  }
  function cavigliaObiettivo(c, t) {
    if (c.cavigliaStacco === 'equilibrio' || !chiavi.length) return null;
    let i = 0; while (i < chiavi.length - 2 && t > chiavi[i + 1].t) i++;
    const a = chiavi[i].caviglia, b = chiavi[i + 1].caviglia;
    const fa = Number.isFinite(a) && a !== TERRA, fb = Number.isFinite(b) && b !== TERRA;
    if (fa && fb) return a + (b - a) * liscio(clamp((t - chiavi[i].t) / Math.max(chiavi[i + 1].t - chiavi[i].t, 1e-6), 0, 1));
    if (fb) return b;
    if (fa) return a;
    return null;
  }
  function equilibraStacco(ist, c, gin, tronco, cavForzata = null) {
    // Le prove e i risultati in cache devono dare la stessa soluzione a parità di ginocchio e tronco.
    dimentica(ist, true);
    const val = cav => { ist._rapido = true; posa({ caviglia: cav, ginocchio: gin, tronco, braccia: 0, _autoCaviglia: !Number.isFinite(cavForzata) }, ist, c); ist._rapido = false; const b = baricentro(ist, c); return { b, e: b.G.z - (b.zT + c.puntoPiede / 100 * (b.zP - b.zT)) }; };
    if (Number.isFinite(cavForzata)) { const r = val(cavForzata); return { cav: cavForzata, b: r.b, e: r.e, y: ist._barra.y }; }
    let x0 = ist._cav ?? 10, r0 = val(x0), x1 = x0 - r0.e / 12, r1 = r0;
    if (Math.abs(r0.e) > 0.3) { r1 = val(x1);
      for (let it = 0; it < 12 && Math.abs(r1.e) > 0.3; it++) { let x2 = Math.abs(r1.e - r0.e) > 1e-6 ? x1 - r1.e * (x1 - x0) / (r1.e - r0.e) : x1 + 0.5; x2 = clamp(x2, x1 - 8, x1 + 8); x0 = x1; r0 = r1; x1 = clamp(x2, -25, 45); r1 = val(x1); }
    } else x1 = x0;
    if (Math.abs(r1.e) > 1) {      // riserva: scansione della caviglia e bisezione
      let a = -20, ra = val(a), b = a, rb = ra; while (b < 45) { b += 5; rb = val(b); if (ra.e * rb.e <= 0) break; a = b; ra = rb; }
      if (ra.e * rb.e <= 0) { for (let it = 0; it < 14; it++) { x1 = (a + b) / 2; r1 = val(x1); if (Math.abs(r1.e) < 0.3) break; if (ra.e * r1.e <= 0) b = x1; else { a = x1; ra = r1; } } } else r1 = val(x1);
    }
    ist._cav = x1; return { cav: x1, b: r1.b, e: r1.e, y: ist._barra.y };
  }
  // inclinazione del tronco che mette le mani sulla sbarra ferma a terra, con quel ginocchio
  function troncoTerra(ist, c, gin, cavForzata = null) {
    const { preset, ...r } = c, ch = JSON.stringify([gin, cavForzata, r], (k, v) => k[0] === '_' ? undefined : v); ist._tt = ist._tt || {};
    if (ist._tt[ch] !== undefined) return ist._tt[ch];
    const yT = altezzaTerra(c), f = t => equilibraStacco(ist, c, gin, t, cavForzata).y - yT;
    // si parte col tronco alto e si scende finché le mani arrivano alla sbarra, poi si affina tra gli ultimi due valori
    let a = 10, fa = f(a), b = a, fb = fa;
    while (fb > 0 && b < 95) { a = b; fa = fb; b += 7; fb = f(b); }
    let t = b;
    if (fa > 0 && fb <= 0) for (let it = 0; it < 24; it++) { t = it % 3 === 2 ? (a + b) / 2 : a + (b - a) * fa / (fa - fb); const ft = f(t); if (Math.abs(ft) < 0.3) break; if (ft > 0) { a = t; fa = ft; } else { b = t; fb = ft; } }
    if (Object.keys(ist._tt).length > 60) ist._tt = {};
    return (ist._tt[ch] = t);
  }
  // partenza ricavata: sbarra a terra, braccia tese, peso sul punto del piede. Manca una condizione (le pose possibili sono infinite):
  // con schiena e scapole come in piedi la dà l'inclinazione del braccio; poi, cambiando le curve, resta uguale ciò che dice c.regola
  const NEUTRO = { retro: 0, dorso: 0, scapole: 0 };
  function partenza(ist, c) {
    const { preset, ...r } = c, ch = JSON.stringify(r, (k, v) => k[0] === '_' ? undefined : v); ist._pt = ist._pt || {};
    if (ist._pt[ch]) return ist._pt[ch];
    const cavForzata = c.cavigliaStacco === 'equilibrio' ? null : cavigliaCopione(c, 0);
    // Con una caviglia numerica la sbarra a terra è la condizione primaria della partenza.
    // Si conserva l'assetto naturale della partenza automatica; l'adattamento della
    // caviglia avviene poi nella posa della sbarra, che può scorrere in avanti.
    if (Number.isFinite(cavForzata)) {
      const auto = partenza(ist, { ...c, cavigliaStacco: 'equilibrio' });
      const g = auto.g < 30 ? 75 : auto.g, t = auto.t < 30 ? 69 : auto.t;
      equilibraStacco(ist, c, g, t, cavForzata);
      const m = ist.misure, q = { g, t, e: m.braccio_vert - c.inclBraccio, ok: Math.abs(m.braccio_vert - c.inclBraccio) < 0.5 };
      q.m = { anche: m.anche_altezza, tronco: q.t, linea: m.esc.tronco, anca: m.dx.anca_bacino, ginocchio: m.dx.ginocchio, caviglia: m.dx.caviglia, leva: m.leva_anca };
      return (ist._pt[ch] = q);
    }
    const neutro = !c.retro && !c.dorso && !c.scapole, base = neutro || c.regola === 'braccio' ? null : partenza(ist, { ...c, ...NEUTRO, regola: 'braccio' });
    const f = g => { const t = troncoTerra(ist, c, g, cavForzata); equilibraStacco(ist, c, g, t, cavForzata); return { g, t, e: !base ? ist.misure.braccio_vert - c.inclBraccio : c.regola === 'tronco' ? (t - base.t) / 2 : 0 }; };
    let a = f(base ? base.g : 75), q = a;
    if (Math.abs(a.e) > 0.05) {
      let b = f(clamp(a.g + clamp(a.e * 2.4, -25, 25) + 0.01, 10, 125)); q = b;
      for (let it = 0; it < 9 && Math.abs(q.e) > 0.05; it++) { const d = b.e - a.e; const g = clamp(Math.abs(d) > 1e-6 ? b.g - b.e * (b.g - a.g) / d : b.g + 2, Math.max(10, b.g - 25), Math.min(125, b.g + 25)); q = f(g); a = b; b = q; }
    }
    q.ok = Math.abs(q.e) < 0.5;
    const m = ist.misure; q.m = { anche: m.anche_altezza, tronco: q.t, linea: m.esc.tronco, anca: m.dx.anca_bacino, ginocchio: m.dx.ginocchio, caviglia: m.dx.caviglia, leva: m.leva_anca };
    if (Object.keys(ist._pt).length > 120) ist._pt = {};
    return (ist._pt[ch] = q);
  }
  // quanto contribuisce ogni curva da sola e quanto tutte insieme, rispetto a schiena e scapole come in piedi
  const COL = [['anche', 'Anche', ' mm'], ['tronco', 'Tronco', '°'], ['anca', 'Anca', '°'], ['ginocchio', 'Gin.', '°'], ['caviglia', 'Tibia', '°'], ['leva', 'Leva', ' mm']];
  function contributi(c) {
    const i = PROVA, z = partenza(i, { ...c, ...NEUTRO }), q = curve(c), solo = { ...c, influenza: 'separate', ...NEUTRO };
    const d = o => { const r = partenza(i, o); return { ok: r.ok, ...Object.fromEntries(COL.map(([k]) => [k, r.m[k] - z.m[k]])) }; };
    return { base: z.m, righe: [[`Lombare ${q.lombare.toFixed(0)}°`, d({ ...solo, retro: q.lombare })], [`Dorsale ${q.dorsale.toFixed(0)}°`, d({ ...solo, dorso: q.dorsale })], [`Scapole ${c.scapole}°`, d({ ...solo, scapole: c.scapole })], ['Insieme', d(c)]] };
  }
  function troncoCompensaStacco(ist, c, gin, cav, iniziale) {
    const errore = t => equilibraStacco(ist, c, gin, t, cav).e;
    let a = -10, fa = errore(a), b = a, fb = fa, trovato = false, best = { t: a, e: Math.abs(fa) };
    for (let t = -5; t <= 95; t += 5) { const ft = errore(t); if (Math.abs(ft) < best.e) best = { t, e: Math.abs(ft) }; if (fa * ft <= 0) { b = t; fb = ft; trovato = true; break; } a = t; fa = ft; }
    if (!trovato) return best.t;
    let t = clamp(iniziale, a, b);
    for (let it = 0; it < 18; it++) {
      t = (a + b) / 2; const ft = errore(t);
      if (Math.abs(ft) < 0.3) break;
      if (fa * ft <= 0) { b = t; fb = ft; } else { a = t; fa = ft; }
    }
    return t;
  }
  // Con la caviglia imposta, il tronco da solo può non chiudere la presa.
  // Si prova anche il ginocchio del modello, senza introdurre nuovi limiti:
  // 0–150° è l'intervallo già usato dal cursore del copione.
  function compensaStacco(ist, c, gin0, cav, tr0) {
    const candidati = c.guidaStacco === 'caviglia'
      // La ricerca completa a ogni grado moltiplicava il costo per fotogramma
      // e poteva bloccare il browser. Il cursore usa già 0–150°: una griglia
      // di 5° trova il bacino della soluzione senza cambiare l'intervallo;
      // il tronco viene poi rifinito dalla bisezione sottostante.
      ? Array.from({ length: 31 }, (_, i) => i * 5)
      : [0, -10, 10, -20, 20, -30, 30, -40, 40, -60, 60, -80, 80].map(d => clamp(gin0 + d, 0, 150));
    let best = null;
    for (const gin of [...new Set(candidati)]) {
      const tr = troncoCompensaStacco(ist, c, gin, cav, tr0);
      const prove = c._vincolaTerra ? [tr - 20, tr - 10, tr, tr + 10, tr + 20] : [tr];
      for (const tt of prove) {
        const r = equilibraStacco(ist, c, gin, tt, cav);
        const presa = Math.max(Math.abs(ist.misure.dx?.presa || 0), Math.abs(ist.misure.sx?.presa || 0));
        const score = presa * (c._vincolaTerra ? 100 : 10) + Math.abs(r.e) * (c._vincolaTerra ? 0.2 : 2) + Math.abs(gin - gin0) * 0.05 + Math.abs(tt - tr) * 0.02;
        if (!best || score < best.score) best = { gin, tr: tt, score };
      }
    }
    return best || { gin: gin0, tr: tr0 };
  }
  let tContr = 0, cContr = '';
  function disegnaContributiSe() { const c = JSON.stringify(cfg[modo === 'B' ? 'B' : 'A']); if (c !== cContr) { cContr = c; disegnaContributi(); } }
  function disegnaContributi() {      // si aggiorna quando i cursori si fermano
    clearTimeout(tContr); tContr = setTimeout(() => {
      if (es !== 'stacco') return;
      const el = document.getElementById('contributi'); if (!el) return;
      const c = cfg[modo === 'B' ? 'B' : 'A'], r = contributi(c), n = v => { const x = Math.round(v); return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x); };
      el.innerHTML = `<tr><td>Partenza</td>${COL.map(k => `<td>${k[1]}${k[2]}</td>`).join('')}</tr><tr class="base"><td>Come in piedi</td>${COL.map(k => `<td>${Math.round(r.base[k[0]])}</td>`).join('')}</tr>` +
        r.righe.map(([t, d], j) => `<tr${j === 3 ? ' class="tot"' : ''}><td>${t}</td>${COL.map(k => `<td>${d.ok ? n(d[k[0]]) : '–'}</td>`).join('')}</tr>`).join('');
    }, 120);
  }
  // interpolazione monotona (Fritsch–Carlson): nessuna fermata nelle divisioni intermedie e nessuna oscillazione
  function pchip(T, Y, t) {
    const n = T.length; if (t <= T[0]) return Y[0]; if (t >= T[n - 1]) return Y[n - 1];
    const h = [], d = []; for (let i = 0; i < n - 1; i++) { h.push(Math.max(1e-6, T[i + 1] - T[i])); d.push((Y[i + 1] - Y[i]) / h[i]); }
    const m = i => i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
    let i = 0; while (t > T[i + 1]) i++;
    const x = (t - T[i]) / h[i], x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * Y[i] + (x3 - 2 * x2 + x) * h[i] * m(i) + (3 * x2 - 2 * x3) * Y[i + 1] + (x3 - x2) * h[i] * m(i + 1);
  }
  function aFermate(T, Y, t) { let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; return Y[i] + (Y[i + 1] - Y[i]) * liscio(clamp((t - T[i]) / Math.max(T[i + 1] - T[i], 1e-6), 0, 1)); }
  const PROVA = { nome: 'A', SEG: new Proxy({}, { get: (o, k) => (o[k] = o[k] || { matrix: new M4() }) }), misure: {}, posti: {} };
  // Nuovo risolutore ridotto dello stacco: la quota della sbarra è il comando
  // principale; ginocchio e tronco sono incognite derivate. La presa resta una
  // condizione rigida e il parametro stile definisce solo la relazione tra le
  // due incognite, non un limite anatomico.
  function risolviStaccoFotogramma(p, ist, c) {
    if (!Number.isFinite(p.altezza) || p._risolutore) return posaStacco(p, ist, c);
    if (p.altezza <= 1) return posaStacco({ ...p, _risolutore: true }, ist, c);
    const stile = clamp(Number.isFinite(c.stileStacco) ? c.stileStacco : 0.5, 0, 1);
    const cavImpostata = Number.isFinite(p.caviglia) && p.caviglia !== TERRA;
    const auto = partenza(ist, c);
    let g = clamp(Number.isFinite(p.ginocchio) && p.ginocchio !== TERRA ? p.ginocchio : auto.g, 0, 150);
    let tr = clamp(Number.isFinite(p.tronco) && p.tronco !== TERRA ? p.tronco : auto.t, -10, 95);
    const cEval = cavImpostata ? { ...c, cavigliaStacco: 'copione' } : c;
    const residui = (gg, tt) => {
      // Ogni valutazione del risolutore statico deve partire dallo stesso
      // stato. Le prove precedenti lasciavano in cache orientamento delle
      // scapole, ricerca della presa e catena chiusa della gamba: il risultato
      // dipendeva così dall'ordine in cui Newton visitava i candidati.
      dimentica(ist);
      ist._staccoZ = { chiave: '', z: null };
      ist._pt = {}; ist._tt = {}; ist._terraSoluzione = {};
      const rapido = ist._rapido; ist._rapido = true;
      posaStacco({ ...p, t: undefined, caviglia: cavImpostata ? p.caviglia : null, ginocchio: gg, tronco: tt, _risolutore: true }, ist, cEval);
      ist._rapido = rapido;
      const pd = Number.isFinite(ist.misure.dx?.presa) ? Math.abs(ist.misure.dx.presa) : Infinity;
      const ps = Number.isFinite(ist.misure.sx?.presa) ? Math.abs(ist.misure.sx.presa) : Infinity;
      const presa = Math.max(pd, ps);
      const quota = altezzaTerra(c) + p.altezza;
      const segno = (Number.isFinite(ist.misure.dx?.presa) ? ist.misure.dx.presa : 0) + (Number.isFinite(ist.misure.sx?.presa) ? ist.misure.sx.presa : 0);
      return { y: ist._barra?.y ?? NaN, eP: presa, eS: segno / 2, eStile: tt - (auto.t + (-0.7 + 0.4 * stile) * (gg - auto.g)) };
    };
    // Un solo grado di libertà alla volta: per ogni ginocchio si chiude la
    // presa con una bisezione del tronco. Si conservano solo candidati in cui
    // entrambe le mani sono chiuse; lo stile sceglie tra questi candidati.
    let best = null;
    const centro = clamp(auto.g + (0.5 - stile) * 20, 0, 150);
    for (const gg of [...new Set([-30, -10, -2, 0, 5, 15, 30].map(d => clamp(centro + d, 0, 150)))]) {
      let ta = -10, ra = residui(gg, ta), tb = ta, rb = ra;
      for (let tt = 5; tt <= 95; tt += 5) {
        const rt = residui(gg, tt);
        if (Math.abs(rt.eS) < Math.abs(rb.eS)) { tb = tt; rb = rt; }
        if (ra.eS * rt.eS <= 0) { tb = tt; rb = rt; break; }
        ta = tt; ra = rt;
      }
      if (ra.eS * rb.eS <= 0) for (let it = 0; it < 10; it++) {
        const tm = (ta + tb) / 2, rm = residui(gg, tm);
        if (Math.abs(rm.eS) < 0.01) { tb = tm; rb = rm; break; }
        if (ra.eS * rm.eS <= 0) { tb = tm; rb = rm; } else { ta = tm; ra = rm; }
      }
      const score = rb.eP * 100 + Math.abs(rb.eStile) * 0.02;
      if (!best || score < best.score) best = { g: gg, tr: tb, r: rb, score };
    }
    if (best) { g = best.g; tr = best.tr; r = best.r; }
    else r = residui(g, tr);
    return posaStacco({ ...p, t: undefined, caviglia: cavImpostata ? p.caviglia : null, ginocchio: g, tronco: tr, _risolutore: true }, ist, cEval);
  }
  function posaStacco(p, ist, c) {
    aggiornaVolumi(ist, c); riferimento(c);
    const chiaveStacco = JSON.stringify({ ...c, preset: undefined });
    if (!ist._staccoZ || ist._staccoZ.chiave !== chiaveStacco) ist._staccoZ = { chiave: chiaveStacco, z: null };
    const regolaGuida = c.guidaStacco === 'caviglia' ? 'copioneTronco' : c.guidaStacco === 'ginocchio' ? 'equilibrio' : c.guidaStacco === 'tronco' ? 'copione' : c.cavigliaStacco;
    const cGuida = regolaGuida === c.cavigliaStacco ? c : { ...c, cavigliaStacco: regolaGuida };
    const cavObiettivo = regolaGuida === 'equilibrio' ? null : p._manuale && Number.isFinite(p.caviglia) ? p.caviglia : (p.t !== undefined ? cavigliaObiettivo(cGuida, p.t) : Number.isFinite(p.caviglia) ? p.caviglia : null);
    let gin = p.ginocchio, tr = p.tronco;
    const primoNumero = chiavi.find(k => (Number.isFinite(k.ginocchio) && k.ginocchio !== TERRA) || (Number.isFinite(k.tronco) && k.tronco !== TERRA));
    // La sbarra resta vincolata al pavimento fino al primo punto numerico del
    // copione. Anticipare il distacco rispetto a quel punto faceva cambiare
    // gli angoli mentre la sbarra era ancora a terra e produceva salti iniziali.
    const inizioSollevamento = primoNumero ? primoNumero.t : Infinity;
    const partenzaTerra = (p._manuale && Number.isFinite(p.altezza) && p.altezza <= 1) || (p.t !== undefined && (!primoNumero || p.t <= inizioSollevamento + 1e-6));
    const ultima = chiavi[chiavi.length - 1];
    const ritornoTerra = p.t !== undefined && ultima && ultima.ginocchio === TERRA && ultima.tronco === TERRA && p.t >= ultima.t - 1e-6;
    const inFaseSollevata = p.t !== undefined && primoNumero && p.t >= inizioSollevamento - 1e-6;
    const liftBlend = primoNumero && p.t !== undefined ? clamp((p.t - inizioSollevamento) / 1.2, 0, 1) : 0;
    let zIniziale;
    if (p.t !== undefined && c.bilanciere === 'terra') {
      // Ricostruisce la partenza in modo indipendente dal fotogramma precedente.
      // La sbarra può poi mantenere questa coordinata sagittale durante il lift.
      const c0 = { ...c, cavigliaStacco: 'equilibrio', _vincolaTerra: true, ...(Number.isFinite(p.altezza) ? { _altezzaBarra: Math.max(0, p.altezza) } : {}) }, p0 = partenza(ist, c0);
      const cav0 = c0.cavigliaStacco === 'equilibrio' ? null : cavigliaCopione(c0, 0);
      equilibraStacco(ist, c0, p0.g, p0.t, cav0);
      zIniziale = ist._barra?.z;
    }
    // Durante la posa iniziale la quota è determinata dal contatto col
    // pavimento; il valore interpolato del copione entra solo dopo il distacco.
    const altezzaBarra = Number.isFinite(p.altezza) && (!partenzaTerra || p._risolutore) ? Math.max(0, p.altezza) : null;
    const aTerra = altezzaBarra !== null && altezzaBarra <= 1;
    const zFissa = Number.isFinite(ist._staccoZ.z) ? ist._staccoZ.z : zIniziale;
    const cPosa = { ...c, ...(altezzaBarra !== null ? { _altezzaBarra: altezzaBarra } : {}), ...((partenzaTerra || ritornoTerra) && (altezzaBarra === null || aTerra) ? { _vincolaTerra: true } : {}), ...(inFaseSollevata && !ritornoTerra && altezzaBarra === null ? { _forzaSollevamento: true, _liftBlend: liftBlend } : {}), ...(Number.isFinite(zFissa) && !ritornoTerra ? { _barraZFissa: zFissa } : {}) };
    let cav = cavObiettivo;
    if (p.t !== undefined) {
      const T = chiavi.map(k => k.t);
      const G = chiavi.map(k => k.ginocchio === TERRA ? partenza(ist, cGuida).g : k.ginocchio);
      const Y = chiavi.map((k, i) => k.tronco === TERRA ? (k.ginocchio === TERRA ? partenza(ist, cGuida).t : troncoTerra(ist, cGuida, G[i], Number.isFinite(k.caviglia) && regolaGuida !== 'equilibrio' ? k.caviglia : null)) : k.tronco);
      const passa = tipoPasso === 'continua' ? pchip : aFermate; gin = passa(T, G, p.t); tr = passa(T, Y, p.t);
    } else { if (gin === TERRA) gin = partenza(ist, cGuida).g; if (tr === TERRA) tr = troncoTerra(ist, cGuida, gin, cav); }
    // Prima del distacco la sbarra è ancora a terra: non si interpolano gli
    // angoli verso la riga successiva, altrimenti le mani si staccano dalla presa.
    const angoliAutomatici = p.ginocchio === TERRA || p.tronco === TERRA || !Number.isFinite(p.ginocchio) || !Number.isFinite(p.tronco);
    if ((partenzaTerra || ritornoTerra) && angoliAutomatici && !p._manuale && (altezzaBarra === null || aTerra)) {
      const pt = partenza(ist, cGuida); gin = pt.g; tr = pt.t;
    }
    if (Number.isFinite(cavObiettivo) && !p._manuale && p.t !== undefined && liftBlend < 1) {
      const auto = equilibraStacco(ist, cPosa, gin, tr, null).cav;
      cav = auto + liftBlend * (cavObiettivo - auto);
    }
    if (Number.isFinite(cav) && regolaGuida === 'copioneTronco') {
      const q = compensaStacco(ist, cPosa, gin, cav, tr); gin = q.gin; tr = q.tr;
    }
    if ((partenzaTerra || ritornoTerra || aTerra) && angoliAutomatici && (altezzaBarra === null || aTerra)) {
      // La compensazione dell'equilibrio può aver cambiato il tronco: si
      // richiude ora la catena rigida sulla sbarra a terra, senza i flag che
      // fissano già quota o traiettoria durante la ricerca.
      const cContatto = { ...cPosa }; delete cContatto._vincolaTerra; delete cContatto._barraZFissa; delete cContatto._altezzaBarra;
      const chiaveTerra = JSON.stringify([regolaGuida, c.cavigliaStacco, cav, c.inclBraccio, c.puntoPiede, c.regola, c.retro, c.dorso, c.scapole]);
      const salvata = ist._terraSoluzione?.[chiaveTerra];
      if (salvata) { gin = salvata.gin; tr = salvata.tr; }
      else {
        let migliore = { gin, tr, errore: Infinity };
        const candidati = [...new Set([0, 15, 30, 45, 60, 90, 120, 150, gin - 10, gin, gin + 10].map(v => clamp(v, 0, 150)))];
        for (const gg of candidati) {
          ist._tt = {};
          const tt = troncoTerra(ist, cContatto, gg, cav);
          equilibraStacco(ist, cPosa, gg, tt, cav);
          const errore = Math.max(Math.abs(ist.misure.dx?.presa || 0), Math.abs(ist.misure.sx?.presa || 0));
          if (errore < migliore.errore) migliore = { gin: gg, tr: tt, errore };
        }
        ist._terraSoluzione = ist._terraSoluzione || {};
        ist._terraSoluzione[chiaveTerra] = { gin: migliore.gin, tr: migliore.tr };
        gin = migliore.gin; tr = migliore.tr;
      }
    }
    // Con una quota esplicita ginocchio e tronco sono comandi del copione:
    // non si esegue più la griglia locale che li deformava e rallentava ogni
    // fotogramma. La compatibilità della presa resta una misura/avviso.
    if (altezzaBarra !== null && !cPosa._altezzaRicerca && !p._risolutore) {
      // La quota è un vincolo; si cerca solo intorno agli angoli già risolti.
      // Una griglia completa qui era troppo costosa e poteva terminare il browser.
      let best = { gin, tr, score: Infinity };
      const prova = (gg, tt) => {
        const cc = { ...cPosa, _altezzaRicerca: true }, rr = equilibraStacco(ist, cc, gg, tt, cav);
        const presa = Math.max(Math.abs(ist.misure.dx?.presa || 0), Math.abs(ist.misure.sx?.presa || 0));
        const score = presa + 0.01 * Math.abs(gg - gin) + 0.01 * Math.abs(tt - tr);
        if (score < best.score) best = { gin: gg, tr: tt, score };
      };
      // Ricerca locale breve: la posa di partenza del copione è già il punto
      // migliore; si fanno solo due passaggi di rifinitura, senza griglie.
      const passi = partenzaTerra || ritornoTerra ? [12, 3] : [12];
      for (const passo of passi) {
        const baseG = best.gin, baseT = best.tr;
        for (const dg of [-passo, 0, passo]) for (const dt of [-passo, 0, passo])
          prova(clamp(baseG + dg, 0, 150), clamp(baseT + dt, -10, 95));
      }
      gin = best.gin; tr = best.tr;
    }
    let r = equilibraStacco(ist, cPosa, gin, tr, cav); const yT = altezzaTerra(c); ist.misure.sottoTerra = false;
    if (!Number.isFinite(cav) && r.y < yT - 1) { tr = troncoTerra(ist, cPosa, Math.round(gin * 2) / 2); r = equilibraStacco(ist, cPosa, gin, tr); ist.misure.sottoTerra = true; }      // i dischi non entrano nel pavimento
    if (Number.isFinite(cav) && r.y < yT - 1) ist.misure.sottoTerra = true;
    ist.misure.tess = null; ist.bar = r.b; ist.corr = null; ist.qEff = { caviglia: r.cav, ginocchio: gin, tronco: tr, altezza: Number.isFinite(p.altezza) && ist._barra ? ist._barra.y - yT : null };
    ist.misure.corr_info = Number.isFinite(cav) ? { somma: 0, attivi: [], saturi: [] } : { somma: 1, attivi: ['caviglia'], saturi: [] };
    Object.assign(ist.misure, { bar_perc: r.b.perc, bar_avampiede: r.b.avampiede, bar_altezza: r.b.altezza, bar_fuori: r.b.fuori, corr_errore: Number.isFinite(cav) && regolaGuida === 'copioneTronco' ? r.e : Number.isFinite(cav) ? undefined : r.e });
    if (partenzaTerra || ritornoTerra || !Number.isFinite(ist._staccoZ.z)) ist._staccoZ.z = ist._barra.z;
    disegnaBaricentro(ist, c, r.b, r.b.zT + c.puntoPiede / 100 * (r.b.zP - r.b.zT));
  }
  function posaModello(p, ist, c) {
    // Ogni fotogramma parte dallo stesso stato, anche dopo copia o salti del tempo.
    dimentica(ist, true);
    if (c.bilanciere === 'terra') return c.motoreStacco === 'risolutore' ? risolviStaccoFotogramma(p, ist, c) : posaStacco(p, ist, c);
    aggiornaVolumi(ist, c);
    const W = { spost: c.wBacino, tronco: c.wTronco, caviglia: c.wCaviglia, braccia: c.wBraccia };
    const somma = Object.values(W).reduce((a, b) => a + b, 0);
    let phiRetro;      // flessione d'anca prima dei compensi dell'equilibrio, fissa per questo fotogramma
    const valuta = d => {
      const q = { ...p, _phiRetro: phiRetro, spost: clamp(d.spost, ...LIMG.spost) };
      for (const k of ['tronco', 'caviglia', 'braccia']) q[k] = clamp(p[k] + d[k], ...LIMG[k]);
      // posaT può raddrizzare il tronco (addome contro le cosce) a ogni valutazione, con la flessione d'anca di quel momento
      ist._rapido = true; const qq = posaT(q, ist, c); ist._rapido = false; return { b: baricentro(ist, c), q: qq, qv: q };
    };
    const zero = { spost: 0, tronco: 0, caviglia: 0, braccia: 0 };
    ist._limT = null;      // limiti dei tessuti ricalcolati per questo fotogramma
    let r = valuta(zero), target = null, corr = null;
    // Vicino all'estensione la catena può richiedere un affinamento prima di fissare phi0.
    // Tolleranza numerica, non un limite articolare; nessun dato del fotogramma precedente.
    for (let it = 0; it < 3; it++) {
      const prima = ist.misure.phi0; r = valuta(zero);
      if (Math.abs(ist.misure.phi0 - prima) < 1e-4) break;
    }
    phiRetro = ist.misure.phi0;
    if (c.equilibrio === 'vincolato' && somma > 0) {
      target = r.b.zT + c.puntoPiede / 100 * (r.b.zP - r.b.zT);
      // Sensibilità ricalcolate dalla posa corrente: nessuna dipendenza da regole o fotogrammi precedenti.
      const dir = {}, r0 = r;
      for (const k of Object.keys(W)) {
        dir[k] = 0; if (!W[k]) continue;
        const h = PASSO[k] * Math.sign(target - r.b.G.z || 1);     // sensibilità nella direzione che serve (dall'altra parte può esserci un limite)
        const gk = (valuta({ ...zero, [k]: h }).b.G.z - r.b.G.z) / h;
        if (Math.abs(gk * PASSO[k]) > 1) dir[k] = W[k] / somma / gk;     // un compenso che non sposta il baricentro (es. bloccato da un limite) cede la sua quota
      }
      r = r0;
      const dDi = lam => Object.fromEntries(Object.keys(W).map(k => [k, lam * dir[k]]));
      // se il bersaglio non si raggiunge (compensi bloccati, es. tronco fermato dai tessuti) si tiene la prova più vicina
      let best = { r, e: r.b.G.z - target };
      const err = lam => { r = valuta(dDi(lam)); const e = r.b.G.z - target; if (Math.abs(e) < Math.abs(best.e)) best = { r, e }; return e; };
      let l0 = 0, e0 = r.b.G.z - target, l1 = -e0, e1 = err(l1), it = 0;
      for (; it < 8 && Math.abs(e1) > 0.5; it++) {
        const l2 = Math.abs(e1 - e0) > 1e-6 ? l1 - e1 * (l1 - l0) / (e1 - e0) : l1 - e1;
        l0 = l1; e0 = e1; l1 = clamp(l2, -2000, 2000); e1 = err(l1);
      }
      if (Math.abs(e1) > Math.abs(best.e) + 0.5) { r = best.r; e1 = best.e; }
      corr = { spost: r.q.spost, tronco: r.q.tronco - p.tronco, caviglia: r.q.caviglia - p.caviglia, braccia: r.q.braccia - p.braccia, errore: e1 };
    }
    // posa finale con la ricerca completa della mano (durante il risolutore la mano tiene la rotazione precedente)
    // posa finale completa (mano con la ricerca completa, contatti dei tessuti ricalcolati)
    { const qv = { ...(r.qv || r.q), _phiRetro: phiRetro }, qq = posaT(qv, ist, c); r = { b: baricentro(ist, c), q: qq };
      // rispetto alla posa voluta (copione + equilibrio): quanto hanno tolto i tessuti
      if (ist.misure.tess) { ist.misure.tess.rid = { gin: Math.max(0, qv.ginocchio - qq.ginocchio), tronco: Math.max(0, qv.tronco - qq.tronco) };
        if (ist.misure.tess.rid.tronco > 0.5) ist.misure.tess.bloccoTronco = qq.tronco; } }
    ist.bar = r.b; ist.corr = corr;
    // per gli avvisi: quali compensi non hanno potuto lavorare
    const NOMI = { spost: 'bacino', tronco: 'tronco', caviglia: 'caviglia', braccia: 'braccia' };
    const info = { somma, attivi: Object.keys(W).filter(k => W[k] > 0).map(k => NOMI[k]), saturi: [] };
    if (corr) {
      if (r.q.spost <= LIMG.spost[0] + 1 || r.q.spost >= LIMG.spost[1] - 1) info.saturi.push('bacino (spostamento massimo ±40 cm)');
      for (const k of ['tronco', 'caviglia', 'braccia']) if (W[k] > 0 && (r.q[k] <= LIMG[k][0] + 0.1 || r.q[k] >= LIMG[k][1] - 0.1)) info.saturi.push(`${NOMI[k]} (arrivato a ${r.q[k].toFixed(0)}°, fine corsa ${LIMG[k][0]}…${LIMG[k][1]}°)`);
      if (W.tronco > 0 && ist.misure.tess && ist.misure.tess.rid.tronco > 0.5) info.saturi.push(`tronco (fermo a ${r.q.tronco.toFixed(0)}°: l'addome tocca le cosce)`);
      if (W.caviglia > 0 && !info.saturi.some(x => x.startsWith('caviglia')) && ist.misure.dx && limite(c, 'dorsi') !== null && ist.misure.dx.dorsi >= limite(c, 'dorsi') - 0.5) info.saturi.push(`caviglia (dorsiflessione al limite di ${limite(c, 'dorsi')}°)`);
    }
    ist.misure.corr_info = info;
    Object.assign(ist.misure, { bar_perc: r.b.perc, bar_avampiede: r.b.avampiede, bar_altezza: r.b.altezza, bar_fuori: r.b.fuori,
      corr_bacino: corr ? corr.spost : undefined, corr_tronco: corr ? corr.tronco : undefined, corr_caviglia: corr ? corr.caviglia : undefined,
      corr_braccia: corr ? corr.braccia : undefined, corr_errore: corr ? corr.errore : undefined });
    disegnaBaricentro(ist, c, r.b, target);
  }
  function posaTutto(p) {
    pCorr = p;
    posaModello(p, IST.A, cfg.A); if (es === 'stacco') disegnaContributiSe();
    if (modo !== 'A') posaModello(p, IST.B, cfg.B);
    aggiornaMisure();
  }

  // Spiegazioni dell’interfaccia: descrivono le regole esistenti, senza cambiare la cinematica.
  const AIUTO_REGOLE = {
  "sesso": "Sceglie le tabelle delle masse corporee e i riferimenti dei tessuti per uomo o donna. Le ossa dello scheletro restano le stesse.",
  "pesoKg": "Peso del corpo usato per il baricentro. Con i tessuti molli accesi modifica anche gli ingombri stimati.",
  "molli": "Attiva gli ingombri di cosce, polpacci e addome. È una funzione in sviluppo: non calcola forze né deformazioni dei tessuti.",
  "percCosce": "Sceglie cosce più piccole o più grandi a parità di peso e sesso. Il 50° percentile è il riferimento centrale delle regressioni ANSUR II usate nel modello.",
  "percAddome": "Sceglie un addome più piccolo o più grande a parità di peso e sesso, usando le regressioni ANSUR II del modello.",
  "compMolli": "Quota di sovrapposizione degli ingombri tollerata prima del blocco. È una taratura geometrica del modello, non una misura della forza di contatto.",
  "volumi": "Mostra o nasconde le superfici usate per rappresentare gli ingombri dei tessuti. Nasconderle non disattiva il loro calcolo.",
  "tessuti": "Blocca: riduce la flessione quando gli ingombri superano la compressione scelta. Segnala: mostra i contatti senza fermare il movimento. Ignora: esclude i contatti dal calcolo.",
  "bilanciere": "Sceglie il punto di appoggio della sbarra: high bar sul trapezio, low bar sotto la spina della scapola, front davanti sulle spalle. La presa si adatta alla posizione scelta.",
  "presaTipo": "Doppia prona: entrambe le mani in pronazione. Mista: nel modello la mano sinistra è supinata; le spalle compensano la differenza di posizione delle mani.",
  "caricoKg": "Massa totale della sbarra e dei dischi, usata insieme al peso corporeo per calcolare il baricentro. I kg si impostano qui: il nome del preset non è un calcolo automatico del tuo massimale.",
  "presa": "Distanza tra gli indici. Con valore zero viene usata la distanza predefinita dello stile di presa.",
  "sbarraMm": "Diametro della sbarra che le mani devono raggiungere e impugnare.",
  "protFront": "Porta avanti le clavicole nel front rack. Il valore predefinito è tarato sulle foto di riferimento di Lorenzo; non è un limite articolare ricavato dalla letteratura.",
  "compTess": "Compressione stimata dello spessore dei tessuti dove la sbarra appoggia su mani e spalle. Cambia la posizione di contatto con la sbarra.",
  "larghezza": "Distanza tra i centri dei talloni. Cambia la stance mantenendo lo scheletro e le lunghezze delle ossa.",
  "extrarot": "Rotazione delle punte verso l’esterno rispetto alla direzione frontale.",
  "tallone": "Rialzo del tallone in millimetri: il piede ruota attorno all’avampiede, simulando l’effetto geometrico di una scarpa con tacco.",
  "equilibrio": "Libero: segue il copione senza correggere il baricentro. Vincolato: usa i compensi scelti per avvicinare il baricentro di corpo e bilanciere al punto del piede indicato.",
  "puntoPiede": "Bersaglio del baricentro lungo il piede: 0% al tallone, 100% alla punta. È un riferimento geometrico del modello.",
  "wBacino": "Peso relativo dello spostamento del bacino nella correzione dell’equilibrio. Zero lo esclude. I pesi vengono normalizzati insieme agli altri compensi.",
  "wTronco": "Peso relativo dell’inclinazione del tronco nella correzione dell’equilibrio. Zero la esclude; non è una percentuale dell’angolo del tronco.",
  "wCaviglia": "Peso relativo del movimento delle ginocchia in avanti nella correzione dell’equilibrio, entro i vincoli della caviglia.",
  "wBraccia": "Peso relativo del movimento delle braccia nella correzione dell’equilibrio senza bilanciere. Con la sbarra le mani devono seguire la presa.",
  "rollback": "Regola lo scorrimento posteriore dei condili nelle tabelle del ginocchio. 0% lo elimina, 100% usa tutto lo scorrimento previsto dalle tabelle del modello.",
  "rotazione": "Regola la rotazione assiale della tibia prevista dalle tabelle del ginocchio. 100% è il riferimento implementato; 0% elimina questa componente.",
  "varoValgo": "Libero: il modello cerca l’appoggio di entrambi i condili. Bloccato: non adatta l’inclinazione frontale e mantiene l’appoggio del compartimento più vicino.",
  "guida": "Guidato sulla punta: cerca di orientare il ginocchio verso la punta. Passivo: lascia che la direzione risulti dalla catena articolare di piede e gamba.",
  "ginPunta": "Scostamento richiesto rispetto alla direzione della punta: positivo verso l’esterno, negativo verso l’interno. L’effetto resta soggetto alla chiusura della catena.",
  "astragalo": {
    "piede": "Semplificazione: l’astragalo mantiene la stessa posizione rispetto al piede. Non simula il movimento della sottoastragalica.",
    "cupola": "L’astragalo si riorienta seguendo la tibia. È la semplificazione usata nel preset Versione 4, senza risolvere la catena della sottoastragalica di Inman.",
    "inman": "Risolve la gamba con il piede in appoggio e una sottoastragalica che ruota attorno all’asse di Inman. Usa le inclinazioni dell’asse e i limiti impostati."
  },
  "stIncl": "Inclinazione dell’asse usato per la sottoastragalica. Modifica l’accoppiamento fra piede, tibia e ginocchio.",
  "stDev": "Orientamento mediale dell’asse usato per la sottoastragalica. È un parametro geometrico dell’asse, non la pronazione del piede.",
  "motoreStacco": "Risolutore per fotogramma: usa la quota della sbarra e deriva ginocchio e tronco mantenendo presa e lunghezze rigide. Compatibilità: percorso precedente.",
  "stileStacco": "Parametro continuo del nuovo risolutore: 0 distribuisce il movimento verso una partenza più squat, 1 verso una partenza più hip hinge. Non è un limite anatomico.",
  "stacco.cavigliaStacco": {
    "equilibrio": "La caviglia resta calcolata dall’equilibrio, come nella versione precedente: il baricentro viene portato verso il punto del piede impostato.",
    "copione": "La tibia segue il valore numerico del copione. La sbarra resta a filo della gamba e le braccia restano tese; il baricentro viene mostrato dove cade e viene segnalato se esce dal piede.",
    "copioneTronco": "La tibia segue il copione e il tronco si ricalcola per riportare il baricentro verso il punto del piede. Se la geometria non consente entrambe le condizioni, resta visibile l’errore residuo."
  },
  "retro": "Massima retroversione del bacino nello squat. Entra gradualmente fra le due soglie di flessione tronco–coscia; la colonna lombare compensa la rotazione.",
  "retroInizio": "Soglia di flessione tronco–coscia oltre la quale inizia la retroversione. Il modello la valuta prima delle correzioni dell’equilibrio.",
  "retroPiena": "Soglia di flessione tronco–coscia alla quale la retroversione raggiunge il massimo impostato.",
  "stacco.retro": "Flessione lombare aggiunta rispetto alla posizione in piedi, piena in partenza e ridotta verso la chiusura. Non è la percentuale del carico sollevato.",
  "stacco.retroInizio": "Sotto questa flessione tronco–coscia le curve tornano alla configurazione in piedi. Fra questa soglia e quella delle curve piene la transizione è graduale.",
  "stacco.retroPiena": "Da questa flessione tronco–coscia le curve raggiungono tutta l’ampiezza impostata per la partenza.",
  "dorso": "Flessione dorsale aggiunta rispetto alla posizione in piedi. Il modello distribuisce la curva fra i livelli dorsali.",
  "influenza": "Separate: lombare e dorsale usano valori indipendenti. Influenza leggera: una parte della variazione di una curva trascina l’altra, secondo la quota scelta.",
  "trascina": "Quota con cui una curva influenza l’altra. È un’ipotesi regolabile del modello, non una relazione misurata sul tuo corpo.",
  "scapole": "Regola abduzione e adduzione del cingolo nel modello attraverso la rotazione delle clavicole. La scapola si riadatta alle coste; l’escursione reale non è stata validata.",
  "inclBraccio": "Inclinazione del braccio usata per ricavare l’assetto di base dello stacco. Positiva significa spalla davanti alla sbarra.",
  "regola": "Decide cosa mantenere costante quando cambi schiena o scapole: inclinazione del tronco, inclinazione del braccio oppure flessione del ginocchio. Gli altri angoli si ricalcolano.",
  "limiti": "Seleziona i riferimenti articolari attivi, passivi o personalizzati. Caviglia, sottoastragalica e lassità entrano nel calcolo; gli altri superamenti sono segnalati. Fonti e limiti delle stime sono nelle Note.",
  "adatta": "Anche arretrano: cerca di rispettare il limite di dorsiflessione spostando il bacino. Solo segnalare: mostra il superamento senza questa correzione del bacino.",
  "testa": "Quota dell’inclinazione del torace compensata dal collo per rialzare la testa, entro il limite cervicale già impostato nel modello."
};
  const AIUTO_PRESET = {
  "squat": {
    "Rigido": "Confronto semplificato: rollback, rotazione della tibia e retroversione sono azzerati; l’astragalo resta col piede e i limiti articolari sono disattivati.",
    "Versione 4": "Configurazione storica della quarta versione dello squat: rollback completo, rotazione tibiale e retroversione azzerate, astragalo che segue la tibia e varo-valgo bloccato. Il numero indica una versione del modello, non un livello di difficoltà.",
    "Realistico": "Combina le componenti più articolate del modello: sottoastragalica di Inman, rollback parziale, rotazione tibiale, varo-valgo libero e retroversione. Usa i limiti passivi. Il nome non garantisce che ogni posa riproduca una persona reale."
  },
  "stacco": {
    "Curve come in piedi": "Riferimento dello stacco con flessione lombare e dorsale aggiunta pari a zero e scapole al valore neutro del modello. Serve per confrontare l’effetto delle altre configurazioni.",
    "Agonisti (70%)": "Il 70% indica il carico rispetto al massimale stimato (1RM) nello studio di Bengtsson 2022. Il preset imposta 33° di riduzione della lordosi in partenza, dalla somma dei 13° e 20° riportati nei due tratti misurati. I kg della sbarra si regolano separatamente: il modello non conosce il tuo massimale.",
    "Dorso arrotondato": "Confronto con flessione lombare 33°, dorsale 25° e scapole a 20° nel modello. Sono le impostazioni del preset per esplorare gli effetti sulle leve, non una tecnica prescritta."
  }
};
  const infoDialog = document.getElementById('infoDialog');
  function pulsanteInfo(titolo, testo, fonte = '') {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'infoBtn'; b.textContent = 'i';
    b.setAttribute('aria-label', 'Spiegazione: ' + titolo); b.setAttribute('aria-haspopup', 'dialog');
    b.onclick = () => {
      document.getElementById('infoTitolo').textContent = titolo;
      document.getElementById('infoTesto').textContent = testo;
      const a = document.getElementById('infoFonte'); a.hidden = !fonte; a.href = fonte || '#';
      infoDialog.showModal();
    };
    return b;
  }
  document.getElementById('infoChiudi').onclick = () => infoDialog.close();
  document.getElementById('infoNote').onclick = () => { infoDialog.close(); document.getElementById('biblioApri').click(); };
  infoDialog.addEventListener('click', e => { if (e.target === infoDialog) {
    const r = infoDialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) infoDialog.close();
  } });
  function aiutoRegola(r, v) {
    const t = AIUTO_REGOLE[es + '.' + r.k] || AIUTO_REGOLE[r.k];
    if (t) return typeof t === 'string' ? t : t[v];
    if (r.k.startsWith('lim_')) {
      const l = LIMITI.find(l => 'lim_' + l.k === r.k);
      return l && (l.risolve ? 'Limite personalizzato usato dal risolutore articolare.' : 'Soglia personalizzata per gli avvisi: il superamento viene segnalato senza bloccare la posa.') + ' Il valore è in gradi; per i riferimenti originali consulta la bibliografia.';
    }
  }
  // ----- regole: pannello -----
  const gradi = v => v.toFixed(0) + '°';
  const REGOLE = [
    { sez: 'Corpo e tessuti molli', id: 'corpo', ries: c => `${c.molli === 'si' ? 'tessuti sì' : 'tessuti no'} · ${c.sesso === 'm' ? 'uomo' : 'donna'} · ${c.pesoKg} kg` + (c.molli === 'si' ? ` · cosce ${c.percCosce}° · addome ${c.percAddome}°` : '') },
    { k: 'sesso', scelte: [['m', 'Uomo (masse di de Leva 1996)'], ['f', 'Donna (masse di de Leva 1996)']] },
    { k: 'pesoKg', min: 40, max: 160, step: 1, nome: 'Peso corporeo', fmt: v => v.toFixed(0) + ' kg' },
    { k: 'molli', scelte: [['no', 'Tessuti molli spenti'], ['si', 'Tessuti molli accesi (in sviluppo)']],
      nota: 'In sviluppo. Ora i tessuti sono solo ingombro: tubi rigidi che, oltre la compressione scelta, fermano il ginocchio o raddrizzano il tronco come un finecorsa. Non ci sono ancora forze di contatto, resistenza elastica, scarico del ginocchio né rimbalzo, e i volumi non si deformano. Stiamo sviluppando la versione con la resistenza elastica (forza di contatto tarata su Zelle 2007).' },
    { k: 'percCosce', se: c => c.molli === 'si', min: 1, max: 99, step: 1, nome: 'Cosce e polpacci: percentile a parità di peso (ANSUR II)', fmt: v => v.toFixed(0) + '°' + (TM ? ` · coscia ${Math.round(scalaTessuti(cfg[scheda]).circ.coscia / 10)} cm` : '') },
    { k: 'percAddome', se: c => c.molli === 'si', min: 1, max: 99, step: 1, nome: 'Addome: percentile a parità di peso (ANSUR II)', fmt: v => v.toFixed(0) + '°' + (TM ? ` · vita ${Math.round(scalaTessuti(cfg[scheda]).circ.vita / 10)} cm` : '') },
    { k: 'tessuti', se: c => c.molli === 'si', scelte: [['blocca', 'Contatti dei tessuti: fermano ginocchio e anca'], ['segnala', 'Contatti dei tessuti: solo segnalati'], ['ignora', 'Ignora i tessuti molli']] },
    { k: 'compMolli', min: 10, max: 80, step: 1, nome: 'Compressione massima dei tessuti a contatto', fmt: v => v.toFixed(0) + '%', se: c => c.molli === 'si' && c.tessuti !== 'ignora' },
    { k: 'volumi', se: c => c.molli === 'si', scelte: [['no', 'Volumi dei tessuti nascosti'], ['si', 'Mostra i volumi di cosce, polpacci e addome']] },
    { sez: 'Bilanciere e presa', id: 'bil', ries: c => c.bilanciere === 'nessuno' ? 'senza' : `${{ front: 'front', high: 'high bar', low: 'low bar', terra: c.presaTipo === 'mista' ? 'presa mista' : 'doppia prona' }[c.bilanciere]} · ${String(c.caricoKg).replace('.', ',')} kg` },
    { es: 'squat', k: 'bilanciere', scelte: [['nessuno', 'Senza bilanciere'], ['front', 'Front squat (sui deltoidi anteriori)'], ['high', 'High bar (trapezio, sotto C7)'], ['low', 'Low bar (sotto la spina della scapola)']] },
    { es: 'stacco', k: 'presaTipo', scelte: [['prona', 'Doppia prona'], ['mista', 'Mista (sinistra supinata)']] },
    { k: 'caricoKg', min: 25, max: 400, step: 2.5, nome: 'Carico totale (bilanciere compreso)', fmt: v => v.toFixed(1).replace('.0', '') + ' kg', se: c => c.bilanciere !== 'nessuno' },
    { k: 'presa', min: 0, max: 1000, step: 10, nome: 'Presa: distanza tra gli indici (tacche a 81 cm; 0 = tipica dello stile)', fmt: (v, c) => v > 0 ? (v / 10).toFixed(0) + ' cm' : c && SCAP[c.bilanciere] ? `tipica, ${SCAP[c.bilanciere].presa / 10} cm` : 'tipica', se: c => c.bilanciere !== 'nessuno' },
    { k: 'sbarraMm', min: 25, max: 35, step: 0.5, nome: 'Diametro sbarra (IPF 28–29, squat bar 32)', fmt: v => v.toFixed(1) + ' mm', se: c => c.bilanciere !== 'nessuno' },
    { k: 'protFront', min: 0, max: 30, step: 1, nome: 'Front: protrazione delle clavicole', fmt: gradi, se: c => c.bilanciere === 'front' },
    { k: 'compTess', min: 0, max: 60, step: 5, nome: 'Compressione dei tessuti sotto la sbarra (mani e spalle, stima)', fmt: v => v.toFixed(0) + '%', se: c => c.bilanciere !== 'nessuno' },
    { sez: 'Posizione dei piedi', id: 'piedi', ries: c => `${c.larghezza} mm · punte ${c.extrarot}°${c.tallone ? ' · tallone ' + c.tallone + ' mm' : ''}` },
    { k: 'larghezza', min: 150, max: 600, step: 5, nome: 'Larghezza talloni (centro–centro)', fmt: v => v.toFixed(0) + ' mm' },
    { k: 'extrarot', min: 0, max: 45, step: 1, nome: 'Extrarotazione delle punte', fmt: gradi },
    { k: 'tallone', min: 0, max: 40, step: 1, nome: 'Tallone rialzato (scarpa)', fmt: v => v.toFixed(0) + ' mm' },
    { sez: 'Equilibrio sul piede', id: 'equi', ries: c => c.equilibrio === 'libero' ? 'libero' : `vincolato al ${c.puntoPiede}%` },
    { k: 'equilibrio', scelte: [['libero', 'Libero: il baricentro va dove lo porta il copione'], ['vincolato', 'Vincolato: il peso resta su un punto del piede']] },
    { k: 'puntoPiede', min: 0, max: 100, step: 1, nome: 'Punto del piede (% dal tallone alla punta)', fmt: v => v.toFixed(0) + '%', se: c => c.equilibrio === 'vincolato' },
    { k: 'wBacino', min: 0, max: 100, step: 5, nome: 'Compenso: bacino avanti / indietro', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { k: 'wTronco', min: 0, max: 100, step: 5, nome: 'Compenso: inclinazione del tronco', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { k: 'wCaviglia', min: 0, max: 100, step: 5, nome: 'Compenso: ginocchia avanti (caviglia)', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { k: 'wBraccia', min: 0, max: 100, step: 5, nome: 'Compenso: braccia (senza bilanciere)', fmt: v => v.toFixed(0), se: c => c.equilibrio === 'vincolato' },
    { sez: 'Ginocchio', id: 'gin', ries: c => `rollback ${Math.round(c.rollback * 100)}% · rotazione ${Math.round(c.rotazione * 100)}%` },
    { k: 'rollback', min: 0, max: 1, step: 0.05, nome: 'Rollback dei condili (a 120°)', fmt: v => `${Math.round(v * 100)}% (${(v * 12).toFixed(0)} mm)` },
    { k: 'rotazione', min: 0, max: 1.5, step: 0.05, nome: 'Rotazione tibia (a 120°)', fmt: v => `${Math.round(v * 100)}% (${(v * 20).toFixed(0)}°)` },
    { k: 'varoValgo', scelte: [['libero', 'Varo-valgo libero: entrambi i condili appoggiati'], ['bloccato', 'Varo-valgo bloccato: appoggio solo dove è più vicino (v4)']] },
    { k: 'guida', scelte: [['punta', 'Ginocchio guidato sulla punta (controllo attivo dei rotatori d’anca)'], ['catena', 'Passivo: il ginocchio va dove lo portano piede e ginocchio']], se: c => c.astragalo === 'inman' },
    { k: 'ginPunta', min: -20, max: 15, step: 1, nome: 'Ginocchio rispetto alla punta (+ fuori, − valgo)', fmt: gradi, se: c => !(c.astragalo === 'inman' && c.guida === 'catena') },
    { sez: 'Caviglia e piede', id: 'cav', ries: c => ({ piede: 'astragalo rigido', cupola: 'astragalo segue la tibia', inman: 'sottoastragalica di Inman' })[c.astragalo] },
    { k: 'astragalo', scelte: [['piede', 'Astragalo fermo col piede (rigido)'], ['cupola', 'Astragalo segue la tibia (v4)'], ['inman', 'Sottoastragalica sull\'asse di Inman']] },
    { k: 'stIncl', min: 20, max: 65, step: 1, nome: 'Asse sottoastragalica: inclinazione', fmt: gradi, se: c => c.astragalo === 'inman' },
    { k: 'stDev', min: 0, max: 45, step: 1, nome: 'Asse sottoastragalica: deviazione mediale', fmt: gradi, se: c => c.astragalo === 'inman' },
    { es: 'stacco', k: 'motoreStacco', scelte: [['risolutore', 'Motore: risolutore per fotogramma'], ['compatibilita', 'Motore: compatibilità']],
      nota: 'Il risolutore usa la quota della sbarra e deriva ginocchio e tronco mantenendo la catena rigida. La modalità compatibilità conserva il percorso precedente.' },
    { es: 'stacco', k: 'stileStacco', min: 0, max: 1, step: 0.05, nome: 'Stile stacco (0 = più squat, 1 = più hip hinge)', fmt: v => v < 0.5 ? `più squat ${(v * 200).toFixed(0)}%` : v > 0.5 ? `più hip hinge ${((v - 0.5) * 200).toFixed(0)}%` : 'intermedio' },
    { es: 'stacco', k: 'guidaStacco', scelte: [['automatico', 'Angoli: automatici'], ['caviglia', 'Guida: caviglia (tibia)'], ['ginocchio', 'Guida: ginocchio'], ['tronco', 'Guida tronco']],
      nota: 'La guida scelta resta fissa; gli altri angoli del copione si adattano per mantenere la sbarra aderente alla gamba e le braccia tese.' },
    { es: 'stacco', k: 'cavigliaStacco', scelte: [['equilibrio', 'Caviglia: dall’equilibrio'], ['copione', 'Caviglia: dal copione'], ['copioneTronco', 'Dal copione, il tronco compensa']] },
    { es: 'squat', sez: 'Bacino e colonna lombare', id: 'bacino', ries: c => c.retro ? `retroversione ${c.retro}°` : 'bacino fermo' },
    { es: 'squat', k: 'retro', min: 0, max: 30, step: 1, nome: 'Retroversione massima del bacino', fmt: gradi },
    { es: 'squat', k: 'retroInizio', min: 60, max: 140, step: 1, nome: 'Inizia a (flessione tronco–coscia)', fmt: gradi, se: c => c.retro > 0 },
    { es: 'squat', k: 'retroPiena', min: 80, max: 160, step: 1, nome: 'Piena a', fmt: gradi, se: c => c.retro > 0 },
    { es: 'squat', sez: 'Testa', id: 'testa', ries: c => `rialzata ${c.testa ?? 0}%` },
    { es: 'squat', k: 'testa', min: 0, max: 100, step: 5, nome: 'Testa rialzata rispetto al tronco', fmt: v => v.toFixed(0) + '%' },
    { es: 'stacco', sez: 'Schiena, scapole e testa', id: 'schiena', ries: c => { const q = curve(c); return `lombare ${q.lombare.toFixed(0)}° · dorsale ${q.dorsale.toFixed(0)}° · scapole ${c.scapole}°`; } },
    { es: 'stacco', k: 'retro', min: -10, max: 55, step: 1, nome: 'Curva lombare in partenza (+ flessione, 0 = come in piedi)', fmt: gradi },
    { es: 'stacco', k: 'dorso', min: -15, max: 40, step: 1, nome: 'Curva dorsale in partenza (+ flessione, 0 = come in piedi)', fmt: gradi },
    { es: 'stacco', k: 'influenza', scelte: [['separate', 'Lombare e dorsale separate'], ['leggera', 'Si influenzano leggermente']] },
    { es: 'stacco', k: 'trascina', se: c => c.influenza === 'leggera', min: 5, max: 50, step: 5, nome: 'Quanto una curva trascina l\'altra (stima)', fmt: v => v.toFixed(0) + '%' },
    { es: 'stacco', k: 'scapole', min: -20, max: 25, step: 1, nome: 'Scapole in partenza (− addotte, + abdotte) · margine mediale dalla linea mediana', fmt: v => `${v}° · ${(margineScapola(v) / 10).toFixed(1).replace('.', ',')} cm` },
    { es: 'stacco', k: 'testa', min: 0, max: 100, step: 5, nome: 'Testa rialzata rispetto al tronco', fmt: v => v.toFixed(0) + '%' },
    { es: 'stacco', k: 'inclBraccio', min: -5, max: 25, step: 0.5, nome: 'Assetto di base: inclinazione del braccio (+ spalla davanti alla sbarra)', fmt: v => v.toFixed(1) + '°' },
    { es: 'stacco', k: 'regola', scelte: [['tronco', 'Resta uguale il tronco: il guadagno va in anche più alte'], ['braccio', 'Resta uguale il braccio: il guadagno va in tronco e anca'], ['ginocchio', 'Resta uguale il ginocchio: cambia solo il busto']] },
    { es: 'stacco', k: 'retroInizio', min: 0, max: 90, step: 1, nome: 'La schiena torna come in piedi a (flessione tronco–coscia)', fmt: gradi },
    { es: 'stacco', k: 'retroPiena', min: 60, max: 150, step: 1, nome: 'Curve piene da (flessione tronco–coscia)', fmt: gradi },
    { sez: 'Limiti articolari', id: 'limiti', ries: c => c.limiti },
    { k: 'limiti', scelte: [['nessuno', 'Nessun limite'], ['attivi', 'Limiti attivi (solo muscoli)'], ['passivi', 'Limiti passivi / sotto carico'], ['personalizzati', 'Personalizzati (cursori)']] },
    { k: 'adatta', scelte: [['anche', 'Caviglia al limite: le anche arretrano (talloni a terra)'], ['segnala', 'Solo segnalare (la posa del copione resta)']], se: c => c.limiti !== 'nessuno' && c.astragalo === 'inman' },
    ...LIMITI.map(l => ({ k: 'lim_' + l.k, min: 0, max: l.max, step: 1, nome: l.nome + (l.risolve ? '' : ' (solo segnalato)'), fmt: gradi, se: c => c.limiti === 'personalizzati' })),
  ];
  let scheda = 'A';
  // regole dello squat che nello stacco non hanno effetto
  const SOLO_SQUAT = ['molli', 'percCosce', 'percAddome', 'tessuti', 'compMolli', 'volumi', 'equilibrio', 'wBacino', 'wTronco', 'wCaviglia', 'wBraccia'];
  const vale = (r, e) => (!r.es || r.es === e) && !(e === 'stacco' && SOLO_SQUAT.includes(r.k));
  function disegnaRegole() {
    document.querySelectorAll('#schede button').forEach(b => b.classList.toggle('on', b.dataset.k === scheda));
    const c = cfg[scheda];
    document.querySelectorAll('#preset button[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === c.preset));
    const el = document.getElementById('regole'); el.innerHTML = '';
    let box = el;
    const riassunti = [], aggiornaRies = () => { for (const [sp, r] of riassunti) sp.textContent = r.ries(c); };
    for (const r of REGOLE) {
      if (!vale(r, es)) continue;
      if (r.sez) {
        const grp = document.createElement('details'); grp.className = 'gr'; apribile(grp, 'r_' + r.id);
        grp.innerHTML = `<summary>${r.sez}<span class="ries"></span></summary>`;
        riassunti.push([grp.querySelector('.ries'), r]); el.appendChild(grp); box = grp; continue;
      }
      if (r.se && !r.se(c)) continue;
      if (r.scelte) {
        const d = document.createElement('div'); d.className = 'scelte';
        for (const [v, t] of r.scelte) {
          const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', c[r.k] === v);
          b.onclick = () => { c[r.k] = v; c.preset = null; dimentica(IST[scheda]); disegnaRegole(); rifai(); };
          const voce = document.createElement('div'); voce.className = 'sceltaInfo'; voce.appendChild(b);
          const testo = aiutoRegola(r, v); if (testo) voce.appendChild(pulsanteInfo(t, testo));
          d.appendChild(voce);
        }
        box.appendChild(d);
        if (r.nota) { const n = document.createElement('p'); n.className = 'notaRiga'; n.textContent = r.nota; box.appendChild(n); }
        continue;
      }
      const d = document.createElement('div'); d.className = 'cursore';
      d.innerHTML = `<label>${r.nome}<b>${r.fmt(c[r.k], c)}</b></label><input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${c[r.k]}">`;
      const testo = aiutoRegola(r); if (testo) d.querySelector('label').appendChild(pulsanteInfo(r.nome, testo));
      const inp = d.querySelector('input');
      inp.oninput = () => { c[r.k] = parseFloat(inp.value); c.preset = null; dimentica(IST[scheda]); d.querySelector('b').textContent = r.fmt(c[r.k], c); aggiornaRies();
        document.querySelectorAll('#preset button[data-p]').forEach(b => b.classList.remove('on')); rifai(); };
      box.appendChild(d);
    }
    aggiornaRies();
    etichette(); if (uiPronta) aggiornaBraccia();
  }
  for (const k of ['A', 'B']) {
    const b = document.createElement('button'); b.dataset.k = k; b.textContent = 'Modello ' + k;
    b.onclick = () => { scheda = k; disegnaRegole(); }; document.getElementById('schede').appendChild(b);
  }
  const elPreset = document.getElementById('preset');
  function applicaPreset(k, n, regole) { Object.assign(cfg[k], regole, { preset: n }); dimentica(IST[k]); disegnaRegole(); rifai(); }
  function disegnaPreset() {
    elPreset.innerHTML = '';
    for (const n of Object.keys(PRESET)) {
      const b = document.createElement('button'); b.dataset.p = n; b.textContent = n;
      b.onclick = () => applicaPreset(scheda, n, PRESET[n]);
      const voce = document.createElement('div'); voce.className = 'presetInfo'; voce.appendChild(b);
      const testo = AIUTO_PRESET[es][n]; if (testo) voce.appendChild(pulsanteInfo(n, testo,
        n === 'Agonisti (70%)' ? 'https://ijspt.scholasticahq.com/article/37859' : ''));
      elPreset.appendChild(voce);
    }
    const b = document.createElement('button'); b.textContent = 'Copia nell\'altro';
    b.onclick = () => { const o = scheda === 'A' ? 'B' : 'A'; Object.assign(cfg[o], cfg[scheda]); dimentica(IST[o]); rifai(); etichette(); };
    elPreset.appendChild(b);
  }
  function rifai() { if (pCorr) posaTutto(pCorr); }

  // ----- confronto -----
  const MODI = { 'A': 'Solo A', 'fantasma': 'A + B fantasma', 'affiancati': 'Affiancati', 'B': 'Solo B' };
  let modo = 'fantasma', vistaCorr = 'Lato dx';
  function scegliModo(m) {
    modo = m; materialeB(m === 'fantasma');
    document.querySelectorAll('#modi button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    etichette(); aggiornaBraccia(); adatta(); if (camera.position.lengthSq() > 0) vista(vistaCorr); rifai();
  }
  for (const [m, t] of Object.entries(MODI)) {
    const b = document.createElement('button'); b.dataset.m = m; b.textContent = t; b.onclick = () => scegliModo(m);
    document.getElementById('modi').appendChild(b);
  }
  const pulito = t => String(t).replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);      // i nomi li scrive chi usa la pagina o arrivano da un file
  const nomeCfg = k => pulito(cfg[k].preset || 'personalizzato');
  function etichette() {
    const e = document.getElementById('etichette');
    const A = `<span class="A">A · ${nomeCfg('A')}</span>`, B = `<span class="B">B · ${nomeCfg('B')}</span>`;
    document.getElementById('divisore').style.display = modo === 'affiancati' ? 'block' : 'none';
    e.innerHTML = modo === 'affiancati' ? `<div>${A}</div><div>${B}</div>`
      : modo === 'fantasma' ? `<div>${A} &nbsp; ${B.replace('</span>', ' (trasparente)</span>')}</div>`
      : `<div>${modo === 'A' ? A : B}</div>`;
  }

  const angT = v => Number.isFinite(v) ? Math.round(v) + '°' : 'mai';
  function aggiornaMisure() {
    const a = IST.A.misure, b = IST.B.misure, conB = modo !== 'A';
    const r = (v, u = '°') => (v === undefined ? '–' : v.toFixed(0) + u);
    const riga = (nome, f, u) => `<tr><td>${nome}</td><td class="A">${r(f(a), u)}</td><td class="B">${conB ? r(f(b), u) : ''}</td></tr>`;
    document.getElementById('misure').innerHTML =
      `<tr><td></td><td class="A">A</td><td class="B">${conB ? 'B' : ''}</td></tr>` +
      (es !== 'stacco' ? '' : `<tr><td colspan="3" class="sez">Stacco</td></tr>` +
      riga('Altezza della sbarra da terra', m => m.barra_y, ' mm') +
      riga('Tronco: linea anche–T1 dalla verticale', m => m.tronco) + riga('Linea anca–spalla sull\'orizzontale (Escamilla)', m => m.esc.tronco) +
      riga('Spalla davanti alla sbarra', m => m.spalla_barra, ' mm') +
      riga('Braccio dalla verticale (+ spalla avanti)', m => m.braccio_vert) +
      riga('Braccio di leva sbarra–anca', m => m.leva_anca, ' mm') +
      riga('Braccio di leva sbarra–ginocchio (− sbarra dietro)', m => m.leva_ginocchio, ' mm')) +
      `<tr><td colspan="3" class="sez">Gamba</td></tr>` +
      riga('Caviglia (tibia dalla verticale)', m => m.dx.caviglia) +
      riga('Ginocchio (flessione)', m => m.dx.ginocchio) +
      riga('Rotazione interna tibia/femore', m => m.dx.rot_tibia) +
      riga('Varo (+) / valgo (−) femore–tibia', m => m.dx.varo) +
      riga('Spazio femore–tibia mediale / laterale', m => ({ toFixed: () => m.dx.gap_med.toFixed(1) + ' / ' + m.dx.gap_lat.toFixed(1) }), ' mm') +
      riga('Rotazione libera del ginocchio (adatta al piede)', m => m.dx.libera) +
      riga('Tendine rotuleo: allungamento richiesto', m => m.dx.tendine, ' mm') +
      riga('Ginocchio rispetto alla punta (+ fuori)', m => m.dx.ginocchio_vs_punta) +
      riga('Ginocchio oltre testa 2º metatarso', m => m.dx.ginocchio_oltre_punta, ' mm') +
      `<tr><td colspan="3" class="sez">Anca, bacino e piede</td></tr>` +
      riga('Flessione tronco–coscia', m => m.dx.anca) +
      riga('Flessione femore–bacino', m => m.dx.anca_bacino) +
      (es === 'stacco' ? riga('Curva lombare (+ flessione rispetto a in piedi)', m => m.retroversione) + riga('Curva dorsale (+ flessione)', m => m.dorsale) + riga('Collo: estensione', m => m.collo)
        : riga('Retroversione bacino (= flessione lombare)', m => m.retroversione)) +
      riga('Sottoastragalica (+ pronazione, − supinazione)', m => m.dx.sottoastragalica) +
      riga('Rotazione caviglia non assorbita', m => m.dx.residuo) +
      riga('Catena chiusa: dorsiflessione tibio-tarsica', m => m.dx.dorsi) +
      riga('Mesopiede: dorsiflessione', m => m.dx.meso) +
      riga('Catena chiusa: anca non raggiunta', m => m.dx.chiusura, ' mm') +
      `<tr><td colspan="3" class="sez">Braccio e mano</td></tr>` +
      riga('Spalla: elevazione sul tronco', m => m.dx.spalla_rel) +
      riga('Gomito: flessione', m => m.dx.gomito) +
      riga(es === 'stacco' ? 'Scapola: abduzione (+) / adduzione (−)' : 'Scapola: protrazione (+) / retrazione (−)', m => m.dx.prot) +
      riga('Mano lontana dalla sbarra', m => m.dx.presa, ' mm') +
      riga('Polso: flessione (+) / estensione (−)', m => m.dx.polso) +
      riga('Polso: deviazione radiale (+) / ulnare (−)', m => m.dx.deviazione) +
      riga('Avambraccio: pronazione (+) / supinazione (−)', m => m.dx.pronazione) +
      riga('Dita (media): MCP', m => m.dx.mcp) + riga('Dita (media): PIP', m => m.dx.pip) + riga('Dita (media): DIP', m => m.dx.dip) +
      riga('Centro anche da terra', m => m.anche_altezza, ' mm') +
      riga('Anche arretrate per il limite di caviglia', m => m.anche_indietro, ' mm') +
      `<tr><td colspan="3" class="sez">Tessuti molli (contatti)</td></tr>` +
      riga('Circonferenza coscia / polpaccio / vita', m => m.tess ? { toFixed: () => `${Math.round(m.tess.circ.coscia / 10)} / ${Math.round(m.tess.circ.gamba / 10)} / ${Math.round(m.tess.circ.vita / 10)}` } : undefined, ' cm') +
      riga('Coscia–polpaccio: contatto da / blocco a (ginocchio)', m => m.tess ? { toFixed: () => `${angT(m.tess.ginInizio)} / ${angT(m.tess.ginMax)}` } : undefined) +
      riga('Addome–coscia: contatto da / blocco a (anca sul bacino)', m => m.tess ? { toFixed: () => `${angT(m.tess.ancaInizio)} / ${angT(m.tess.ancaMax)}` } : undefined) +
      riga('Compressione ora: coscia–polpaccio / addome–coscia', m => m.tess ? { toFixed: () => `${Math.round(m.tess.ginComp)} / ${Math.round(m.tess.ancaComp)}` } : undefined, '%') +
      riga('Fermati dai tessuti: ginocchio / tronco', m => m.tess ? { toFixed: () => `−${m.tess.rid.gin.toFixed(0)} / −${m.tess.rid.tronco.toFixed(0)}` } : undefined) +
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
    const h = (m, k) => `<div><span class="${k}">${k}</span>gin ${r(m.dx.ginocchio)} · anca ${r(m.dx.anca_bacino)} · ${es === 'stacco' ? `tronco ${r(m.tronco)} · sbarra ${r(m.barra_y / 10, ' cm')}` : `retro ${r(m.retroversione)} · peso ${r(m.bar_perc, '%')}`}${avvisi(m, cfg[k]).length ? ' ⚠' : ''}</div>`;
    document.getElementById('hud').innerHTML = h(a, 'A') + (conB ? h(b, 'B') : '');
    const lista = [];
    if (modo !== 'B') lista.push(...avvisi(a, cfg.A).map(t => conB ? '<b class="A">A</b> ' + t : t));
    if (conB) lista.push(...avvisi(b, cfg.B).map(t => '<b class="B">B</b> ' + t));
    const el = document.getElementById('avvisi');
    // prima frase sempre visibile, spiegazione completa al tocco (sul telefono) o sempre (su schermo grande)
    el.innerHTML = lista.map(t => { const i = t.indexOf('. '); return i < 0 ? `<div>⚠ ${t}</div>` : `<div onclick="this.classList.toggle('aperto')">⚠ ${t.slice(0, i + 1)}<span class="dett"> ${t.slice(i + 2)}</span></div>`; }).join('');
    const avvOn = UI.avvisi !== false;
    el.style.display = lista.length && avvOn ? '' : 'none';
    const sw = document.getElementById('avvisiSw');
    sw.classList.toggle('on', avvOn); sw.querySelector('b').textContent = lista.length ? (avvOn ? ` ${lista.length}` : ` ${lista.length} ${lista.length === 1 ? 'nascosto' : 'nascosti'}`) : '';
    const hud = document.getElementById('hud');
    el.style.top = innerWidth <= 760 ? (hud.offsetTop + hud.offsetHeight + 6) + 'px' : '';
  }
  // messaggi che spiegano perché le impostazioni scelte non sono realizzabili dal modello (o da una persona)
  function avvisi(m, c) {
    const out = [], f0 = v => v.toFixed(0), dx = m.dx || {};
    const info = m.corr_info || {};
    const ts = m.tess;
    if (ts) {
      const kMax = c.compMolli ?? 50;
      if (ts.rid.gin > 0.5) out.push(`Le cosce toccano i polpacci: il ginocchio si ferma a ${angT(ts.ginMax)}, ${f0(ts.rid.gin)}° meno del copione. Il contatto inizia a ${angT(ts.ginInizio)}; oltre, i tessuti sarebbero schiacciati più del ${kMax}% scelto.`);
      if (ts.rid.tronco > 0.5) out.push(`L'addome tocca le cosce: il tronco si ferma a ${f0(ts.bloccoTronco)}° di inclinazione, ${f0(ts.rid.tronco)}° meno di quanto chiedevano copione ed equilibrio. L'anca sul bacino arriva a ${f0(dx.anca_bacino ?? ts.ancaMax)}° (contatto da ${angT(ts.ancaInizio)}). Con più addome aiutano piedi più larghi e punte più aperte (le cosce vanno ai lati della pancia), oppure meno profondità.`);
      if (c.tessuti === 'segnala' && ts.ginComp > kMax) out.push(`Cosce e polpacci si compenetrano oltre la compressione scelta (${f0(ts.ginComp)}% contro ${kMax}%): una persona con queste circonferenze non arriverebbe a questa flessione del ginocchio.`);
      if (c.tessuti === 'segnala' && ts.ancaComp > kMax) out.push(`Addome e cosce si compenetrano oltre la compressione scelta (${f0(ts.ancaComp)}% contro ${kMax}%): una persona con questo addome dovrebbe tenere il tronco più dritto o allargare i piedi.`);
      if (c.pesoKg > (c.sesso === 'm' ? 124 : 98) || c.pesoKg < (c.sesso === 'm' ? 58 : 47)) out.push(`Peso fuori dall'intervallo di ANSUR II (1°–99° percentile ${c.sesso === 'm' ? '58–124' : '47–98'} kg): circonferenze e contatti dei tessuti sono un'estrapolazione.`);
    }
    const cavigliaLiberaStacco = c.bilanciere === 'terra' && c.cavigliaStacco && c.cavigliaStacco !== 'equilibrio';
    if (cavigliaLiberaStacco) {
      if (m.barra_scivola > 0.5) out.push(`La sbarra scivola in avanti di ${f0(m.barra_scivola)} mm per lasciare passare la tibia alla quota del pavimento: il copione imposta la caviglia e il contatto con la gamba richiede questo spostamento.`);
      if (m.bar_fuori) out.push(`Baricentro fuori dalla base d'appoggio (${f0(m.bar_perc)}% del piede${m.bar_perc > 100 ? ', oltre la punta' : ', dietro il tallone'}): con la caviglia imposta dal copione questa posa porterebbe il peso ${m.bar_perc > 100 ? 'in avanti' : 'all\'indietro'}.`);
      if (c.cavigliaStacco === 'copioneTronco' && m.corr_errore !== undefined && Math.abs(m.corr_errore) > 5) out.push(`Il tronco non riesce a riportare il baricentro al ${f0(c.puntoPiede)}% del piede: resta al ${f0(m.bar_perc)}% (errore ${f0(Math.abs(m.corr_errore))} mm) con questa caviglia imposta.`);
    } else if (c.equilibrio === 'vincolato') {
      if (!info.somma) out.push('Equilibrio vincolato ma tutti i compensi (bacino, tronco, caviglia, braccia) sono a 0%: il modello non ha niente da muovere per spostare il baricentro. Dai una percentuale ad almeno uno.');
      else if (m.corr_errore !== undefined && Math.abs(m.corr_errore) > 5) {
        const verso = m.corr_errore > 0 ? 'troppo avanti' : 'troppo indietro';
        out.push(`Il baricentro non arriva al ${f0(c.puntoPiede)}% del piede: resta al ${f0(m.bar_perc)}% (${verso} di ${f0(Math.abs(m.corr_errore))} mm). ` +
          (info.saturi && info.saturi.length ? `Compenso già al limite: ${info.saturi.join(', ')}. ` : `I compensi attivi (${info.attivi.join(', ')}) non bastano. `) +
          ((info.saturi || []).some(x => x.includes('addome')) ? `L'addome impedisce al tronco di inclinarsi abbastanza: a questa profondità, con questo carico, una persona con questo addome non sta in equilibrio. Nella realtà perde profondità o allarga i piedi e apre le punte (il modello non lo fa da solo).` :
          `Prova a dare più peso a un altro compenso, ad allargare i limiti articolari o a spostare il bersaglio verso ${m.corr_errore > 0 ? 'le punte' : 'il tallone'}.`));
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
    if (c.bilanciere !== 'nessuno' && dx.polso !== undefined) {
      const oltre = (v, pos, neg, nomePos, nomeNeg) => v > pos + 1 ? `${nomePos} ${f0(v)}° (massimo ${pos}°)` : v < -neg - 1 ? `${nomeNeg} ${f0(-v)}° (massimo ${neg}°)` : null;
      const fuori = [oltre(dx.polso, ROM.polsoF, c.bilanciere === 'front' ? (ROM.polsoEP[c.sesso] || ROM.polsoEP.m) : ROM.polsoE, 'polso in flessione', 'polso in estensione'), oltre(dx.deviazione, ROM.rad, ROM.uln, 'deviazione radiale', 'deviazione ulnare'),
        oltre(dx.pronazione, ROM.pron, ROM.sup, 'pronazione', 'supinazione')].filter(Boolean);
      if (fuori.length) out.push(`Il polso esce dalle escursioni normali: ${fuori.join(', ')}. ` +
        (c.bilanciere === 'front' ? 'Nel front rack, con omero quasi orizzontale e dita sotto la sbarra, il polso è già vicino al limite passivo: riporta la presa intorno a 55-60 cm tra gli indici.'
          : `Con presa stretta e gomiti dietro, la sbarra resta troppo vicina alla spalla rispetto alla lunghezza dell'avambraccio (braccio ${f0(L.dx.Lu)} mm, avambraccio ${f0(L.dx.Lw)} mm) e il polso deve piegarsi. Allarga la presa: nel low bar, con questo scheletro, il polso resta piegato verso il dorso con gli indici da circa 60 cm in su.`));
      if (dx.ditaSenzaContatto > 0) out.push(`${dx.ditaSenzaContatto} dita su 4 non toccano la sbarra neanche a flessione massima: la sbarra è troppo sottile per questa mano o la compressione dei tessuti è troppo bassa.`);
    }
    if (c.bilanciere !== 'nessuno' && dx.presa !== undefined) {
      const soglia = 10;
      if (dx.presa > soglia) out.push(`Le mani non arrivano alla sbarra: mancano ${f0(dx.presa)} mm. ` + (c.bilanciere === 'front' ? 'Nel front rack serve più flessione del gomito o del polso di quella del modello (gomito 155°): stringi la presa.' : 'La presa è troppo larga per la lunghezza delle braccia: stringila.'));
      if (dx.presa < -10) out.push(`Presa troppo stretta: il gomito dovrebbe flettersi oltre 155° per portare la mano sulla sbarra (${f0(-dx.presa)} mm di troppo). Allarga la presa.`);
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
  let play = true, tPrec = performance.now(), tCorr = 0;
  const scrub = document.getElementById('scrub'), elT = document.getElementById('t'), bPlay = document.getElementById('play');
  function inPlay(v) { play = v; bPlay.textContent = v ? 'Pausa' : 'Play'; }
  // velocità di riproduzione: il copione resta in secondi veri, cambia solo quanto in fretta scorre
  const VEL = [0.1, 2], elVel = document.getElementById('vel'), fmtVel = v => v.toFixed(2).replace('.', ',') + '×';
  let vel = 1;
  function velocita(v) { vel = Number.isFinite(v) ? clamp(v, ...VEL) : 1; elVel.value = vel; document.getElementById('velV').textContent = fmtVel(vel); document.getElementById('velMeno').disabled = vel <= VEL[0]; document.getElementById('velPiu').disabled = vel >= VEL[1]; UI.vel = vel; salvaUI(); }
  elVel.oninput = () => velocita(parseFloat(elVel.value));
  document.getElementById('velUno').onclick = () => velocita(1);
  document.getElementById('velMeno').onclick = () => velocita(Math.round((vel - 0.05) * 100) / 100);
  document.getElementById('velPiu').onclick = () => velocita(Math.round((vel + 0.05) * 100) / 100);
  const FPS_PASSO = 30;      // come script/video_squat.py; indipendente dalla velocità di riproduzione
  function fotogramma(verso) {
    sel = -1; inPlay(false);
    vaiA(clamp(tCorr + verso / FPS_PASSO, 0, chiavi[chiavi.length - 1].t));
  }
  document.getElementById('framePrima').onclick = () => fotogramma(-1);
  document.getElementById('frameDopo').onclick = () => fotogramma(1);
  bPlay.onclick = () => { if (!play) sel = -1; inPlay(!play); evidenzia(); };
  function staticoDaCopione() {
    if (es !== 'stacco' || typeof risolviCopioneStatico !== 'function') return false;
    // Il copione storico non contiene ancora quote esplicite della sbarra.
    // In quel caso non avviare il risolutore statico durante il caricamento:
    // oltre a non aggiungere informazione, il calcolo completo di ogni riga
    // può saturare CPU/WebGL sui telefoni e nei browser con GPU condivisa.
    // Il playback compatibile resta disponibile finché l'utente non inserisce
    // almeno una quota numerica.
    const haQuote = righe.some(r => Number.isFinite(r?.v?.altezza));
    if (!haQuote) { STATICO.A = []; STATICO.B = []; STATICO.chiave = ''; return false; }
    const righe0 = righe.map(r => [r.t, r.v.caviglia, r.v.ginocchio, r.v.tronco, r.v.altezza, cfg.A.stileStacco]);
    const out = risolviCopioneStatico(righe0, 'A');
    return out.length > 1 && out.every(x => x.valida);
  }
  function posaDaStatico(t) {
    const q = interpolaPoseStatiche(t, 'A');
    if (!q || !q.valida) return false;
    posaTutto({ t: undefined, _manuale: true, caviglia: q.caviglia, ginocchio: q.ginocchio, tronco: q.tronco, altezza: q.altezza });
    return true;
  }
  function vaiA(t) { tCorr = t; scrub.value = t; elT.textContent = t.toFixed(2) + ' s'; const p = aTempo(t); const statico = es === 'stacco' && STATICO.A.length > 1 && posaDaStatico(t); if (!statico) posaTutto(p); scriviCursori(effettiva(statico ? { ...p, ...interpolaPoseStatiche(t, 'A') } : p)); if (!play || ++contaEv % 6 === 0) evidenzia(); }
  let contaEv = 0;
  function vistaDiNuovo() { vista(vistaCorr); }
  scrub.oninput = () => { sel = -1; inPlay(false); vaiA(parseFloat(scrub.value)); };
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
  uiPronta = true;


  // ----- bibliografia: ogni fonte, perché c'è e dove è usata -----
  const FONTI = [
    ['Dati 3D', [
      ['BodyParts3D 4.0 (2013), The Database Center for Life Science (DBCLS). Licenza CC BY 4.0. dbarchive.biosciencedbc.jp/en/bodyparts3d', 'Tutte le ossa dello scheletro (205) e la pelle (FJ2810).', 'Mesh delle ossa, centri articolari, assi dei condili e dei malleoli, contatti articolari. La pelle serve per l\'appoggio del bilanciere, gli spessori del palmo e i tubi dei tessuti molli.', 'Alta per la forma delle ossa; un solo soggetto, in piedi, senza cartilagini, menischi e capsule.'],
    ]],
    ['Ginocchio', [
      ['Johal P, Williams A, Wragg P, Hunt D, Gedroyc W. Tibio-femoral movement in the living knee. J Biomech 2005;38:269.', 'Rotazione interna della tibia in flessione e perno sul piatto mediale.', 'Regola "rotazione del ginocchio": 100% = circa 20° di rotazione interna a 120°, perno mediale; rollback del condilo laterale.', 'Media: RM in vivo, pochi soggetti, carico parziale. Lo screw-home (~10° nei primi 20°) è una stima.'],
      ['Insall J, Salvati E. Patella position in the normal knee joint. Radiology 1971.', 'Rapporto tendine rotuleo / lunghezza della rotula.', 'Il tendine rotuleo è imposto lungo quanto la rotula (rapporto 1,0, normale 0,8-1,2), perché la rotula del dataset è bassa (0,56).', 'Alta come riferimento clinico; la scelta 1,0 è nostra.'],
      ['Zelle J, Barink M, Loeffen R, De Waal Malefijt M, Verdonschot N. Thigh-calf contact force measurements in deep knee flexion. Clin Biomech 2007 (PubMed 17512647).', 'Contatto coscia-polpaccio in flessione profonda.', 'Taratura dei tessuti molli: nessun contatto sotto ~130°, flessione massima in squat 151,8°, forza ~34% del peso per gamba. Anche riferimento per la flessione passiva del ginocchio.', 'Media: pochi soggetti sani. La forza non è ancora usata (in sviluppo).'],
      ['Kingston DC, Acker SM. Thigh-calf contact parameters for six high knee flexion postures: onset, maximum angle, total force, contact area, and center of force. J Biomech 2018;67:46-54 (online 2017, doi 10.1016/j.jbiomech.2017.11.022).', '58 giovani sani, 6 posture di flessione profonda: nei maschi contatto da ~121°, angolo massimo ~147°; area di contatto maggiore nelle donne.', 'Confronto per la taratura del contatto coscia-polpaccio (nel modello ~123° e ~149° a 80 kg).', 'Media-alta: campione ampio, ma giovani sani normopeso.'],
      ['Spazio articolare del ginocchio in carico (PMC2542509); spessori di cartilagine in RM. Citazione non riverificata.', 'Spazio radiografico femore-tibia 4,8-5,7 mm.', 'Spazio femore-tibia di 5 mm nelle tabelle di contatto.', 'Media.'],
      ['Moewis P et al. The restoration of passive rotational tibio-femoral laxity after anterior cruciate ligament reconstruction. PLoS One 2016 (PMC4965218).', 'Lassità rotatoria interna in vivo con ±2,5 Nm: ~4° nel ginocchio sano a 90°.', 'Limite passivo della rotazione oltre l\'accoppiata (15°), insieme alla voce seguente.', 'Media: piccolo campione, momento basso.'],
      ['Lorenz A et al. Practicability for robot-aided measurement of knee stability in-vivo. BMC Musculoskelet Disord 2015 (PMC4669663).', 'Rotazione interna della tibia con 4 Nm in 40 sani: 17,5-20° a 30, 60 e 90° di flessione.', 'Limite passivo della rotazione oltre l\'accoppiata: 15°.', 'Media-alta per la misura; la scelta di 15° è nostra.'],
    ]],
    ['Caviglia e piede', [
      ['Sheehan FT. The instantaneous helical axis of the subtalar and talocrural joints: a non-invasive in vivo dynamic study. J Foot Ankle Res 2010;3:13.', 'Asse della tibio-tarsica.', 'Tibio-tarsica come cerniera sull\'asse dei malleoli.', 'Media-alta: lo studio conclude che la tibio-tarsica si può modellare come cerniera fissa (la sottoastragalica no).'],
      ['Inman VT. The Joints of the Ankle. Williams & Wilkins 1976.', 'Asse della sottoastragalica.', 'Sottoastragalica a un grado di libertà, asse inclinato ~42° e deviato ~23° in dentro (valori medi).', 'Media: grande variabilità tra persone.'],
      ['Millington S et al. Cartilage thickness of the tibiotalar joint. 2007 (PubMed 16949841).', 'Spessore della cartilagine: 1,1 mm astragalo, 1,16 mm tibia.', 'Blocco osseo della dorsiflessione calcolato sulle mesh (~33°).', 'Alta (cadavere).'],
      ['Smith MD, Lee D, Russell T, Matthews M, MacDonald D, Vicenzino B. How much does the talocrural joint contribute to ankle dorsiflexion range of motion during the weight-bearing lunge test? JOSPT 2019;49(12):934-941 (PubMed 31337266).', 'A fine corsa del lunge il 91,8% del movimento è alla tibio-tarsica, l\'8,2% più in basso.', 'Limite passivo della tibio-tarsica a 38° e ripartizione col mesopiede.', 'Media-alta (20 soggetti, radiografie).'],
      ['Bennell K et al. Intra-rater and inter-rater reliability of a weight-bearing lunge measure of ankle dorsiflexion. Aust J Physiother 1998 (PubMed 11676731); validità della misura: J Sci Med Sport 2017 (PubMed 28108266).', 'Il weight-bearing lunge è una misura affidabile e valida della dorsiflessione in carico.', 'Confronto per la dorsiflessione massima (39-45° di inclinazione tibiale: valore di letteratura, fonte precisa da ritrovare).', 'Media.'],
      ['Lundgren P et al. Invasive in vivo measurement of rear-, mid- and forefoot motion during walking. Gait Posture 2008; revisione J Foot Ankle Res 2009.', 'Movimento di talonavicolare e calcaneocuboidea nel cammino.', 'Ordine di grandezza del movimento del mesopiede; il limite viene da Chimenti 2016.', 'Bassa per lo squat: dati del cammino.'],
      ['Beimers L, Tuijthof GJM et al. In-vivo range of motion of the subtalar joint using computed tomography. J Biomech 2008.', 'Arco eversione-inversione della sottoastragalica sotto carico esterno: 37,3±5,9°.', 'Limiti di supinazione e pronazione (la ripartizione 20-25 / 8-12 è a memoria).', 'Media.'],
      ['Tejero S et al. Hindfoot motion through helical axis image-based on dynamic CT scan using an original simulated weightbearing device. Foot Ankle Surg 2023;29(7):531-537.', 'Escursione della sottoastragalica in 40 caviglie: 31,5±9,1°.', 'Stessi limiti, come secondo valore.', 'Media.'],
    ]],
    ['Anca, bacino e colonna', [
      ['Soucie JM et al. Range of motion measurements: reference values. Haemophilia 2011 (CDC).', 'Escursioni passive di ginocchio e anca per età e sesso (fino al 10/12/2026 indicate qui per errore come attive).', 'Limite passivo della flessione d\'anca: 130,4° M / 133,8° F; ginocchio 137,7° M / 141,9° F.', 'Alta (campione grande).'],
      ['Valori AAOS riportati in Sports Health (PMC8167346). Citazione non riverificata.', 'Escursioni passive dell\'anca da supino.', 'Confronto per i limiti passivi: flessione 128°, abduzione 33°, rotazioni 42-44°.', 'Media: misure da supino, non in squat.'],
      ['Galbusera F et al. Studio radiologico in flessione-estensione su 602 pazienti con mal di schiena. Eur Spine J 2021 (doi 10.1007/s00586-021-06729-z).', 'Escursione sagittale per livello lombare; mediana usata 6,6° per livello (valore non riverificato sull\'articolo).', 'Confronto per la flessione lombare (~40° su 6 livelli); il limite usato viene da Consmüller 2012.', 'Media: pazienti, non atleti.'],
      ['Bengtsson V, Aasa U, Öhberg F, Berglund L. Thoracolumbar and lumbopelvic spinal alignment during the deadlift exercise. Int J Sports Phys Ther 2022;17(6):1063 (ijspt.scholasticahq.com/article/37859).', '24 agonisti, regular al 70%: in partenza 13° di lordosi in meno tra T11 e L2, 20° tra L2 e S2.', 'Curva lombare del preset Agonisti.', 'Buona: sensori su agonisti, campione piccolo.'],
      ['Escamilla RF et al. Biomechanical analysis of the deadlift during the 1999 Special Olympics World Games. ISBS 2001 (ojs.ub.uni-konstanz.de/cpa/article/view/3819).', 'Regular: coscia 136°, tronco 11°, leva sbarra–anca 27,9 cm allo stacco da terra; ginocchio 159° e leva 21,1 cm al ginocchio.', 'Confronto della partenza e copione al passaggio del ginocchio.', 'Media: tabella completa, atleti non di alto livello.'],
      ['Escamilla RF et al. A three-dimensional biomechanical analysis of sumo and conventional style deadlifts. Med Sci Sports Exerc 2000;32:1265 (PubMed 10912892).', 'Atleti nazionali, regular: caviglie a 32 cm, piedi extraruotati di 14°.', 'Posizione dei piedi.', 'Buona; letto solo l\'abstract.'],
      ['Hanen NC et al. Biomechanical analysis of conventional and sumo deadlift. Front Bioeng Biotechnol 2025;13:1597209.', '30 uomini all\'85%, regular: ginocchio da 59° a 25°, anca da 92° a 53° tra stacco da terra e ginocchio.', 'Confronto della partenza e copione.', 'Buona; lo zero degli angoli non è definito.'],
      ['Shoji K et al. Load-dependent increase in lumbar kyphosis is associated with posterior pelvic tilt during deadlift. Front Sports Act Living 2025;7:1682991.', 'Col carico aumentano la flessione dorsale bassa e lombare alta; leva anca–sbarra iniziale 28,6–29,7 cm.', 'Confronto della leva; livelli dorsali bassi più mobili.', 'Media: 13 atleti di atletica.'],
      ['Mata JD et al. Int J Exerc Sci 2021.', 'La retroversione del bacino inizia a ~110° di flessione d\'anca, uguale in squat, squat a talloni rialzati e flessione da supino.', 'Valori predefiniti della retroversione (da tarare).', 'Media-bassa: un solo studio.'],
      ['Straub RK, Powers CM. A biomechanical review of the squat exercise: implications for clinical practice. 2024 (PMC10987311).', 'Revisione della biomeccanica dello squat.', 'Contesto generale; nessun valore diretto.', 'Media.'],
    ]],
    ['Baricentro e masse', [
      ['de Leva P. Adjustments to Zatsiorsky-Seluyanov\'s segment inertia parameters. J Biomech 1996;29:1223 (file BMClab/BMC).', 'Masse e baricentri dei segmenti, uomo e donna.', 'Baricentro del corpo, equilibrio sul piede, peso corporeo.', 'Media: giovani studenti di educazione fisica, non powerlifter.'],
    ]],
    ['Bilanciere, presa e mani', [
      ['IPF Technical Rulebook 2026, 2.3-2.4.', 'Misure ufficiali di bilanciere, collari e dischi.', 'Lunghezza, tacche a 81 cm, diametri, spessori massimi, colori 25/20/15 kg, ordine dei dischi.', 'Alta.'],
      ['Schede tecniche Eleiko, XMARK, Strength Shop.', 'Spessori e diametri dei dischi piccoli.', 'Dischi da 10, 5, 2,5 e 1,25 kg; spessori dei dischi grandi.', 'Media: variano tra produttori.'],
      ['Glassbrook DJ, Helms ER, Brown SR, Storey AG. A review of the biomechanical differences between the high-bar and low-bar back-squat. J Strength Cond Res 2017 (PubMed 28570490).', 'Descrizione delle due posizioni della sbarra e delle differenze di inclinazione del tronco.', 'Repere della sbarra per high bar e low bar.', 'Media per i repere; le distanze in mm sono stime nostre.'],
      ['Larsen S, Kristiansen E, Helms E, van den Tillaar R. Effects of stance width and barbell placement on kinematics, kinetics, and myoelectric activity in back squats. 2021 (PMC8440835).', 'High bar sul trapezio superiore, low bar sulla spina della scapola e sul deltoide posteriore.', 'Repere della sbarra nel low bar.', 'Media.'],
      ['Park et al. Effects of barbell position and squat depth on trunk and lower-extremity muscle activation during the back squat in healthy adult men. Medicina 2026;62(7):1339.', 'Attivazione muscolare high bar contro low bar a 50, 90 e 130° di ginocchio.', 'Solo contesto sulle differenze tra posizioni; nessun valore entra nel modello.', 'Bassa per il nostro uso: trovata solo tramite un riassunto, articolo originale non letto.'],
      ['O\'Driscoll SW et al. The relationship between wrist position, grasp size, and grip strength. J Hand Surg 1992.', 'Posizione spontanea del polso nella presa di forza: ~35° di estensione, ~7° ulnare.', 'Costo di comfort con cui si sceglie la posizione di polso e avambraccio.', 'Media.'],
      ['Valori clinici di riferimento AAOS per dita e pollice.', 'Escursioni normali delle articolazioni della mano e del polso.', 'Limiti di dita, pollice e polso e avvisi del polso.', 'Media.'],
    ]],
    ['Escursioni articolari e collo', [
      ['Roaas A, Andersson GBJ. Normal range of motion of the hip, knee and ankle joints in male subjects, 30-40 years of age. Acta Orthop Scand 1982;53:205-208.', 'Escursioni passive di anca, ginocchio e caviglia (90-105 uomini) e confronto con i valori attivi di Boone e Azen.', 'Limiti attivi e passivi di anca, ginocchio e caviglia. Articolo letto per intero.', 'Alta per gli uomini; goniometro, letture a 5°.'],
      ['Boone DC, Azen SP. Normal range of motion of joints in male subjects. J Bone Joint Surg Am 1979;61:756-759 (PubMed 457719).', 'Escursioni attive in uomini sani.', 'Limiti attivi di anca, ginocchio e caviglia.', 'Media: valori letti nella tabella di Roaas 1982, non nell\'originale.'],
      ['Cejudo A et al. Predicting the clean movement technique in Crossfit athletes using an optimal upper-limb range of motion. Int J Environ Res Public Health 2022 (PMC9564783).', 'Escursioni passive di gomito e polso in 20 atleti; chi riceve bene la girata ha 92,9 ± 4,7° di estensione del polso.', 'Limite del polso nel front rack (84° uomini, 91° donne) e del gomito (155°).', 'Media: campione piccolo, polso misurato a gomito esteso.'],
      ['Peeters I et al. Kinematic analysis of scapulothoracic movements in the shoulder girdle: a whole cadaver study. JSES Int 2023 (PMC9937811).', 'Clavicola: 10 ± 2° verso la protrazione e 9 ± 2° verso la retrazione dalla posizione di riposo.', 'Confronto per la protrazione delle clavicole nel front: il modello usa 23°, tarati sulle foto di riferimento.', 'Bassa per il front rack: cadavere, braccio lungo il fianco.'],
      ['Zárate-Tejero CA et al. Association between age, sex and cervical spine sagittal plane motion. Life 2023;13:461 (PMC9967952).', 'Estensione attiva del collo in 122 sani: 57,2 ± 9,9° uomini, 63,8 ± 9,6° donne.', 'Estensione massima del collo.', 'Alta.'],
      ['Consmüller T et al. Comparative evaluation of a novel measurement tool to assess lumbar spine posture and range of motion. Eur Spine J 2012 (PMC3481097).', 'Flessione lombare massima dalla stazione eretta: 50,8 ± 10,9°.', 'Limite di flessione lombare.', 'Media: misura sulla pelle, letto l\'abstract.'],
      ['Chimenti RL et al. Forefoot and rearfoot contributions to the lunge position. Clin Biomech 2016;36:40-45 (PubMed 27209257).', 'Nell\'affondo il piede a segmento unico dà 5° di dorsiflessione in più del solo retropiede.', 'Limite del mesopiede.', 'Media: 32 persone, metà con tendinopatia; letto l\'abstract.'],
    ]],
    ['Tessuti molli (in sviluppo)', [
      ['ANSUR II, US Army Anthropometric Survey 2012, dati pubblici (openlab.psu.edu/ansur2): 4.082 uomini, 1.986 donne.', 'Circonferenze di coscia, polpaccio e vita e profondità della vita per peso, statura e sesso.', 'Regressioni log-log che allargano i tubi dei tessuti molli; percentili di cosce e addome.', 'Alta come dati; sono militari: oltre ~124 kg (uomini) è un\'estrapolazione; non distingue muscolo e grasso.'],
      ['Singh B et al. J Appl Biomech 2013 (PubMed 23183157): non ritrovata nella verifica del 10/12/2026.', 'Contatto addome-coscia negli obesi da seduti: forza ~10% del peso.', 'Unico riferimento per il contatto addome-coscia; la taratura per lo squat è una stima geometrica.', 'Bassa per lo squat.'],
      ['McGillivary TL. Relationship between the magnitude and location of thigh-calf contact force in high flexion and anthropometric measures. Tesi magistrale, University of Waterloo, 2015.', '30 soggetti: forza di contatto coscia-polpaccio massima alla flessione massima, 1,1 N/kg (DS 0,6) nello squat; con il contatto il momento sagittale al ginocchio scende di ~13 Nm; poca correlazione con le misure antropometriche.', 'Base per la futura resistenza elastica (curva forza-flessione); oggi nessun valore entra nel modello.', 'Media: tesi non sottoposta a revisione.'],
    ]],
  ];
  {
    const el = document.getElementById('biblioTesto');
    if (el) el.innerHTML = FONTI.map(([sez, v]) => `<h3>${sez}</h3>` + v.map(([rif, cosa, uso, aff]) =>
      `<div class="fonte"><p class="rif">${rif}</p><p><b>Cosa dice:</b> ${cosa}</p><p><b>Dove è usata:</b> ${uso}</p><p><b>Affidabilità:</b> ${aff}</p></div>`).join('')).join('') +
      `<p class="nota">Valori indicati come "a memoria" o "stima" nelle note del laboratorio non hanno una fonte diretta e vanno verificati. Citazioni verificate il 10/12/2026 su PubMed, PMC e siti degli editori, quasi sempre dall\'abstract; quelle segnate "non riverificata" o "non ritrovata" vanno controllate.</p>`;
    const apri = document.getElementById('biblioApri'), chiudi = document.getElementById('biblioChiudi'), pag = document.getElementById('biblio');
    if (apri) apri.onclick = () => pag.classList.add('aperta');
    if (chiudi) chiudi.onclick = () => pag.classList.remove('aperta');
  }

  const NOTA_STACCO = `<b>Stacco regular, seconda versione</b>. <b>Partenza</b>: sbarra a terra, braccia tese, sbarra a filo della gamba (pelle di BodyParts3D scalata con ANSUR II), baricentro di corpo + bilanciere sul punto del piede scelto. L'ultima condizione è l'inclinazione del braccio dell'assetto di base; quando cambi schiena o scapole resta uguale ciò che scegli (tronco, braccio o ginocchio) e il resto si ricalcola. <b>Schiena</b>: gradi rispetto alla stazione eretta; lombare divisa in parti uguali su 6 livelli, dorsale su 11 (i due bassi pesano 1,5 volte, stima); le coste si deformano tra vertebra e sterno. "Agonisti (70%)" = 33° di lordosi persa in partenza (Bengtsson 2022: 13° T11–L2 + 20° L2–S2). Il trascinamento tra le curve e le loro soglie di ritorno sono stime. <b>Scapole</b>: rotazione della clavicola sullo sterno, la scapola la segue e si riorienta sull'acromion-claveare per restare vicina alle coste (correzione calcolata sulle mesh). Da −20° a +25° il margine mediale va da circa 4 a 10 cm dalla linea mediana; i cm accanto al cursore valgono con dorsale a 0°. Con la dorsale molto flessa l'angolo inferiore resta fino a 4–5 cm dalle coste. L'escursione reale non è stata verificata. <b>Confronto con le misure</b>: leva sbarra–anca in partenza circa 38 cm, contro 28–30 in letteratura (Escamilla 2001, Shoji 2025): braccio e avambraccio dello scheletro sono circa 3 cm più corti della media ANSUR II a pari statura, probabile causa. Le differenze tra una posizione e l'altra sono più affidabili dei valori assoluti. Il modello è solo geometrico: le leve sono distanze orizzontali, non momenti. Il pollice non avvolge ancora la sbarra. Le note qui sotto valgono per le parti in comune con lo squat.<br><br>`;
  const NOTA = `
    <b>Da dove vengono le regole.</b> Ginocchio: asse di flessione = asse geometrico dei condili posteriori (centri delle sfere adattate, raggi ~18 mm). Varo-valgo “libero”: il ginocchio si inclina sul piano frontale finché compartimento mediale e laterale sono entrambi a 5 mm. Rotula: tendine = lunghezza della rotula (Insall-Salvati 1,0; il dataset ha 0,56). La rotula scorre anche di lato: a ogni angolo si sposta lungo l'asse dei condili fin dove scende più a fondo nella troclea / gola intercondilica (entra tra 0 e 30°; risultato: ~8 mm in dentro in flessione profonda). Tabelle di contatto calcolate sulle mesh (spazio femore–tibia 5 mm, rotula–femore 5 mm, tendine rotuleo a lunghezza costante) per ogni combinazione di rollback e rotazione, qui interpolate. Rotazione “100%”: circa 20° di rotazione interna della tibia a 120° con perno sul piatto mediale (Johal 2005, J Biomech 38:269); comprende lo screw-home nei primi 20° (stima: circa 10°). Rollback 100%: 12 mm medi a 120° più 9 mm fino a 150°. Rotula: 70% della flessione del ginocchio, scorre solo nel piano sagittale: se una combinazione di rollback e rotazione allontana troppo la tuberosità tibiale, la riga “Tendine rotuleo: allungamento richiesto” lo segnala (sopra 2 mm la combinazione non è compatibile con un tendine inestensibile).<br><br>
    Caviglia: tibio-tarsica a cerniera sull'asse dei malleoli (Sheehan 2010), 2,3 mm per la cartilagine. Sottoastragalica “Inman”: 1 grado di libertà, asse inclinato ~42° e deviato ~23° in dentro (valori medi, in vivo molto variabili); la parte di rotazione tibia–piede che l'asse non riesce a spiegare entro il range della sottoastragalica (supinazione/pronazione massime regolabili, valori indicativi) la prende il ginocchio come rotazione assiale libera (entro il limite scelto: a ginocchio flesso la rotazione passiva è di decine di gradi); quello che resta è mostrato come “non assorbita”. <b>Catena chiusa:</b> con la sottoastragalica di Inman la gamba si risolve come catena chiusa piede → sottoastragalica → tibio-tarsica → tibia (vincolata al mortaio) → ginocchio (tabelle + lassità assiale) → femore → anca: incognite dorsiflessione, sottoastragalica, flessione e lassità, condizione “testa del femore nel centro dell'anca”. Con “ginocchio guidato sulla punta” si cerca anche la direzione voluta del ginocchio, ma in fondo allo squat la tibia è quasi parallela all'asse della sottoastragalica, che allora la fa solo ruotare su se stessa: la direzione del ginocchio la decide l'asse dei malleoli (con queste ossa 6–10° dentro la linea del 2º dito). Si dà la precedenza all'anca centrata.<br><br>
    Bacino: la retroversione ruota il bacino attorno all'asse delle anche e si scarica in parti uguali sui 6 livelli lombari (T12–S1); il torace mantiene l'inclinazione comandata. Valori di letteratura scarsi (compenso che inizia intorno a 110° di flessione d'anca: Mata 2021, Int J Exerc Sci): da tarare.<br><br>
    <b>Limiti articolari</b> (attivo / passivo, gradi; attivi da Boone e Azen 1979, uomini 20-54 anni, riportati in Roaas e Andersson 1982): dorsiflessione tibio-tarsica 12 / 38: attiva 12,2 ± 4,1° senza carico; passiva = blocco osseo calcolato dalle mesh: cartilagine di 1,1 mm sull'astragalo e 1,16 mm sulla tibia (Millington 2007, cadavere, PubMed 16949841), quindi 2,3 mm sulla cupola e nessuna sul collo dell'astragalo, che non è articolare; il bordo anteriore della tibia tocca il collo a ~33° nelle mesh; il limite è messo a 38°, media della letteratura per la sola tibio-tarsica (91,8% di 39–45°), accettando ~4 mm di compenetrazione in fondo. In letteratura il weight-bearing lunge dà 39–45° di inclinazione tibiale (Bennell 1998, PubMed 11676731; validità della misura: J Sci Med Sport 2017, PubMed 28108266), di cui il 91,8% alla tibio-tarsica (Smith MD et al. 2019, JOSPT, PubMed 31337266): il blocco a 30° di queste mesh è quindi più basso del reale, probabilmente per la cerniera rigida. Mesopiede 5 / 5: il retropiede (calcagno + astragalo) ruota sull'appoggio del tallone, l'arco si abbassa; contribuisce l'8,2% del totale (Smith et al. 2019), cioè ~9% della tibio-tarsica; in cammino talonavicolare ~7–8° e calcaneocuboidea ~2–8° sagittali (Lundgren 2008; revisione J Foot Ankle Res 2009); limite 5°: differenza tra piede a segmento unico e a più segmenti nell'affondo (Chimenti 2016, PubMed 27209257); lo stesso valore vale per attivo e passivo perché l'arco cede sotto carico. Cartilagine/spazi: ginocchio 5 mm (spazio radiografico in carico 4,8–5,7 mm, PMC2542509; MRI: femore 2,34 mm + tibia ~1,6 mm), anca 3,8 mm medi tra testa e acetabolo nelle mesh (letteratura 1,3–3,0 + 0,8–2,3 mm), femoro-rotulea 5 mm (dati scarsi: troclea 3,6–4,4 mm in giovani). sottoastragalica: arco totale eversione–inversione 37,3±5,9° sotto carico (Beimers 2008, TC) e 31,5±9,1° (TC dinamica con carico simulato, Tejero 2023, Foot Ankle Surg); <b>senza fonte</b> la ripartizione supinazione 20–25 / pronazione 8–12 (la fonte dà solo l'arco totale); rotazione assiale passiva del ginocchio a 90°: 4,0±2,0° con 2,5 Nm (PLoS One 2016, PMC4965218), 17,5–20° con 4 Nm (Lorenz 2015, misura robotica in vivo, PMC4669663): uso 15° come passivo, 0 come attivo; flessione del ginocchio: attiva 141 ± 5,3°; passiva supina 143,8 ± 6,4° (Roaas 1982) e 137,7° M / 141,9° F a 20–44 anni (Soucie 2011), passiva sotto carico ~152–156° in accosciata e inginocchiamento, con contatto coscia–polpaccio da ~130° (PubMed 17512647); anca (passivi, supino, AAOS riportati in Sports Health, PMC8167346): flessione 128,4±6,7°, abduzione 33,0±4,8°, rotazione interna 42,1±9,6°, esterna 43,9±8,4°; Soucie 2011, passiva: flessione 130,4° M / 133,8° F; attivi: flessione 121,3 ± 6,4°, abduzione 40,5 ± 6,0°, rotazione interna 44,4 ± 4,3° ed esterna 44,2 ± 4,8° da seduti; in Roaas l'abduzione passiva è 38,8 ± 7,0°. Dove la media passiva di uno studio è più bassa dell'attiva di un altro, il limite usa la più alta; colonna lombare: per livello mediana 6,6° (studio radiologico, 602 pazienti, Galbusera 2021, Eur Spine J) → ~40° su 6 livelli; flessione massima attiva dalla stazione eretta 50,8 ± 10,9° (Consmüller 2012, PMC3481097), usata come limite unico: un valore passivo non è stato trovato. I limiti di caviglia, sottoastragalica e lassità del ginocchio entrano nel calcolo; gli altri sono solo segnalati (la posa li prende dal copione). Abduzione e rotazione dell'anca: angoli di Euler del femore nel bacino rispetto alla stazione eretta del dataset (con la stance larga partono già diversi da zero).<br><br>
    <b>Baricentro</b>: masse e posizione del baricentro di ogni segmento da de Leva 1996 (J Biomech 29:1223, tabelle uomo/donna, file BMClab/BMC), tronco diviso in tre parti (C7–xifoide, xifoide–ombelico, ombelico–centro anche), testa vertice–C7. L'ombelico non è sullo scheletro: stimato all'altezza del disco L3-L4, 20 mm davanti alla linea xifoide–sinfisi. In piedi il baricentro risulta al 55% della statura (uomo) e 55% (donna). Il campione di de Leva/Zatsiorsky sono giovani studenti di educazione fisica, non powerlifter. Squat lento: il punto di pressione sul piede coincide con la proiezione del baricentro (equilibrio statico); l'inerzia non è considerata. Carico sull'avampiede: leva semplice tra tallone e teste metatarsali (stima). <b>Bilanciere</b>: high bar sul trapezio subito sotto C7 (centro della sbarra 20 mm sotto e 35 mm dietro l'apice della spinosa), low bar sotto la spina della scapola sul deltoide posteriore (45 mm sotto il punto più posteriore della spina, 30 mm dietro; ~5 cm più in basso dell'high bar), front sopra i deltoidi anteriori, contro la base del collo: i repere sono quelli descritti in letteratura (Glassbrook 2017, JSCR; Medicina 2026). L'altezza viene dai repere ossei, la profondità no: la sbarra si posa sulla pelle del dataset (BodyParts3D FJ2810, metà destra, fascia di ±24 cm) e affonda della percentuale scelta dello spessore dei tessuti sotto il contatto; la pelle è quella in piedi a braccia lungo i fianchi (non tiene conto di trapezi e deltoidi contratti né delle scapole addotte). Bilanciere e dischi secondo l'IPF Technical Rulebook 2026 (2.3–2.4): lunghezza 2,2 m, 1,31–1,32 m tra i collari, impugnatura 28–29 mm, manicotti 50–52 mm, bilanciere + collari 25 kg, tacche a 81 cm, dischi Ø ≤ 45 cm, ≥ 20 kg spessi ≤ 6 cm, ≤ 15 kg ≤ 3 cm, più pesanti all'interno; colori 25 rosso, 20 blu, 15 giallo; 25/20/15 kg Ø 45 cm, spessi 27/20/19 mm (Eleiko IPF); 10 kg Ø 325 mm verde, 5 kg Ø 228 mm bianco, 2,5 kg Ø 190 mm nero, 1,25 kg Ø 160 mm cromo (diametri XMARK e Strength Shop, colori Eleiko); collari e larghezza delle tacche stimati. Le braccia seguono il copione e restano tese: non impugnano il bilanciere (nel back squat spostano il baricentro di ~1 cm in avanti). <b>Equilibrio vincolato</b>: la correzione per portare il baricentro sul punto scelto si divide tra bacino, tronco, caviglia e braccia nelle proporzioni scelte; un compenso bloccato da un limite (es. caviglia a fine corsa) cede la sua quota agli altri.<br><br>
    <b>Braccia e presa</b>: la larghezza della presa è la distanza tra gli indici sulla sbarra (tacche a 81 cm); predefinita 75 cm nel low bar, 60 cm nell'high bar e 58 cm nel front (scelte nostre, regolabili). Gomito: asse di flessione per i centri di troclea e capitello, misurati sull'osso. L'ulna segue solo la flessione; il radio ruota attorno all'asse testa del radio – testa dell'ulna e porta con sé la mano. Nel low bar il polso si piega verso il dorso; con presa stretta non ci riesce e si raddrizza o si flette. <b>Front rack</b>: la sbarra sta sopra i deltoidi anteriori e contro la base del collo (spessori misurati su ossa e pelle BodyParts3D), tenuta dalle dita con il pollice dallo stesso lato, con l'omero quasi orizzontale in piedi; in buca i gomiti restano alti finché polso e gomito lo permettono. Protrazione delle clavicole regolabile: parte da 23°, valore <b>tarato sulle foto di riferimento</b> della presa, non un limite articolare da letteratura. L'unica misura trovata della protrazione massima dal riposo è 10 ± 2° (cadavere, braccio lungo il fianco: Peeters 2023); con le braccia sollevate in avanti non è stata trovata una misura. Con 23° l'angolo inferiore della scapola resta staccato dalle coste di 4-5 cm (limite noto). Estensione del polso nel front: limite passivo 84° uomini, 91° donne (84,3 ± 7,6 e 91,4 ± 5,7°, 20 atleti CrossFit, gomito esteso: Cejudo 2022). Gomito al massimo 155° (155,3 ± 8,3°, passivo, stesso studio). <b>Testa</b>: il collo recupera la parte scelta dell'inclinazione del torace, divisa in parti uguali su 8 livelli, fino all'estensione attiva media (57° uomini, 64° donne: Zárate-Tejero 2023).<br><br>
    <b>Tessuti molli (in sviluppo, si accendono in Regole → Corpo e tessuti molli)</b>: <b>limite attuale</b>: sono solo ingombro geometrico. Tubi rigidi; oltre la compressione scelta c'è uno stop secco (il ginocchio non si flette oltre, il tronco smette di inclinarsi). Non calcolano forze di contatto, resistenza elastica, lo scarico del momento sul ginocchio né il rimbalzo in risalita, e non si deformano. Stiamo sviluppando la versione con resistenza elastica: forza in funzione della compenetrazione, tarata sulla curva forza–flessione di Zelle 2007. Coscia, gamba e addome sono "tubi" ricavati dalla pelle del dataset (BodyParts3D FJ2810): sezioni perpendicolari all'osso con il raggio della pelle in 24 direzioni. Le circonferenze della pelle del dataset (coscia 62 cm, polpaccio 41, vita 87) corrispondono a un uomo di ~80 kg secondo ANSUR II. Le circonferenze per peso, statura, sesso e percentile vengono dalle regressioni log-log su ANSUR II (US Army 2012, 4.082 uomini e 1.986 donne, dati pubblici, openlab.psu.edu/ansur2; R² 0,71–0,86); i tubi si allargano in proporzione (l'addome con circonferenza vita ai lati e profondità vita davanti). Contatto = compenetrazione tra i tubi; compressione = compenetrazione divisa per lo spessore dei tessuti dei due lati (raggio meno 15 mm di osso). Taratura sull'uomo mediano di 80 kg: contatto coscia–polpaccio da ~123° e blocco a ~149° con compressione massima 50%; confronto: Zelle 2007 (Clin Biomech, PubMed 17512647: nessun contatto sotto 130°, flessione massima in squat 151,8°, forza 34% del peso per gamba); in un altro studio l'inizio nei maschi è a ~121° (J Biomech 2017). Per ottenerlo si escludono gli ultimi 10 cm di coscia e i primi 8 cm di gamba vicino al ginocchio, e i 16 cm prossimali di coscia e gli ultimi 10 cm di addome vicino all'inguine (lì la pelle si piega con l'articolazione): scelte di taratura. Il contatto addome–coscia non ha dati per lo squat (Singh 2013, J Appl Biomech, PubMed 23183157: obesi seduti, forza ~10% del peso): è una stima geometrica tarata solo perché l'uomo mediano di 80 kg non tocchi prima di ~120° di anca. Con "fermano": oltre il blocco il ginocchio si flette meno e il tronco si raddrizza (l'addome segue i segmenti lombari: si cerca l'inclinazione più alta con compressione entro il massimo); se poi il baricentro non arriva al punto scelto, compare l'avviso dell'equilibrio. I volumi visibili non si schiacciano: dove si toccano si vedono compenetrati (con compressione 50% anche 5-9 cm in un addome grande). ANSUR II sono militari: oltre ~124 kg (uomini) è un'estrapolazione; non distingue muscolo e grasso, per questo ci sono i percentili di cosce e addome.<br><br>
    Limiti: le mesh non hanno cartilagini né menischi (spazi lasciati vuoti); spalla con ritmo scapolo-omerale fisso.<br><br>
    BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.<br>Laboratorio squat v0 di Lorenzo Di Maio (@dmax23), codice MIT: github.com/dmax23-it/laboratorio-squat. Se lo usi per video o reel, citami: mi fa piacere.`;

  // ----- passare da un esercizio all'altro -----
  function usaRighe(r, modoPassaggio) {
    righe = r; sel = -1; tipoPasso = modoPassaggio === 'continua' ? 'continua' : 'fermate';
    disegnaCopione(); aggiornaChiavi(); disegnaPassaggio(); inPlay(false);
    if (es === 'stacco') staticoDaCopione();
    vaiA(0);
  }
  document.querySelectorAll('[data-copione-preset]').forEach(b => {
    b.onclick = () => {
      if (es !== 'stacco') return;
      usaRighe(daArray(COPIONI_STACCO[b.dataset.copionePreset]), 'continua');
    };
  });
  function disegnaPassaggio() { document.querySelectorAll('#passaggio button').forEach(b => b.classList.toggle('on', b.dataset.i === tipoPasso)); }
  document.querySelectorAll('#passaggio button').forEach(b => { b.onclick = () => { tipoPasso = b.dataset.i; disegnaPassaggio(); if (!play) vaiA(tCorr); }; });
  function dimentica(ist, conservaCalcoli = false) {
    // Tra fotogrammi si conservano solo risultati indicizzati da tutti gli ingressi (stacco),
    // volumi già costruiti e l'eventuale raccolta diagnostica. Al cambio di regola si svuotano anche i risultati.
    for (const k of Object.keys(ist)) if (k[0] === '_' && k !== '_volCh' &&
      !(conservaCalcoli && ['_pt', '_tt', '_terraSoluzione', '_staccoZ', '_dbgScan'].includes(k))) delete ist[k];
    for (const k of Object.keys(ist.misure)) delete ist.misure[k];
    ist.qEff = null;
  }

  function cambiaEsercizio(n) {
    if (!ESER[n]) return;
    if (n !== es) { Object.assign(ESER[es], { cfg: { A: cfg.A, B: cfg.B }, righe, tipoPasso, modo, t: tCorr }); }
    const e = ESER[n]; es = n; CH = e.CH; PRESET = PRESETS[n]; cfg.A = e.cfg.A; cfg.B = e.cfg.B; tipoPasso = e.tipoPasso; sel = -1;
    righe = e.righe || daArray(e.DEF); [IST.A, IST.B, PROVA].forEach(ist => dimentica(ist)); cContr = ''; pCorr = null;
    for (const k of [...ESER.squat.CH, 'altezza']) { cur[k].style.display = CH.includes(k) ? '' : 'none'; if (CH.includes(k)) { const i = cur[k].querySelector('input'); i.min = e.RANGE[k][0]; i.max = e.RANGE[k][1]; } }
    document.querySelectorAll('#esercizi button').forEach(b => b.classList.toggle('on', b.dataset.e === n));
    document.querySelectorAll('[data-es]').forEach(d => { d.style.display = d.dataset.es === n ? '' : 'none'; });
    document.getElementById('colonne').textContent = ['tempo', ...CH].join(' | ');
    document.getElementById('note').innerHTML = (n === 'stacco' ? NOTA_STACCO + '<br><br>' : '') + NOTA;
    disegnaCopione(); aggiornaChiavi(); disegnaPassaggio(); disegnaPreset(); disegnaRegole(); disegnaArchivio();
    if (es === 'stacco') staticoDaCopione();
    tCorr = Math.min(e.t || 0, chiavi[chiavi.length - 1].t);
    modo = e.modo; vaiA(tCorr); scegliModo(e.modo); vista(vistaCorr); evidenzia();
    if (location.hash.slice(1) !== n && (location.hash || n !== 'squat')) try { history.replaceState(null, '', '#' + n); } catch (x) { }
  }
  document.querySelectorAll('#esercizi button').forEach(b => { b.onclick = () => { if (b.dataset.e !== es) cambiaEsercizio(b.dataset.e); }; });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (ESER[h] && h !== es) cambiaEsercizio(h); });

  // ----- archivio: copioni e preset salvati nel browser, esportabili in un file (formato descritto in FORMATO_COPIONE.md) -----
  const FORMATO = 'laboratorio-movimento/1', CHIAVE = 'labMovimentoArchivio', MAX_RIGHE = 5000;
  const ARCH = { copioni: [], preset: [] };
  const elTesto = document.getElementById('archTesto');
  const dire = (t, err) => { for (const id of ['archMsg', 'copMsg', 'preMsg']) { const e = document.getElementById(id); e.textContent = t; e.classList.toggle('err', !!err); } };
  function salvaArchivio() { try { localStorage.setItem(CHIAVE, JSON.stringify(pacchetto())); return true; } catch (e) { return false; } }
  const pacchetto = () => ({ formato: FORMATO, tipo: 'archivio', copioni: ARCH.copioni, preset: ARCH.preset });
  const nomeOk = n => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  function pulisciRegole(e, r) {      // solo regole conosciute, dentro i limiti dei cursori
    const out = { ...Object.values(PRESETS[e])[0] };
    for (const q of REGOLE) { if (!q.k || !vale(q, e) || !r || !Object.prototype.hasOwnProperty.call(r, q.k)) continue;
      const v = r[q.k]; if (q.scelte) { if (q.scelte.some(x => x[0] === v)) out[q.k] = v; } else if (typeof v === 'number' && Number.isFinite(v)) out[q.k] = clamp(v, q.min, q.max); }
    return out;
  }
  function pulisciCopione(o) {
    const e = o.esercizio; if (!Object.prototype.hasOwnProperty.call(ESER, e)) throw `esercizio "${e}" sconosciuto (servono squat o stacco)`;
    const can = Array.isArray(o.canali) ? o.canali : ESER[e].CH, dove = ESER[e].CH.map(n => can.indexOf(n));
    ESER[e].CH.forEach((n, i) => { if (dove[i] < 0 && n !== 'braccia' && !(e === 'stacco' && n === 'altezza')) throw `manca il canale "${n}"`; });
    if (!Array.isArray(o.righe) || o.righe.length < 2) throw 'servono almeno 2 righe';
    if (o.righe.length > MAX_RIGHE) throw `troppe righe (massimo ${MAX_RIGHE})`;
    const righe = o.righe.map((r, i) => {
      if (!Array.isArray(r) || typeof r[0] !== 'number' || !Number.isFinite(r[0]) || r[0] < 0) throw `riga ${i + 1}: tempo non valido`;
      return [r[0], ...ESER[e].CH.map((n, j) => { const v = dove[j] < 0 ? null : r[dove[j] + 1];
        if (v === null || (v === 'terra' && e === 'stacco')) return v;
        if (typeof v !== 'number' || !Number.isFinite(v)) throw `riga ${i + 1}: ${n} non è un numero`;
        return clamp(v, ...ESER[e].RANGE[n]); })];
    }).sort((a, b) => a[0] - b[0]);
    if (righe[righe.length - 1][0] <= righe[0][0]) throw 'i tempi sono tutti uguali';
    return { formato: FORMATO, tipo: 'copione', nome: nomeOk(o.nome) || 'Senza nome', esercizio: e, passaggio: ['fermate', 'continua'].includes(o.passaggio) ? o.passaggio : ESER_INTERP[e], canali: [...ESER[e].CH], righe };
  }
  function pulisciPreset(o) {
    const e = o.esercizio; if (!Object.prototype.hasOwnProperty.call(ESER, e)) throw `esercizio "${e}" sconosciuto (servono squat o stacco)`;
    if (!o.regole || typeof o.regole !== 'object') throw 'mancano le regole';
    return { formato: FORMATO, tipo: 'preset', nome: nomeOk(o.nome) || 'Senza nome', esercizio: e, regole: pulisciRegole(e, o.regole) };
  }
  const copioneCorrente = nome => pulisciCopione({ nome, esercizio: es, passaggio: tipoPasso, canali: CH, righe: righe.map(r => [r.t, ...CH.map(n => r.v[n] === TERRA ? 'terra' : r.v[n])]) });
  function usaCopione(o) {
    if (o.esercizio !== es) cambiaEsercizio(o.esercizio);
    usaRighe(daArray(o.righe.map(r => r.map(v => v === 'terra' ? TERRA : v))), o.passaggio);
  }
  const stesso = (a, b) => a.nome === b.nome && a.esercizio === b.esercizio;
  function metti(lista, o) { const i = lista.findIndex(x => stesso(x, o)); if (i >= 0) lista[i] = o; else lista.push(o); }
  function scarica(o, nome) {
    const t = JSON.stringify(o, null, 1).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (m, x) => '[' + x.replace(/\s*\n\s*/g, ' ') + ']');
    elTesto.value = t;
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([t], { type: 'application/json' }));
    a.href = u; a.download = (nome.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'copione') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    dire('File esportato. Se il download non parte (succede dentro claude.ai), copia il testo da "Archivio: esporta e importa".');
  }
  function disegnaLista(el, lista, usa) {
    el.innerHTML = '';
    const ora = lista.filter(o => o.esercizio === es);
    if (!ora.length) { const p = document.createElement('div'); p.className = 'sub'; p.textContent = `Niente di salvato per ${es === 'squat' ? 'lo squat' : 'lo stacco'}.`; el.appendChild(p); }
    for (const o of ora) {
      const d = document.createElement('div'); d.className = 'arch';
      const b = document.createElement('button'); b.textContent = o.nome; b.title = 'Usa'; b.onclick = () => { usa(o); dire(`"${o.nome}" caricato.`); };
      const g = document.createElement('button'); g.textContent = 'Esporta'; g.onclick = () => scarica(o, `${o.tipo}-${o.esercizio}-${o.nome}`);
      const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Elimina';
      conferma(x, 'Elimina?', () => { lista.splice(lista.indexOf(o), 1); salvaArchivio(); disegnaArchivio(); dire(`"${o.nome}" eliminato.`); });
      d.append(b, g, x); el.appendChild(d);
    }
  }
  function disegnaArchivio() {
    disegnaLista(document.getElementById('copLista'), ARCH.copioni, usaCopione);
    disegnaLista(document.getElementById('preLista'), ARCH.preset, o => applicaPreset(scheda, o.nome, o.regole));
    const n = (l, e) => l.filter(o => o.esercizio === e).length;
    document.getElementById('archConta').textContent = `Copioni: ${n(ARCH.copioni, 'squat')} squat, ${n(ARCH.copioni, 'stacco')} stacco. Preset: ${n(ARCH.preset, 'squat')} squat, ${n(ARCH.preset, 'stacco')} stacco.`;
  }
  function salvaCon(campo, bottone, lista, crea, prima) {      // nome già usato: il pulsante chiede un secondo tocco
    const inp = document.getElementById(campo), b = document.getElementById(bottone), t0 = b.textContent; let pronto = '';
    const pulisci = () => { pronto = ''; b.textContent = t0; b.classList.remove('sicuro'); };
    inp.oninput = pulisci;
    inp.onkeydown = e => { if (e.key === 'Enter') b.click(); };
    b.onclick = () => {
      const nome = nomeOk(inp.value); if (!nome) { dire('Scrivi prima un nome.', true); inp.focus(); return; }
      try {
        const o = crea(nome);
        if (lista.some(x => stesso(x, o)) && pronto !== nome) { pronto = nome; b.textContent = 'Esiste già: sovrascrivi?'; b.classList.add('sicuro'); return; }
        metti(lista, o); if (prima) prima(o); const ok = salvaArchivio(); pulisci(); inp.value = ''; disegnaArchivio();
        dire(ok ? `"${nome}" salvato in questo browser.` : `"${nome}" c'è finché non chiudi la pagina: questo browser non permette di salvare. Esportalo.`, !ok);
      } catch (e) { dire('Non salvato: ' + (e.message || e), true); }
    };
  }
  salvaCon('copNome', 'copSalva', ARCH.copioni, n => { if (elErr.textContent) throw elErr.textContent; return copioneCorrente(n); });
  salvaCon('preNome', 'preSalva', ARCH.preset, n => { if (PRESET[n]) throw `"${n}" è un preset di base, scegli un altro nome`; return pulisciPreset({ nome: n, esercizio: es, regole: cfg[scheda] }); }, o => { cfg[scheda].preset = o.nome; disegnaRegole(); });
  function leggiPacchetto(t) {      // tutto o niente: se una voce è sbagliata non si importa nulla
    const o = typeof t === 'string' ? JSON.parse(t) : t;
    if (!o || typeof o !== 'object' || o.formato !== FORMATO) throw `non è un file del laboratorio (manca "formato": "${FORMATO}")`;
    const voci = o.tipo === 'archivio' ? [...(o.copioni || []).map(x => ({ ...x, tipo: 'copione' })), ...(o.preset || []).map(x => ({ ...x, tipo: 'preset' }))] : [o];
    return voci.map(v => { if (v.tipo === 'copione') return pulisciCopione(v); if (v.tipo === 'preset') return pulisciPreset(v); throw `tipo "${v.tipo}" sconosciuto`; });
  }
  function importa(t) {
    try {
      const voci = leggiPacchetto(t); let rinominate = 0;
      for (const v of voci) {      // un nome già presente non sovrascrive: si aggiunge un numero
        const l = v.tipo === 'copione' ? ARCH.copioni : ARCH.preset, n0 = v.nome; let i = 2;
        const preso = () => l.some(x => stesso(x, v)) || (v.tipo === 'preset' && PRESETS[v.esercizio][v.nome]);
        if (l.some(x => JSON.stringify(x) === JSON.stringify(v))) continue;
        while (preso()) { v.nome = `${n0} (${i++})`; rinominate++; } l.push(v);
      }
      const ok = salvaArchivio(); disegnaArchivio();
      if (voci.length === 1) { if (voci[0].tipo === 'copione') usaCopione(voci[0]); else { if (voci[0].esercizio !== es) cambiaEsercizio(voci[0].esercizio); applicaPreset(scheda, voci[0].nome, voci[0].regole); } }
      dire((voci.length === 1 ? `"${voci[0].nome}" importato e caricato.` : `${voci.length} voci importate.`) + (rinominate ? ' I nomi già usati hanno un numero in più.' : '') + (ok ? '' : ' Questo browser non permette di salvare: spariscono alla chiusura.'));
      return true;
    } catch (e) { dire('Non importato: ' + (e instanceof SyntaxError ? 'il testo non è JSON valido' : e.message || e), true); return false; }
  }
  document.getElementById('archTutto').onclick = () => scarica(pacchetto(), 'archivio-laboratorio');
  document.getElementById('archCopia').onclick = async () => { const t = JSON.stringify(pacchetto(), null, 1); if (!elTesto.value.trim()) elTesto.value = t; try { await navigator.clipboard.writeText(elTesto.value); dire('Testo copiato.'); } catch (e) { elTesto.select(); dire('Copia non permessa qui: il testo è selezionato, copialo a mano.', true); } };
  document.getElementById('archIncolla').onclick = () => { if (elTesto.value.trim()) importa(elTesto.value); else dire('Incolla prima il testo nel riquadro.', true); };
  const elFile = document.getElementById('archFile');
  document.getElementById('archApri').onclick = () => elFile.click();
  elFile.onchange = async () => { const f = elFile.files[0]; elFile.value = ''; if (!f) return; if (f.size > 5e6) { dire('File troppo grande (massimo 5 MB).', true); return; } importa(await f.text()); };
  try { const t = localStorage.getItem(CHIAVE); if (t) for (const v of leggiPacchetto(t)) (v.tipo === 'copione' ? ARCH.copioni : ARCH.preset).push(v); } catch (e) { try { localStorage.setItem(CHIAVE + '_illeggibile', localStorage.getItem(CHIAVE)); } catch (x) { } dire('L\'archivio salvato in questo browser non si legge: ne ho tenuta una copia a parte.', true); }

  // ----- nuovo nucleo statico/dinamico dello stacco -----
  // Questo primo passaggio è isolato dal playback: costruisce una posa completa
  // e la rifiuta se la catena mano–sbarra non è chiusa. Il collegamento alla UI
  // avverrà solo dopo i test numerici e visivi.
  const STATICO = { A: [], B: [], chiave: '' };
  function posaStaticaStacco(comandi, k = 'A') {
    const c = { ...cfg[k], motoreStacco: 'risolutore', ...(Number.isFinite(comandi.stile) ? { stileStacco: clamp(comandi.stile, 0, 1) } : {}) }, ist = IST[k];
    // Ogni riga è un modello indipendente: nessuna coordinata della sbarra,
    // cache dell'equilibrio o soluzione della riga precedente può entrarci.
    ist._staccoZ = { chiave: '', z: null }; ist._pt = {}; ist._tt = {}; ist._cav = undefined; ist._barra = null;
    const p = { ...comandi, t: undefined, _manuale: true };
    if (!Number.isFinite(p.altezza)) p.altezza = p.tempo <= 0 ? 0 : null;
    posaModello(p, ist, c);
    const m = ist.misure || {}, dx = m.dx || {}, sx = m.sx || {};
    const presa = Math.max(Math.abs(dx.presa || 0), Math.abs(sx.presa || 0));
    const barra = ist._barra;
    // La chiusura geometrica usa una tolleranza numerica di 2 mm: non modifica
    // ossa, braccia o presa e impedisce di rifiutare una soluzione per l'errore
    // di discretizzazione della ricerca.
    const valida = !!barra && Number.isFinite(presa) && presa <= 2 && !m.sottoTerra && Number.isFinite(m.barra_y);
    const quota = Number.isFinite(comandi.altezza) ? comandi.altezza : null;
    const avvisi = [presa > 2 ? `presa fuori di ${presa.toFixed(1)} mm` : '', m.sottoTerra ? 'sbarra sotto terra' : '', m.bar_fuori ? 'baricentro fuori dal piede' : ''].filter(Boolean);
    return { valida, posa: { caviglia: ist.qEff?.caviglia, ginocchio: ist.qEff?.ginocchio, tronco: ist.qEff?.tronco, altezza: quota, z: barra?.z ?? null }, controlli: { presa, sottoTerra: !!m.sottoTerra, scivola: m.barra_scivola || 0, baricentro: m.bar_perc, fuori: !!m.bar_fuori, avvisi } };
  }
  function risolviCopioneStatico(righeTesto, k = 'A') {
    const righe0 = Array.isArray(righeTesto) ? righeTesto : [];
    const out = righe0.map((r, i) => { const q = { tempo: r[0], caviglia: r[1], ginocchio: r[2], tronco: r[3], altezza: r[4], stile: r[5] }; const x = posaStaticaStacco(q, k); return { indice: i, tempo: q.tempo, ...x }; });
    STATICO[k] = out; return out;
  }
  function interpolaPoseStatiche(t, k = 'A') {
    const a = STATICO[k] || []; if (!a.length) return null;
    let i = 0; while (i < a.length - 2 && t > a[i + 1].tempo) i++;
    const u = clamp((t - a[i].tempo) / Math.max(a[i + 1].tempo - a[i].tempo, 1e-6), 0, 1), s = liscio(u), x = { tempo: t, valida: a[i].valida && a[i + 1].valida };
    for (const n of ['caviglia', 'ginocchio', 'tronco', 'altezza', 'z']) { const av = a[i].posa[n], bv = a[i + 1].posa[n]; x[n] = Number.isFinite(av) && Number.isFinite(bv) ? av + (bv - av) * s : null; }
    return x;
  }

  function avvia() { velocita(UI.vel ?? 1); adatta(); cambiaEsercizio(ESER[location.hash.slice(1)] ? location.hash.slice(1) : 'squat'); tPrec = performance.now(); }

  window.squat = {
    esercizio: n => { if (n) cambiaEsercizio(n); return es; }, velocita: v => { if (v) velocita(v); return vel; }, archivio: () => ARCH, importa, esportaCopione: () => copioneCorrente('prova'), usaCopione, ESER, pulisciRegole,
    centro: D.centro, R0, cfg, PRESET, chiavi: () => chiavi, vista, vistaSu, vistaVideo, vaiA, inPlay,
    modo: scegliModo, preset: (k, n) => applicaPreset(k, n, PRESET[n]),
    risolviStatico: (righe, k = 'A') => risolviCopioneStatico(righe, k), interpolaStatico: (t, k = 'A') => interpolaPoseStatiche(t, k), statiche: () => STATICO,
    imposta: (k, o) => applicaPreset(k, null, o),
    prova: (g, t) => posaTutto({ ginocchio: g, tronco: t }), contributi: (o = {}) => contributi({ ...cfg.A, ...o }), profilo: i => [profiloGambe.dbg.zt[i], profiloGambe.dbg.teso[i]],
    get misure() { return IST.A.misure; }, scap: SCAP, escl: o => { Object.assign(ESCL, o); IST.A._limT = null; rifai(); }, barra0: (k, c = {}) => ['dx', 'sx'].map(s => BARRA[k](s, c).P.toArray()), centro: () => D.centro, mano0: () => ({ polso0: MANO.dx.polso0, dev0: MANO.dx.dev0, ang: MANO.dx.dita.map(d => d.riposo) }), scan: () => { IST.A._dbgScan = []; IST.A._th = {}; rifai(); const r = IST.A._dbgScan; IST.A._dbgScan = null; return r; }, posti: () => Object.fromEntries(Object.entries(IST.A.posti).map(([k, v]) => [k, v.toArray()])), misureB: () => IST.B.misure,
    segmenti: () => Object.fromEntries(Object.entries(IST.A.SEG).map(([k, g]) => [k, g.children.map(m => m.userData.f)])),
    matrici: (k = 'A') => Object.fromEntries(Object.entries(IST[k].SEG).map(([n, g]) => [n, g.matrix.elements.slice()])),
  };
  avvia();
  (function ciclo() {
    const ora = performance.now(), dt = (ora - tPrec) / 1000; tPrec = ora;
    if (play) vaiA((tCorr + dt * vel) % Math.max(0.01, chiavi[chiavi.length - 1].t));
    controls.update(); disegna(); requestAnimationFrame(ciclo);
  })();
})();
