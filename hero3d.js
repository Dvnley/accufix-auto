/* Accufix Auto homepage hero: a wireframe supercar on a turntable with light-trail swooshes.
   Built from code (no model file): the body is lofted from cross-sections, drawn as glowing scan lines
   over a dark metallic shell. Needs three.js r128 (loaded before this file). */
(() => {
  const cv = document.getElementById('scene');
  if (!cv || !window.THREE) return;
  const T = window.THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scene = new T.Scene();
  scene.fog = new T.Fog(0x0a0c0f, 8, 24);
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 120);

  scene.add(new T.HemisphereLight(0x8fb8ff, 0x0a0c0f, 0.55));
  const key = new T.DirectionalLight(0xffffff, 1.1); key.position.set(4, 7, 5); scene.add(key);
  const rimR = new T.PointLight(0xff2a3a, 2.2, 14); rimR.position.set(-4, 1.6, -3); scene.add(rimR);
  const rimB = new T.PointLight(0x6cc7ff, 1.2, 14); rimB.position.set(4, 1.2, -4); scene.add(rimB);

  /* ---------- body: cross-sections from nose (+x) to tail (-x) ----------
     x, bottom y, bottom half-width, side y, side half-width, shoulder y, shoulder half-width, roof-edge y, roof-edge half-width, top y */
  const ST = [
    [2.34, .20, .56, .26, .66, .31, .62, .325, .42, .33],
    [2.18, .16, .78, .26, .88, .39, .84, .41, .56, .42],
    [1.90, .14, .88, .29, .97, .49, .93, .51, .60, .52],
    [1.45, .14, .91, .31, 1.00, .58, .96, .60, .62, .61],
    [1.00, .14, .92, .33, 1.00, .65, .96, .68, .62, .69],
    [0.62, .14, .93, .33, 1.00, .69, .95, .80, .60, .83],
    [0.25, .14, .93, .33, 1.00, .73, .95, 1.00, .56, 1.04],
    [-0.20, .14, .93, .34, 1.00, .76, .95, 1.10, .54, 1.14],
    [-0.70, .14, .94, .35, 1.01, .80, .97, 1.05, .60, 1.08],
    [-1.15, .14, .95, .37, 1.03, .84, .99, .95, .76, .97],
    [-1.60, .15, .95, .39, 1.03, .86, .99, .90, .82, .91],
    [-2.05, .18, .90, .41, .98, .85, .94, .87, .80, .88],
    [-2.34, .25, .78, .43, .86, .79, .82, .81, .68, .82]
  ];
  const SUB = 6;
  const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
  const rows = [];
  for (let i = 0; i < ST.length - 1; i++) {
    const a = ST[Math.max(0, i - 1)], b = ST[i], c = ST[i + 1], d = ST[Math.min(ST.length - 1, i + 2)];
    for (let s = 0; s < SUB; s++) { const t = s / SUB; rows.push(b.map((_, k) => cr(a[k], b[k], c[k], d[k], t))); }
  }
  rows.push(ST[ST.length - 1]);
  // one cross-section ring (closed, symmetric): bottom → side → shoulder → roof → over the top → other side
  const ring = r => {
    const [x, yb, wb, ys, ws, yS, wS, yR, wR, yT] = r;
    const half = [[0, yb], [wb, yb], [ws, ys], [(ws + wS) / 2 + .01, (ys + yS) / 2], [wS, yS], [(wS + wR) / 2, (yS + yR) / 2 + .02], [wR, yR], [wR * .55, yR + (yT - yR) * .8], [0, yT]];
    const pts = half.map(([z, y]) => [x, y, z]);
    for (let k = half.length - 2; k >= 1; k--) pts.push([x, half[k][1], -half[k][0]]);
    return pts;
  };
  const R = rows.map(ring), N = R[0].length;
  const pos = [], idx = [];
  R.forEach(rp => rp.forEach(p => pos.push(...p)));
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) {
    const a = i * N + k, b = i * N + (k + 1) % N, c = (i + 1) * N + k, d = (i + 1) * N + (k + 1) % N;
    idx.push(a, c, b, b, c, d);
  }
  // caps
  [0, R.length - 1].forEach((ri, n) => {
    const cx = R[ri].reduce((s, p) => s + p[0], 0) / N, cy = R[ri].reduce((s, p) => s + p[1], 0) / N;
    const ci = pos.length / 3; pos.push(cx, cy, 0);
    for (let k = 0; k < N; k++) { const a = ri * N + k, b = ri * N + (k + 1) % N; if (n === 0) idx.push(ci, b, a); else idx.push(ci, a, b); }
  });
  const bodyGeo = new T.BufferGeometry();
  bodyGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  bodyGeo.setIndex(idx); bodyGeo.computeVertexNormals();

  const car = new T.Group(); scene.add(car);
  const shell = new T.Mesh(bodyGeo, new T.MeshStandardMaterial({ color: 0x0c1116, metalness: 0.85, roughness: 0.32, transparent: true, opacity: 0.95 }));
  car.add(shell);

  // scan lines: lengthwise along each ring point, and a ring every few slices
  const lineSet = (pick, color, opacity) => {
    const v = [];
    pick(v);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    const m = new T.LineBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false });
    const l = new T.LineSegments(g, m); car.add(l); return l;
  };
  const off = 1.004; // sit lines a hair outside the shell
  const P = (i, k) => { const p = R[i][k]; return [p[0], p[1] * (k === 0 ? 1 : 1) + .002, p[2] * off]; };
  lineSet(v => { for (let k = 0; k < N; k++) for (let i = 0; i < R.length - 1; i++) v.push(...P(i, k), ...P(i + 1, k)); }, 0x8fd3ff, 0.32);
  lineSet(v => { for (let i = 0; i < R.length; i += 2) for (let k = 0; k < N; k++) v.push(...P(i, k), ...P(i, (k + 1) % N)); }, 0x8fd3ff, 0.18);
  // feature lines: shoulder in white, lower side in red
  const feat = (k, color, op) => lineSet(v => { for (let i = 0; i < R.length - 1; i++) { v.push(...P(i, k), ...P(i + 1, k)); const m = N - k; v.push(...P(i, m), ...P(i + 1, m)); } }, color, op);
  feat(4, 0xffffff, 0.9); feat(2, 0xff3344, 0.85); feat(6, 0xcfe9ff, 0.7);

  // glass: dark tinted panels over the greenhouse
  const glassRows = rows.map((r, i) => [r, i]).filter(([r]) => r[0] < 0.95 && r[0] > -1.05).map(x => x[1]);
  if (glassRows.length > 1) {
    const gp = [], gi = [];
    glassRows.forEach(i => { [4, 5, 6, 7, 8, N - 7, N - 6, N - 5, N - 4].forEach(k => { const p = R[i][k]; gp.push(p[0], p[1] + .003, p[2] * 1.002); }); });
    const M = 9;
    for (let a = 0; a < glassRows.length - 1; a++) for (let k = 0; k < M - 1; k++) { const p0 = a * M + k, p1 = p0 + 1, p2 = p0 + M, p3 = p2 + 1; gi.push(p0, p2, p1, p1, p2, p3); }
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); gg.setIndex(gi); gg.computeVertexNormals();
    car.add(new T.Mesh(gg, new T.MeshStandardMaterial({ color: 0x0a1a28, metalness: 1, roughness: 0.05, transparent: true, opacity: 0.55, side: T.DoubleSide })));
  }

  // wheels
  const wheels = [];
  const wheel = (x, z) => {
    const w = new T.Group(); w.position.set(x, .36, z * 1.0);
    const tire = new T.Mesh(new T.TorusGeometry(.29, .075, 12, 40), new T.MeshStandardMaterial({ color: 0x07090b, roughness: .9 }));
    w.add(tire);
    const tireLines = new T.LineSegments(new T.EdgesGeometry(new T.TorusGeometry(.29, .075, 6, 40), 20), new T.LineBasicMaterial({ color: 0x6f8aa0, transparent: true, opacity: .35 }));
    w.add(tireLines);
    const rim = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, b = a + .18; rim.push(Math.cos(a) * .06, Math.sin(a) * .06, 0, Math.cos(b) * .22, Math.sin(b) * .22, 0); }
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, b = (i + 1) / 48 * Math.PI * 2; rim.push(Math.cos(a) * .225, Math.sin(a) * .225, 0, Math.cos(b) * .225, Math.sin(b) * .225, 0); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rim, 3));
    const spokes = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xdfe8ef, transparent: true, opacity: .85 }));
    spokes.position.z = z > 0 ? .07 : -.07; w.add(spokes);
    const cal = new T.Mesh(new T.BoxGeometry(.12, .06, .04), new T.MeshBasicMaterial({ color: 0xe0202f }));
    cal.position.set(-.08, .14, z > 0 ? .04 : -.04); cal.rotation.z = .5; w.add(cal);
    car.add(w); wheels.push(spokes);
    // arch outline
    const arc = [];
    for (let i = 0; i < 30; i++) { const a = Math.PI * i / 30, b = Math.PI * (i + 1) / 30; arc.push(x + Math.cos(a) * .43, .36 + Math.sin(a) * .43, z * 1.02, x + Math.cos(b) * .43, .36 + Math.sin(b) * .43, z * 1.02); }
    const ag = new T.BufferGeometry(); ag.setAttribute('position', new T.Float32BufferAttribute(arc, 3));
    car.add(new T.LineSegments(ag, new T.LineBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: .6, blending: T.AdditiveBlending })));
  };
  [[1.45, 1], [1.45, -1], [-1.45, 1], [-1.45, -1]].forEach(([x, z]) => wheel(x, z));

  // lights
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
  })();
  const glow = (x, y, z, color, s) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); sp.position.set(x, y, z); sp.scale.set(s, s * .55, 1); car.add(sp); };
  [-1, 1].forEach(z => {
    const hl = new T.Mesh(new T.BoxGeometry(.06, .025, .34), new T.MeshBasicMaterial({ color: 0xffffff })); hl.position.set(2.2, .37, z * .52); hl.rotation.y = z * .25; car.add(hl);
    glow(2.26, .37, z * .52, 0xcfeaff, .9);
  });
  const tail = new T.Mesh(new T.BoxGeometry(.03, .04, 1.5), new T.MeshBasicMaterial({ color: 0xff2233 })); tail.position.set(-2.33, .72, 0); car.add(tail);
  glow(-2.4, .72, .55, 0xff2233, .8); glow(-2.4, .72, -.55, 0xff2233, .8);

  // floor: grid, turntable ring, soft glow under the car
  const grid = new T.GridHelper(60, 120, 0x2a3644, 0x151b22); grid.material.transparent = true; grid.material.opacity = .55; scene.add(grid);
  const floorGlow = new T.Mesh(new T.PlaneGeometry(9, 6), new T.MeshBasicMaterial({ map: glowTex, color: 0xe0202f, transparent: true, opacity: .12, blending: T.AdditiveBlending, depthWrite: false }));
  floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.y = .005; scene.add(floorGlow);
  const shadow = new T.Mesh(new T.PlaneGeometry(5.6, 2.6), new T.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: .9, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .01; car.add(shadow);
  const ringPts = []; for (let i = 0; i <= 160; i++) { const a = i / 160 * Math.PI * 2; ringPts.push(new T.Vector3(Math.cos(a) * 3.1, .012, Math.sin(a) * 3.1)); }
  scene.add(new T.Line(new T.BufferGeometry().setFromPoints(ringPts), new T.LineBasicMaterial({ color: 0xff3344, transparent: true, opacity: .45 })));

  /* ---------- swooshes: light trails that sweep around the car ---------- */
  const swooshMat = (color, speed, len) => new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new T.Color(color) }, uSpeed: { value: speed }, uLen: { value: len } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uTime; uniform vec3 uColor; uniform float uSpeed; uniform float uLen; varying vec2 vUv;' +
      'void main(){ float t = fract(vUv.x - uTime*uSpeed); float head = smoothstep(1.0, 0.985, t); float tail = smoothstep(1.0-uLen, 1.0, t);' +
      ' float a = tail*head; float core = 1.0 - abs(vUv.y-0.5)*2.0; gl_FragColor = vec4(uColor*(1.2+core), a*(0.35+0.65*core)); }',
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
  });
  const swooshes = [];
  const swoosh = (rx, rz, y0, amp, tilt, color, speed, len, r, phase) => {
    const pts = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 2 + phase; pts.push(new T.Vector3(Math.cos(a) * rx, y0 + Math.sin(a * 2 + phase) * amp, Math.sin(a) * rz)); }
    const curve = new T.CatmullRomCurve3(pts, true);
    const m = new T.Mesh(new T.TubeGeometry(curve, 400, r, 6, true), swooshMat(color, speed, len));
    m.rotation.z = tilt; scene.add(m); swooshes.push(m);
  };
  swoosh(3.4, 2.3, .55, .22, .05, 0xff3344, .16, .45, .018, 0);
  swoosh(3.8, 2.7, .95, .35, -.08, 0xd8f0ff, .11, .35, .012, 2.1);
  swoosh(3.1, 2.0, .25, .10, .02, 0xff6b4a, .22, .25, .010, 4.0);

  /* ---------- camera, framing, parallax ---------- */
  let W = 1, H = 1, px = 0, py = 0, tx = 0, ty = 0, sy = 0;
  const frame = () => {
    const aspect = W / H, phone = W < 761;
    const fovV = cam.fov * Math.PI / 180;
    const needH = Math.max(3.6, (phone ? 6.4 : 7.2) / aspect);
    const dist = Math.max(phone ? 8 : 11, needH / (2 * Math.tan(fovV / 2)) * (phone ? 0.92 : 1.42));
    const k = Math.min(1, sy / Math.max(1, H));
    const az = 0.62 + tx * 0.35, el = 0.16 + k * 0.22 - ty * 0.08;
    cam.position.set(Math.sin(az) * dist * Math.cos(el), .55 + Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
    cam.lookAt(0, .55, 0);
    // shift the picture: car to the lower right on wide screens, lower middle on phones
    if (phone) cam.setViewOffset(W, H, 0, -H * 0.3, W, H);
    else cam.setViewOffset(W, H, -W * 0.25, -H * 0.2, W, H);
    scene.fog.near = dist - 2; scene.fog.far = dist + 16;
  };
  const resize = () => {
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); frame();
  };
  addEventListener('resize', () => { resize(); if (still) draw(0); });
  addEventListener('scroll', () => { sy = scrollY; if (still) { frame(); draw(0); } }, { passive: true });
  if (!still && matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; }, { passive: true });

  let visible = true, last = performance.now(), time = 0, spin = -0.5;
  const draw = dt => {
    time += dt;
    if (!still) { spin += dt * 0.32; tx += (px - tx) * .05; ty += (py - ty) * .05; }
    car.rotation.y = spin;
    wheels.forEach(w => { w.rotation.z -= dt * 1.6; });
    swooshes.forEach(s => { s.material.uniforms.uTime.value = time; });
    frame();
    renderer.render(scene, cam);
  };
  const loop = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (visible) draw(dt);
    requestAnimationFrame(loop);
  };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; last = performance.now(); }).observe(cv);
  resize();
  if (still) { time = 2; draw(0); } else requestAnimationFrame(loop);
  document.documentElement.classList.add('has3d');
})();
