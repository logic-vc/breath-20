/* 숨결 — 3D 폐·횡격막 모형 (WebGL, 외부 라이브러리 없음)
   - 날숨 모양과 들숨 모양을 만들어 두고 level(0~1)로 사이를 잇는다
   - 쓰는 법: const m = Lung3D.create(담을칸); m.setLevel(0.5); m.destroy();
   - WebGL을 못 쓰면 create 가 null 을 돌려준다 → 부르는 쪽에서 기존 그림을 쓴다
   - 쓰던 중 그래픽이 끊겨 돌아오지 않으면 onFail 을 부른다. 갈비뼈는 ribs: false 로 끈다
   - 좌표: x 오른쪽, y 위, z 앞. 움직임 폭은 보기 좋게 정한 값이고 실제 측정값이 아니다 */
(function () {
  'use strict';

  /* ---- 모양 (앞에서 본 외곽선, 위에서 시작해 안쪽 → 바닥 → 바깥쪽) ---- */
  const LEFT = {
    ex: [[-.68, 1.62], [-.38, 1.4], [-.27, .95], [-.12, .45], [-.07, 0], [-.1, -.45], [-.28, -.82], [-.7, -1.02], [-1.25, -1.5], [-1.68, -1.95], [-1.95, -1.85], [-2.06, -1.05], [-1.98, -.2], [-1.72, .6], [-1.28, 1.3]],
    inh: [[-.70, 1.69], [-.36, 1.45], [-.25, .9], [-.08, .3], [-.05, -.4], [-.10, -1.1], [-.30, -1.65], [-.8, -1.9], [-1.5, -2.2], [-1.95, -2.32], [-2.25, -2.0], [-2.33, -1.1], [-2.22, -.2], [-1.9, .6], [-1.4, 1.35]],
  };
  const RIGHT = {
    ex: [[.68, 1.58], [.42, 1.35], [.3, .9], [.14, .5], [.1, .1], [.17, -.3], [.28, -.62], [.3, -.88], [.6, -.98], [1.15, -1.4], [1.65, -1.97], [1.95, -1.85], [2.07, -1.05], [1.97, -.1], [1.72, .6], [1.28, 1.25]],
    inh: [[.70, 1.65], [.40, 1.4], [.28, .9], [.10, .4], [.07, -.1], [.18, -.7], [.32, -1.1], [.31, -1.55], [.55, -1.82], [1.3, -2.12], [1.9, -2.33], [2.25, -2.05], [2.34, -1.1], [2.2, -.1], [1.9, .6], [1.4, 1.3]],
  };
  // 폐 꼭대기와 횡격막 가장자리는 거의 고정하고 가운데 돔만 오르내린다(전체가 커졌다 작아지는 느낌을 막는다)
  // 횡격막 윗면: y = top - drop * (x / half)^2
  const DOME = { ex: { top: -.92, drop: 1.8, half: 2.12, thick: .7, depth: 1.0 }, inh: { top: -1.97, drop: .8, half: 2.22, thick: .54, depth: 1.05 } };

  /* 닫힌 Catmull-Rom 곡선 위의 점 */
  function curve(pts, t) {
    const n = pts.length, f = t * n, i = Math.floor(f), s = f - i;
    const P = (k) => pts[(k + n) % n], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    return [0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * s + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * s * s + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * s * s * s));
  }
  /* 외곽선을 C개 점으로 뽑고 둥글게 고른다(sigma 가 클수록 둥글다) */
  function outline(pts, C, sigma) {
    const raw = Array.from({ length: C }, (_, i) => curve(pts, i / C)), W = Math.ceil(sigma * 3);
    return raw.map((_, i) => {
      let x = 0, y = 0, w = 0;
      for (let k = -W; k <= W; k++) { const g = Math.exp(-k * k / (2 * sigma * sigma)), q = raw[(i + k + C * 4) % C]; x += q[0] * g; y += q[1] * g; w += g; }
      return [x / w, y / w];
    });
  }
  function gridIndex(rows, cols) {
    const idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + cols + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return idx;
  }
  /* 격자 면의 법선. 이어지는 가장자리는 seam 으로 합친다 */
  function normals(pos, idx, center, seam) {
    const n = new Float32Array(pos.length);
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
      const u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
      const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const o of [a, b, c]) for (let k = 0; k < 3; k++) n[o + k] += x[k];
    }
    for (const group of seam) {
      const s = [0, 0, 0];
      for (const i of group) for (let k = 0; k < 3; k++) s[k] += n[i * 3 + k];
      for (const i of group) for (let k = 0; k < 3; k++) n[i * 3 + k] = s[k];
    }
    let side = 0;
    for (let i = 0; i < n.length; i += 3) side += n[i] * (pos[i] - center[0]) + n[i + 1] * (pos[i + 1] - center[1]) + n[i + 2] * (pos[i + 2] - center[2]);
    const sg = side < 0 ? -1 : 1;
    for (let i = 0; i < n.length; i += 3) {
      const l = sg / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1);
      n[i] *= l; n[i + 1] *= l; n[i + 2] *= l;
    }
    return n;
  }

  /* 폐: 외곽선을 가운데로 오므리며 앞뒤로 부풀린다 */
  function lungMesh(shape) {
    const R = 40, C = 112, idx = gridIndex(R, C);
    const seam = [[], []];
    for (let j = 1; j < R; j++) seam.push([j * (C + 1), j * (C + 1) + C]);
    for (let i = 0; i <= C; i++) { seam[0].push(i); seam[1].push(R * (C + 1) + i); }
    const pose = (pts, depth) => {
      const c = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length), pos = [], edge = outline(pts, C, 1.8), soft = outline(pts, C, 13);
      for (let j = 0; j <= R; j++) {
        const u = Math.PI * j / R, r = Math.sin(u), cu = Math.cos(u), z = depth * Math.sign(cu) * Math.pow(Math.abs(cu), .85);
        for (let i = 0; i <= C; i++) {
          // 가장자리는 외곽선 그대로, 가운데로 갈수록 둥근 모양 → 표면에 각진 주름이 생기지 않는다
          const m = Math.pow(r, 5), a = soft[i % C], b = edge[i % C], e = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
          pos.push(c[0] + (e[0] - c[0]) * r, c[1] + (e[1] - c[1]) * r, z);
        }
      }
      return { pos, nor: normals(pos, idx, [c[0], c[1], 0], seam) };
    };
    return { a: pose(shape.ex, .86), b: pose(shape.inh, 1.0), idx };
  }

  /* 횡격막: 좌우로 길고 가운데가 솟은 매끈한 돔 */
  function domeMesh() {
    const R = 96, C = 40, idx = gridIndex(R, C), seam = [[], []];
    for (let j = 1; j < R; j++) seam.push([j * (C + 1), j * (C + 1) + C]);
    for (let i = 0; i <= C; i++) { seam[0].push(i); seam[1].push(R * (C + 1) + i); }
    const pose = (d) => {
      const pos = [];
      for (let j = 0; j <= R; j++) {
        const t = -Math.cos(Math.PI * j / R), end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 10)));
        const pad = .11 * Math.hypot(1, 2 * d.drop * t / d.half), full = .5 * d.thick * (1 - t * t) + pad, h = full * end; // 비탈진 끝도 같은 두께로
        const mid = d.top - d.drop * t * t - full;
        const z = d.depth * Math.sqrt(Math.max(0, 1 - .9 * t * t)) * end;
        for (let i = 0; i <= C; i++) { const a = 2 * Math.PI * (i % C) / C; pos.push(t * d.half, mid + h * Math.sin(a), z * Math.cos(a)); }
      }
      return { pos, nor: normals(pos, idx, [0, d.top - d.drop * .4, 0], seam) };
    };
    return { a: pose(DOME.ex), b: pose(DOME.inh), idx };
  }

  /* 기관: 둥근 고리 3개 + Y자 갈래를 부드럽게 붙인 모양 (surface nets) */
  function pipeMesh() {
    const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
    const cap = (x, y, z, a, b, r) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p = [x - a[0], y - a[1], z - a[2]];
      const t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2])));
      return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - r;
    };
    const ring = (x, y, z, cy) => { // 모서리가 둥근 원통
      const q = Math.hypot(x, z) - .15, w = Math.abs(y - cy) - .06;
      return Math.hypot(Math.max(q, 0), Math.max(w, 0)) + Math.min(Math.max(q, w), 0) - .085;
    };
    const f = (x, y, z) => {
      const m = Math.abs(x);
      let d = cap(x, y, z, [0, 1.72, .1], [0, 1.5, .16], .19);
      d = smin(d, cap(m, y, z, [.03, 1.5, .18], [.24, 1.2, .42], .15), .14);
      d = smin(d, cap(m, y, z, [.24, 1.2, .42], [.36, .98, .42], .145), .1);
      for (const cy of [2.5, 2.2, 1.9]) d = smin(d, ring(x, y, z - .1, cy), .035);
      return d;
    };
    const s = .035, o = [-.62, .74, -.24], N = [36, 58, 28], at = (i, j, k) => i + N[0] * (j + N[1] * k);
    const v = new Float32Array(N[0] * N[1] * N[2]), cell = new Int32Array(v.length).fill(-1), pos = [], nor = [], idx = [];
    for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) v[at(i, j, k)] = f(o[0] + i * s, o[1] + j * s, o[2] + k * s);
    for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
      const p = [0, 0, 0]; let n = 0;
      for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) {
        if (a >> ax & 1) continue;
        const b = a | 1 << ax, A = [a & 1, a >> 1 & 1, a >> 2 & 1], B = [b & 1, b >> 1 & 1, b >> 2 & 1];
        const va = v[at(i + A[0], j + A[1], k + A[2])], vb = v[at(i + B[0], j + B[1], k + B[2])];
        if (va < 0 === vb < 0) continue;
        const t = va / (va - vb); n++;
        for (let q = 0; q < 3; q++) p[q] += A[q] + (B[q] - A[q]) * t;
      }
      if (!n) continue;
      const w = [o[0] + (i + p[0] / n) * s, o[1] + (j + p[1] / n) * s, o[2] + (k + p[2] / n) * s], e = .012;
      const g = [f(w[0] + e, w[1], w[2]) - f(w[0] - e, w[1], w[2]), f(w[0], w[1] + e, w[2]) - f(w[0], w[1] - e, w[2]), f(w[0], w[1], w[2] + e) - f(w[0], w[1], w[2] - e)], l = Math.hypot(...g) || 1;
      cell[at(i, j, k)] = pos.length / 3; pos.push(...w); nor.push(g[0] / l, g[1] / l, g[2] / l);
    }
    for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
      const a = v[at(i, j, k)] < 0;
      const quad = (x, y, z, w) => { if (x >= 0 && y >= 0 && z >= 0 && w >= 0) idx.push(x, y, z, x, z, w); };
      if (a !== v[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)]);
      if (a !== v[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i - 1, j, k)]);
      if (a !== v[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)]);
    }
    const p = { pos, nor };
    return { a: p, b: p, idx };
  }
  /* 갈비뼈: 폐 바깥 가장자리에서 나와 옆으로 감싸 내려온다. 들숨에 살짝 들리며 벌어진다
     폐 뒤쪽(가운데·꼭대기 위)은 만들지 않는다. 값은 [높이, 옆폭, 시작 x], 시작점은 늘 폐에 가려지는 자리 */
  function ribMesh() {
    const RIBS = [[1.42, 1.86, .85], [1.0, 2.24, 1.0], [.5, 2.48, 1.1], [-.06, 2.62, 1.2], [-.66, 2.68, 1.3], [-1.28, 2.66, 1.55]], S = 30, C = 12, idx = [];
    const pose = (open) => {
      const pos = [], nor = [];
      for (const [y, a, x0] of RIBS) for (const sd of [-1, 1]) {
        const t0 = (Math.asin(x0 / a) - .12) / 1.62;
        const at = (t) => { const f = .12 + 1.62 * t; return [sd * a * (1 + .045 * open) * Math.sin(f), y + .05 * open - (.92 - .16 * open) * Math.pow(t, 2.4), -1.25 * (1 + .05 * open) * Math.cos(f)]; };
        for (let j = 0; j <= S; j++) {
          const t = t0 + (1 - t0) * j / S, c = at(t), q = at(t + .01), T = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], l = Math.hypot(...T);
          for (let k = 0; k < 3; k++) T[k] /= l;
          const m = Math.hypot(T[0], T[2]), A = [T[2] / m, 0, -T[0] / m], B = [T[1] * A[2], T[2] * A[0] - T[0] * A[2], -T[1] * A[0]];
          const e = Math.max(0, (t - .93) / .07), rad = .085 * Math.sqrt(Math.max(0, 1 - e * e));
          for (let i = 0; i <= C; i++) {
            const g = 2 * Math.PI * i / C, n = [0, 1, 2].map((k) => (A[k] * Math.cos(g) + B[k] * Math.sin(g)) * Math.sqrt(1 - e * e * .98) + T[k] * e);
            for (let k = 0; k < 3; k++) { pos.push(c[k] + rad * (A[k] * Math.cos(g) + B[k] * Math.sin(g))); nor.push(n[k]); }
          }
        }
      }
      return { pos, nor };
    };
    const one = gridIndex(S, C), step = (S + 1) * (C + 1);
    for (let q = 0; q < RIBS.length * 2; q++) for (const i of one) idx.push(i + q * step);
    return { a: pose(0), b: pose(1), idx };
  }
  function shadowMesh() {
    const p = { pos: [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], nor: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1] };
    return { a: p, b: p, idx: [0, 1, 2, 2, 1, 3] };
  }

  /* ---- 그리기 ---- */
  const VS = `
attribute vec3 p0, n0, p1, n1;
uniform float lv, yaw, kind; uniform vec2 fit; uniform vec4 dome;
varying vec3 vP, vN; varying vec2 vQ;
void main() {
  vec3 p = mix(p0, p1, lv), n = normalize(mix(n0, n1, lv));
  if (kind < .5) { // 폐 바닥이 횡격막을 뚫지 않게
    float x = p.x / dome.z, f = dome.x - dome.y * x * x + .05, d = p.y - f;
    p.y = f + .5 * (d + sqrt(d * d + .006));
  }
  if (kind > 2.5 && kind < 3.5) { vQ = p.xy; p = vec3(p.x * dome.z * 1.12, dome.x - dome.y - .16 + p.y * .34, -.6); } else vQ = p1.xy;
  vP = p;
  float c = cos(yaw), s = sin(yaw);
  p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x);
  n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
  vN = n;
  float w = 1. - p.z / 16.;
  gl_Position = vec4(p.x * fit.x, (p.y + .12) * fit.y, -p.z * .1 * w, w);
}`;
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float kind; uniform vec4 dome;
varying vec3 vP, vN; varying vec2 vQ;
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
void main() {
  if (kind > 2.5 && kind < 3.5) { float a = exp(-3.6 * dot(vQ, vQ)) * .26 * smoothstep(1., .55, length(vQ)); gl_FragColor = vec4(vec3(.42, .27, .24) * a, a); return; }
  vec3 n = normalize(vN);
  float ao = 1., x = vP.x / dome.z, floorY = dome.x - dome.y * x * x;
  if (kind < .5) {
    // 얕은 골 하나로 폐엽을 암시한다
    float ax = abs(vQ.x), s = 1.25 - ax, g = -.13 + .3 * s - .17 * s * s, d = (vQ.y - g) / .1;
    float m = smoothstep(.45, .8, ax) * smoothstep(2.12, 1.75, ax) * smoothstep(0., .3, n.z) * exp(-d * d);
    n = normalize(n - vec3(0., .75 * d * m, 0.));
    ao *= 1. - .13 * m;
    ao *= mix(.74, 1., smoothstep(-.02, .62, vP.y - floorY));
    float t = min(seg(vec2(abs(vP.x), vP.y), vec2(.03, 1.42), vec2(.26, 1.1)), seg(vec2(abs(vP.x), vP.y), vec2(.26, 1.1), vec2(.38, .88)));
    ao *= mix(.8, 1., smoothstep(.1, .34, t));
    ao *= mix(.86, 1., smoothstep(0., .38, abs(vP.x)));
  } else if (kind < 1.5) {
    ao *= mix(.8, 1., smoothstep(.0, .3, floorY - vP.y));
  }
  vec3 L = normalize(vec3(-.35, .75, .8)), H = normalize(L + vec3(0., 0., 1.));
  float dif = clamp(dot(n, L) * .62 + .38, 0., 1.), sky = n.y * .5 + .5, rim = pow(1. - clamp(n.z, 0., 1.), 1.7), sp = pow(max(dot(n, H), 0.), 22.);
  vec3 lo, md, hi, ed;
  if (kind < .5)       { lo = vec3(.40, .52, .84); md = vec3(.55, .71, .95); hi = vec3(.69, .83, 1.); ed = vec3(.80, .70, .96); }
  else if (kind < 1.5) { lo = vec3(.74, .31, .13); md = vec3(.965, .50, .23); hi = vec3(1., .65, .40); ed = vec3(1., .62, .42); }
  else if (kind > 3.5) { lo = vec3(.74, .76, .87); md = vec3(.89, .90, .96); hi = vec3(.97, .97, 1.); ed = vec3(.88, .87, .97); }
  else                 { lo = vec3(.56, .70, .87); md = vec3(.77, .87, .97); hi = vec3(.91, .96, 1.); ed = vec3(.85, .88, .98); }
  vec3 c = mix(lo, md, smoothstep(.05, .6, dif));
  c = mix(c, hi, smoothstep(.6, 1., dif) * .8);
  c = mix(c, ed, rim * (kind < .5 ? .95 : .35) * (.45 + .55 * sky));
  c += sp * .09;
  c *= mix(vec3(.80, .80, .90), vec3(1.), ao) * mix(ao, 1., .45);
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;

  let meshes = null;
  const ATTR = ['p0', 'n0', 'p1', 'n1'], UNI = ['lv', 'yaw', 'kind', 'fit', 'dome'];

  function create(host, opt = {}) {
    const cv = document.createElement('canvas');
    cv.className = 'lung3d'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'display:block;width:100%;height:100%';
    const gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return null;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ribs = opt.ribs !== false, prog, U, parts, raf = 0, dead = false, lost = false, target = 0, level = 0, last = 0, shown = '';

    function setup() {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      ATTR.forEach((a, i) => gl.bindAttribLocation(prog, i, a));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      U = {}; UNI.forEach((u) => { U[u] = gl.getUniformLocation(prog, u); });
      meshes = meshes || [[3, shadowMesh()], [1, domeMesh()], [0, lungMesh(LEFT)], [0, lungMesh(RIGHT)], [2, pipeMesh()], [4, ribMesh()]];
      parts = meshes.map(([kind, m]) => {
        const buf = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
        return { kind, n: m.idx.length, at: [m.a.pos, m.a.nor, m.b.pos, m.b.nor].map((d) => buf(gl.ARRAY_BUFFER, new Float32Array(d))), ix: buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.idx)) };
      });
      ATTR.forEach((_, i) => gl.enableVertexAttribArray(i));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      shown = '';
    }
    try { setup(); } catch (e) { console.warn('3D 폐를 그리지 못함:', e.message); return null; }

    function draw(yaw) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (!w || !h) return;
      const key = `${w},${h},${level.toFixed(4)},${yaw.toFixed(4)},${ribs}`;
      if (key === shown) return; // 멈춰 있으면 다시 그리지 않는다
      shown = key;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const k = Math.min(w / 2 / 3.0, h / 2 / 2.98), mix = (a) => DOME.ex[a] + (DOME.inh[a] - DOME.ex[a]) * level;
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(U.lv, level); gl.uniform1f(U.yaw, yaw); gl.uniform2f(U.fit, 2 * k / w, 2 * k / h);
      gl.uniform4f(U.dome, mix('top'), mix('drop'), mix('half'), 0);
      for (const p of parts) {
        if (p.kind === 4 && !ribs) continue;
        if (p.kind === 3) gl.disable(gl.DEPTH_TEST); else gl.enable(gl.DEPTH_TEST);
        gl.uniform1f(U.kind, p.kind);
        p.at.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.ix);
        gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_SHORT, 0);
      }
    }
    function tick(now) {
      if (dead) return;
      raf = requestAnimationFrame(tick);
      if (lost) return;
      const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
      level += (target - level) * (1 - Math.exp(-dt * 14)); // 값이 튀어도 부드럽게 따라간다
      if (Math.abs(target - level) < .0004) level = target;
      draw(reduce || opt.still ? 0 : Math.sin(now / 2600) * .16);
    }
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (!dead && opt.onFail) setTimeout(() => { if (lost && !dead) opt.onFail(); }, 1500); });
    cv.addEventListener('webglcontextrestored', () => { try { setup(); lost = false; } catch (e) { /* 다음 복구를 기다린다 */ } });
    host.appendChild(cv);
    raf = requestAnimationFrame(tick);
    return {
      canvas: cv,
      setLevel(v, now) { target = Math.min(1, Math.max(0, +v || 0)); if (now) level = target; },
      setRibs(on) { ribs = !!on; },
      destroy() { dead = true; cancelAnimationFrame(raf); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); },
    };
  }
  window.Lung3D = { create };
})();
