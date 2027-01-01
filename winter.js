// The circuit in its New Year dress: snow that falls and snow that lies, firs
// behind the walls, bulbs strung from post to post and a tree at the start and
// at the finish. drive.js loads this file only while the season lasts.
//
// Snow on the asphalt itself is in scene.js (uSnow), since the road is drawn there.

/** The plans' firs grow with the plan, and so does the heap of gifts under them. The pictures have 120 points a metre.
 *  The last list is the outline: how far left of the picture's right edge the fir reaches, in metres, in ten steps from the top. */
const FIRS = [
  ["free", 180, 294, [0.88, 0.93, 1.06, 1.12, 1.21, 1.30, 1.31, 1.42, 1.42, 1.42]],
  ["pro", 333, 430, [1.52, 1.72, 1.84, 1.90, 2.02, 2.13, 2.22, 2.52, 2.67, 2.67]],
  ["life", 448, 591, [2.08, 2.28, 2.44, 2.58, 2.72, 2.91, 3.02, 3.62, 3.62, 3.62]],
];

/** The plans as three cards, each with a fir in its corner and its own snow falling behind the words. */
export function cards(plans) {
  const random = (n) => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };
  const mix = (a, b, t) => a + (b - a) * t;
  // One soft flake, drawn large and small.
  const flake = document.createElement("canvas"); flake.width = flake.height = 32;
  const f = flake.getContext("2d"), round = f.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, "rgba(236, 242, 252, 1)"); round.addColorStop(0.35, "rgba(236, 242, 252, 0.85)"); round.addColorStop(1, "rgba(236, 242, 252, 0)");
  f.fillStyle = round; f.fillRect(0, 0, 32, 32);

  const all = [...plans.querySelectorAll("article")].map((card, i) => {
    const fir = new Image(); fir.className = "fir"; fir.alt = ""; fir.decoding = "async"; fir.src = `img/winter/fir-${FIRS[i][0]}.webp?v=2`;
    fir.style.setProperty("--wide", FIRS[i][1] / 120); fir.style.setProperty("--tall", FIRS[i][2] / 120);
    const canvas = document.createElement("canvas"); canvas.className = "snow"; canvas.setAttribute("aria-hidden", "true");
    card.prepend(fir, canvas);
    return { card, fir, tall: FIRS[i][2] / 120, reach: FIRS[i][3], canvas, g: canvas.getContext("2d"), i, w: 0, h: 0, flakes: [] };
  });

  /** Every fir takes the largest size at which it touches neither the words nor the button of its card, and stays clearly below the fir of the next plan. */
  function grow() {
    const words = all.map(({ card }) => {
      const box = card.getBoundingClientRect(), own = [...card.querySelectorAll(".button")].map((e) => e.getBoundingClientRect());
      const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), range = document.createRange();
      while (walk.nextNode()) { range.selectNodeContents(walk.currentNode); own.push(...range.getClientRects()); }
      return own.filter((r) => r.width).map((r) => ({ right: box.right - r.right, low: box.bottom - r.bottom, high: box.bottom - r.top }));
    });
    const free = (c, metre) => c.tall * metre < c.card.clientHeight - 33 && words[c.i].every((r) => c.reach.every((left, k) => {
      const top = 17 + c.tall * metre * (1 - k / 10);
      return r.low > top || r.high < top - c.tall * metre / 10 || r.right > left * metre + 12;
    }));
    let above = 60 * all.at(-1).tall / 0.78;
    for (const c of [...all].reverse()) {
      let metre = Math.min(60, Math.floor(above * 0.78 / c.tall));
      while (metre > 20 && !free(c, metre)) metre--;
      above = c.tall * metre;
      c.fir.style.setProperty("--metre", `${metre}px`);
      c.root = c.fir.offsetWidth;
    }
  }

  /** How high the snow lies x points from the left: more of it under the fir. */
  const lies = (c, x) => 9 + 3 * Math.sin(x * 0.021 + c.i * 2.1) + 2 * Math.sin(x * 0.053 + c.i) + 16 * Math.exp(-(((x - c.w + 4 + c.root / 2) / (c.root * 0.4 + 36)) ** 2));

  function draw(c) {
    const { g, w, h } = c;
    g.clearRect(0, 0, w, h);
    // Fainter behind the words, or a flake passes for a stroke of a figure.
    for (const { x, y, r, light } of c.flakes) { g.globalAlpha = light * mix(0.35, 1, Math.min(1, Math.max(0, (x / w - 0.5) / 0.3, 1 - y / 26))); g.drawImage(flake, x - r, y - r, r * 2, r * 2); }
    g.globalAlpha = 1;
    const snow = g.createLinearGradient(0, h - 28, 0, h);
    snow.addColorStop(0, "#b4bfd2"); snow.addColorStop(1, "#66718a");
    g.fillStyle = snow; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, h - lies(c, x));
    g.lineTo(w + 6, h); g.fill();
  }
  function fit(c) {
    const w = c.card.clientWidth, h = c.card.clientHeight, dots = Math.min(devicePixelRatio || 1, 2);
    if (!w || (w === c.w && h === c.h && c.dots === dots)) return;
    Object.assign(c, { w, h, dots });
    c.canvas.width = Math.round(w * dots); c.canvas.height = Math.round(h * dots); c.g.setTransform(dots, 0, 0, dots, 0, 0);
    c.flakes = Array.from({ length: Math.round(w * h / 3400) }, (_, k) => {
      const q = random(k + c.i * 100 + 1) ** 2;
      return { x: random(k + c.i * 100 + 300) * w, y: random(k + c.i * 100 + 600) * h, r: 1.6 + 3 * q, fall: 14 + 26 * q + 6 * random(k), sway: random(k + 40) * 6.3, light: 0.28 + 0.5 * random(k + 900) };
    });
    draw(c);
  }
  const watch = new ResizeObserver((seen) => { grow(); for (const { target } of seen) fit(all.find((c) => c.card === target)); });
  for (const c of all) watch.observe(c.card);
  // The words change with the language and the font.
  const again = () => { grow(); all.forEach(draw); };
  new MutationObserver(again).observe(plans, { childList: true, characterData: true, subtree: true });
  document.fonts?.ready.then(again);

  let last = 0;
  /** Called while the cards are on the screen; clock is in seconds. */
  return function fall(clock) {
    const dt = Math.min(0.05, clock - last);
    if (dt < 0.014) return;
    last = clock;
    for (const c of all) {
      for (const p of c.flakes) {
        p.y += p.fall * dt; p.x += (Math.sin(clock * 0.8 + p.sway) * 7 + 3) * dt;
        if (p.x > c.w + 5) p.x = -5;
        if (p.y > c.h - lies(c, p.x)) { p.y = -6; p.x = random(p.sway + clock) * c.w; }
      }
      draw(c);
    }
  };
}

export default function winter({ gl, COMMON, program, mesh, road, wall, lamps, from, to, few }) {
  const mix = (a, b, t) => a + (b - a) * t;
  const random = (a, b, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };

  // ---------- What stands: the field, the drifts, the firs ----------

  const LIGHT = `
  uniform float uFlood;
  vec3 shade(vec3 paint, vec3 n, float light, float warm) {
    float up = max(n.y, 0.0);
    vec3 lit = vec3(0.92, 0.98, 1.10) * light * (0.20 + 0.45 * up) + vec3(0.98, 1.0, 1.05) * uFlood * (0.25 + 0.65 * up) + vec3(0.03, 0.04, 0.06);
    return paint * (lit + vec3(1.0, 0.55, 0.20) * warm);
  }`;
  const STAND_F = COMMON + LIGHT + `
  in vec3 vAt, vNormal; in vec4 vWhat;
  out vec4 colour;
  void main() {
    vec3 n = normalize(vNormal);
    // vWhat: how much snow lies here, how lit it is, how warm, and what is under the snow.
    float snow = smoothstep(0.35, 0.65, vWhat.x + (noise(vAt.xz * 9.0 + vAt.y * 7.0) - 0.5) * 0.36);
    vec3 under = vWhat.w > 0.5 ? vec3(0.020, 0.013, 0.009) : vec3(0.012, 0.030, 0.023);
    colour = vec4(fogged(shade(mix(under, snowTone(vAt) * mix(1.0, 0.30, uFlood), snow), n, vWhat.y, vWhat.z), vAt), 1.0);
  }`;
  const DRIFT_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec3 aNormal;
  layout(location = 2) in vec4 aWhat;
  uniform mat4 uView;
  out vec3 vAt, vNormal; out vec4 vWhat;
  void main() {
    // aWhat: the place along the road, the light there, how much of the height the wind decides, the side.
    float p = (aWhat.x + uOffset) * 0.13 + aWhat.w * 31.0;
    vAt = aAt + vec3(0.0, aWhat.z * (0.35 + 1.1 * noise(vec2(p, 0.5)) + 0.3 * noise(vec2(p * 4.0, 3.5))), 0.0);
    vNormal = aNormal; vWhat = vec4(1.0, aWhat.y, 0.0, 0.0);
    gl_Position = uView * vec4(vAt, 1.0);
  }`;
  const FIR_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec3 aNormal;
  layout(location = 2) in vec2 aWhat;
  layout(location = 3) in vec4 aStands;
  layout(location = 4) in vec2 aLit;
  uniform mat4 uView;
  out vec3 vAt, vNormal; out vec4 vWhat;
  void main() {
    float c = cos(aStands.w), s = sin(aStands.w);
    vec3 at = aAt * aStands.z;
    vAt = vec3(aStands.x + at.x * c - at.z * s, at.y, aStands.y + at.x * s + at.z * c);
    vNormal = vec3(aNormal.x * c - aNormal.z * s, aNormal.y, aNormal.x * s + aNormal.z * c);
    vWhat = vec4(aWhat.x, aLit.x, aLit.y, aWhat.y);
    gl_Position = uView * vec4(vAt, 1.0);
  }`;
  const driftP = program(DRIFT_V, STAND_F), firP = program(FIR_V, STAND_F);

  /** The ground past the road's own strip, seen from above. */
  const field = (() => {
    const m = road.here(640).at, r = 420, at = [];
    for (const [x, z] of [[-r, -r], [r, -r], [-r, r], [r, r]]) at.push(m[0] + x, -0.03, m[2] + z, 0, 1, 0, 0, 0, 0, 0);
    return mesh(new Float32Array(at), new Uint32Array([0, 2, 1, 1, 2, 3]), [[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12], [4, gl.FLOAT, false, 24]], 40);
  })();

  /** Snow heaped at the foot of the walls and lying on top of them. */
  const drifts = (() => {
    // How far in from the wall, how high, how much of it the wind decides, and which way it faces: in and up.
    const FOOT = [[1.5, -0.02, 0, 0.2, 0.98], [0.8, 0, 0.05, 0.25, 0.97], [0.3, 0, 0.14, 0.4, 0.92], [-0.02, 0, 0.21, 0.3, 0.95]];
    const TOP = [[-0.03, 1.10, 0.01, 0.95, 0.3], [-0.03, 1.15, 0.04, 0.7, 0.7], [-0.13, 1.16, 0.09, 0.1, 1], [-0.30, 1.15, 0.08, -0.3, 0.95], [-0.39, 1.0, 0, -1, 0]];
    const at = [], index = [];
    for (const side of [-1, 1])
      for (const shape of [FOOT, TOP]) {
        const n = shape.length;
        for (let b = from, i = 0; b <= to; b += 2, i++) {
          const r = road.here(b), w = wall(b, side), first = at.length / 10;
          for (const [in_, y, grow, inward, up] of shape) {
            const d = (w - in_) * side;
            at.push(r.at[0] + r.right[0] * d, y, r.at[2] + r.right[2] * d, -r.right[0] * side * inward, up, -r.right[2] * side * inward, b, lamps(b) * 0.75, grow, side);
          }
          if (i) for (let k = 0; k < n - 1; k++) index.push(first - n + k, first - n + k + 1, first + k, first - n + k + 1, first + k + 1, first + k);
        }
      }
    return mesh(new Float32Array(at), new Uint32Array(index), [[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12], [4, gl.FLOAT, false, 24]], 40);
  })();

  // A fir five metres high: tiers of boughs, each a ragged skirt round the trunk.
  const TALL = 5, TIERS = 10, TIPS = 13;
  const spread = (y) => 1.55 * Math.pow(Math.max(0, 1 - (y - 0.5) / (TALL - 0.5)), 0.86) + 0.05;
  const fir = (() => {
    const at = [], index = [], put = (x, y, z, nx, ny, nz, snow, bark) => at.push(x, y, z, nx, ny, nz, snow, bark) / 8 - 1;
    for (let i = 0; i < TIERS; i++) {
      const y = mix(0.62, TALL - 0.55, Math.pow(i / (TIERS - 1), 0.94)), r = spread(y), rise = 0.30 + 0.5 * r, n = TIPS * 2, turn = random(i, 1) * 6.28;
      const inner = [], rim = [], below = [];
      for (let k = 0; k < n; k++) {
        const a = turn + k / n * Math.PI * 2, tip = k % 2 === 0, far = r * (tip ? 0.9 + 0.2 * random(i, k) : 0.60), c = Math.cos(a), s = Math.sin(a);
        inner.push(put(c * r * 0.16, y + rise, s * r * 0.16, c * 0.45, 0.89, s * 0.45, 0.42, 0));
        rim.push(put(c * far, y - (tip ? 0.16 * r : -0.02), s * far, c * 0.55, 0.83, s * 0.55, tip ? 0.86 : 0.30, 0));
        below.push(put(c * far * 0.96, y - (tip ? 0.19 * r : 0.01), s * far * 0.96, c * 0.5, -0.86, s * 0.5, 0, 0));
      }
      const stem = put(0, y + 0.02, 0, 0, -1, 0, 0, 0);
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n;
        index.push(inner[k], rim[k], inner[l], inner[l], rim[k], rim[l], rim[k], below[k], rim[l], rim[l], below[k], below[l], below[k], stem, below[l]);
      }
      if (i === TIERS - 1) { const top = put(0, TALL, 0, 0, 1, 0, 0.8, 0); for (let k = 0; k < n; k++) index.push(inner[k], top, inner[(k + 1) % n]); }
    }
    const foot = [0, 1, 2, 3, 4, 5].map((k) => { const c = Math.cos(k * 1.047), s = Math.sin(k * 1.047); return [put(c * 0.13, -0.05, s * 0.13, c, 0, s, 0, 1), put(c * 0.1, 0.9, s * 0.1, c, 0, s, 0, 1)]; });
    foot.forEach(([a, b], k) => { const [c, d] = foot[(k + 1) % 6]; index.push(a, b, c, b, d, c); });
    return mesh(new Float32Array(at), new Uint32Array(index), [[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12], [2, gl.FLOAT, false, 24]], 32);
  })();
  const MOST = 170, stands = new Float32Array(MOST * 6), standsB = gl.createBuffer();
  gl.bindVertexArray(fir.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, standsB); gl.bufferData(gl.ARRAY_BUFFER, stands.byteLength, gl.DYNAMIC_DRAW);
  for (const [i, size, at] of [[3, 4, 0], [4, 2, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 24, at); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);

  // ---------- What shines and what falls: dots drawn out along their way at speed ----------

  const DOT = `
  uniform mat4 uView; uniform vec3 uTrail; uniform vec2 uSize; uniform float uScale;
  out vec3 vDot; out vec3 vTint;
  // Puts a corner of the dot's box on the screen; false where the dot is behind the eye.
  bool dot_(vec3 at, float radius, float least, out float faint, out float away) {
    vec4 a = uView * vec4(at - uTrail * 0.5, 1.0), c = uView * vec4(at + uTrail * 0.5, 1.0);
    away = min(a.w, c.w); faint = 0.0;
    gl_Position = vec4(3.0, 3.0, 3.0, 1.0);
    if (away < 0.35) return false;
    vec2 pa = a.xy / a.w * uSize * 0.5, pc = c.xy / c.w * uSize * 0.5, way = pc - pa;
    float len = length(way), real = radius * uScale / away, size = max(real, least);
    way = len > 0.5 ? way / len : vec2(1.0, 0.0);
    float k = float(gl_VertexID & 1), side = float(gl_VertexID >> 1) * 2.0 - 1.0, end = k * 2.0 - 1.0;
    vec2 p = mix(pa, pc, k) + way * end * size + vec2(-way.y, way.x) * side * size;
    faint = min(1.0, real * real / (size * size)) * size / (size + len * 0.22);
    vDot = vec3(end * (len * 0.5 + size), side * size, len * 0.5) / size;
    gl_Position = vec4(p / (uSize * 0.5), mix(a.z / a.w, c.z / c.w, k), 1.0);
    return true;
  }`;
  const BULB_V = COMMON + DOT + `
  layout(location = 0) in vec4 aAt;
  layout(location = 1) in float aOwn;
  uniform vec3 uAccent; uniform float uTop;
  void main() {
    float faint, away;
    vTint = vec3(0.0);
    if (!dot_(aAt.xyz, 0.20, 2.4, faint, away)) return;
    // Those along the road go with the posts that carry them; the tree's are there from above too.
    // The nearest of the strings go out: they would hang in front of the page's words.
    float there = aOwn < 0.5 ? uTop * smoothstep(9.0, 20.0, away) : 1.0;
    vTint = (aOwn > 1.5 ? uAccent * 1.6 + 0.12 : vec3(1.9, 0.98, 0.34)) * aAt.w * there * faint * exp(-pow(away * uFogNear * 0.8, 1.6));
  }`;
  const BULB_F = COMMON + `
  in vec3 vDot, vTint; out vec4 colour;
  void main() {
    float r = length(vec2(max(abs(vDot.x) - vDot.z, 0.0), vDot.y));
    colour = vec4(vTint * (exp(-r * r * 26.0) * 2.6 + 0.16 * pow(max(1.0 - r, 0.0), 2.0)), 0.0);
  }`;
  const FLAKE_V = COMMON + DOT + `
  uniform vec3 uMid, uBlown, uSpan; uniform vec4 uCar; uniform vec4 uShine;
  uniform float uFlood, uNose, uTail;
  void main() {
    float i = float(gl_InstanceID), q = hash(vec2(i, 4.0)), faint, away;
    vec3 seed = vec3(hash(vec2(i, 1.0)), hash(vec2(i, 2.0)), hash(vec2(i, 3.0)));
    vec3 at = seed * uSpan + uBlown + vec3(0.30 * uClock + 0.22 * sin(uClock * (0.5 + q) + seed.x * 40.0), -(0.55 + 0.65 * q) * uClock, 0.18 * uClock + 0.22 * cos(uClock * (0.4 + q) + seed.z * 40.0));
    at = uMid + mod(at - uMid, uSpan) - uSpan * 0.5;
    vTint = vec3(0.0);
    if (!dot_(at, 0.006 + 0.012 * q * q, 0.8, faint, away) || at.y < 0.03) { gl_Position = vec4(3.0, 3.0, 3.0, 1.0); return; }
    // Lit by the lamps above, by the car's own ahead of it and by its red ones behind.
    // uShine: the lamps here, the headlights, the brake, how much of the snow is seen at all.
    vec2 to = at.xz - uCar.xy; float ahead = dot(to, uCar.zw), aside = dot(to, vec2(-uCar.w, uCar.z)), n = ahead - uNose, a = uTail - ahead;
    vec3 lit = vec3(0.10, 0.12, 0.15) + vec3(0.92, 0.98, 1.10) * uShine.x * (0.22 + 0.55 * exp(-max(6.4 - at.y, 0.0) * 0.45)) + 0.30 * uFlood;
    if (n > 0.0) {
      float w = 0.42 + 0.17 * n;
      lit += (exp(-pow((aside - 0.7) / w, 2.0)) + exp(-pow((aside + 0.7) / w, 2.0))) * exp(-pow((at.y - 0.55) / (0.30 + 0.09 * n), 2.0)) * exp(-n * 0.07) * 1.5 * uShine.y;
    }
    if (a > 0.0) lit += vec3(1.3, 0.05, 0.03) * exp(-aside * aside / 2.0 - pow((at.y - 0.7) / 0.8, 2.0) - a * 0.5) * (0.15 + uShine.z);
    float edge = min(min(uSpan.x - abs(at.x - uMid.x) * 2.0, uSpan.z - abs(at.z - uMid.z) * 2.0), uSpan.y - abs(at.y - uMid.y) * 2.0);
    vTint = lit * faint * smoothstep(0.5, 1.8, away) * smoothstep(0.0, 3.0, edge) * uShine.w;
  }`;
  const FLAKE_F = COMMON + `
  in vec3 vDot, vTint; out vec4 colour;
  void main() {
    float a = pow(max(1.0 - length(vec2(max(abs(vDot.x) - vDot.z, 0.0), vDot.y)), 0.0), 1.4) * 1.5;
    colour = vec4(vTint * a, 0.0);
  }`;
  const bulbP = program(BULB_V, BULB_F), flakeP = program(FLAKE_V, FLAKE_F);
  const empty = gl.createVertexArray();

  const MANY = 1100, bulbs = new Float32Array(MANY * 5), bulbsB = gl.createBuffer(), bulbsA = gl.createVertexArray();
  gl.bindVertexArray(bulbsA);
  gl.bindBuffer(gl.ARRAY_BUFFER, bulbsB); gl.bufferData(gl.ARRAY_BUFFER, bulbs.byteLength, gl.DYNAMIC_DRAW);
  for (const [i, size, at] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 20, at); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);

  // ---------- Where it all is ----------

  /** The dressed trees: where along the road and across it, and how big. */
  const TREES = [[-12.5, 8.05, 0.86], [1100, -8.05, 0.86]];
  const dressed = TREES.map(([b, d, size], t) => {
    const [x, , z] = road.place(b, d), lights = [];
    for (let i = 0; i < 110; i++) {
      const h = Math.pow(i / 110, 1.25), y = mix(0.55, TALL - 0.35, h), a = i * 2.39996, r = spread(y) * 0.93;
      lights.push(x + Math.cos(a) * r * size, y * size, z + Math.sin(a) * r * size, 0.34 + 0.18 * random(i, t), i % 3 === 0 ? 2 : 1);
    }
    lights.push(x, (TALL + 0.06) * size, z, 1.9, 1);
    return { b, x, z, size, lights };
  });
  const CORNER = []; for (let b = 500; b <= 800; b += 9) CORNER.push([b, road.place(b, 0)]);

  let firs = 0, alight = 0, shining = 0, blown = [0, 0, 0], was = null;
  const SPAN = [26, 9, 26], EVERY = 4.4;

  const HUTS = [[576, -1], [650, -1], [748, -1], [652, 1]];
  /** What is near the car this time: the firs and the bulbs go by the offset, as the lamps do. */
  function set(s) {
    const { b } = s.car, { offset } = s;
    let n = 0;
    const tree = (x, z, size, turn, light, warm) => { stands.set([x, z, size, turn, light, warm], n * 6); n++; };
    for (const t of dressed) if (Math.abs(t.b - b) < 150) tree(t.x, t.z, t.size, t.b, 0.55, 0.30);
    alight = n;
    for (let k = Math.ceil((b + offset - 105) / EVERY); k * EVERY < b + offset + (few ? 110 : 170); k++)
      for (const side of [-1, 1]) {
        if (n >= MOST || random(k, side, 1) < 0.24) continue;
        const at = k * EVERY - offset + random(k, side, 2) * 3;
        if (at < from + 4 || at > to - 4) continue;
        // A marshals' hut stands there (circuit.js).
        if (HUTS.some(([b, its]) => its === side && Math.abs(b - at) < 7)) continue;
        // On the straights they fill the gaps between the buildings (circuit.js).
        if ((at < 440 || at > 850) && ((Math.floor((at + offset) / 28) % 4) + 4) % 4 !== 3) continue;
        const [x, , z] = road.place(at, side * (wall(at, side) + 2.4 + random(k, side, 3) * 6));
        // Inside the corner the road comes back: no fir may stand on its other half.
        if (at > 480 && at < 820 && CORNER.some(([c, p]) => Math.abs(c - at) > 40 && Math.hypot(p[0] - x, p[2] - z) < 21)) continue;
        tree(x, z, 0.75 + random(k, side, 4) * 0.7, random(k, side, 5) * 6.28, lamps(at) * 0.34, 0);
      }
    firs = n;
    gl.bindBuffer(gl.ARRAY_BUFFER, standsB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stands, 0, n * 6);

    let m = 0;
    for (const t of dressed) if (Math.abs(t.b - b) < 150) { bulbs.set(t.lights, m); m += t.lights.length; }
    // From post to post, hanging between them.
    for (let at = Math.ceil((b + offset - 80) / 14) * 14 - offset; at < b + 190; at += 14) {
      const power = Math.min(lamps(at), lamps(at + 14));
      if (power < 0.6 || at < from + 20 || at > to - 34) continue;
      for (const side of [-1, 1])
        for (let i = 0; i < 13 && m < bulbs.length; i++) { const u = i / 13, [x, , z] = road.place(at + u * 14, side * 9.25); bulbs.set([x, 5.95 - 4 * 1.15 * u * (1 - u), z, 0.46 * power, 0], m); m += 5; }
    }
    shining = m / 5;
    gl.bindBuffer(gl.ARRAY_BUFFER, bulbsB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bulbs, 0, m);

    // The page may stand still while the road goes by: the snow in the air goes by with it.
    const { forward } = road.here(b), gone = was === null ? 0 : offset - was;
    was = offset;
    blown = blown.map((v, i) => (v - forward[i] * gone) % SPAN[i]);
  }

  function stand(V, eye, s, common, mirrored) {
    if (!mirrored) { common(driftP, eye, s); gl.uniformMatrix4fv(driftP.u.uView, false, V); for (const m of [field, drifts]) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); } }
    const n = mirrored ? alight : firs;
    if (!n) return;
    common(firP, eye, s); gl.uniformMatrix4fv(firP.u.uView, false, V);
    gl.bindVertexArray(fir.vao); gl.drawElementsInstanced(gl.TRIANGLES, fir.count, gl.UNSIGNED_INT, 0, n);
  }

  /** For the bulbs and the flakes; the screen it is drawn on is w by h, and scale is how many of its points a metre takes a metre away. */
  function dots(P, V, eye, s, common, w, h, scale, trail) {
    common(P, eye, s);
    gl.uniformMatrix4fv(P.u.uView, false, V); gl.uniform2f(P.u.uSize, w, h); gl.uniform1f(P.u.uScale, scale); gl.uniform3fv(P.u.uTrail, trail);
  }
  const trail = (s, time) => { const { forward } = road.here(s.car.b); return [-forward[0] * s.speed * time, 0, -forward[2] * s.speed * time]; };

  function shine(V, eye, s, common, w, h, scale) {
    if (!shining) return;
    dots(bulbP, V, eye, s, common, w, h, scale, trail(s, 0.012));
    gl.uniform1f(bulbP.u.uTop, s.top);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.bindVertexArray(bulbsA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shining);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  function fall(V, eye, ahead, s, common, w, h, scale, car, shape) {
    dots(flakeP, V, eye, s, common, w, h, scale, trail(s, 0.008));
    const u = flakeP.u;
    gl.uniform3f(u.uMid, eye[0] + ahead[0] * 10, eye[1] + ahead[1] * 10, eye[2] + ahead[2] * 10);
    gl.uniform3fv(u.uBlown, blown); gl.uniform3fv(u.uSpan, SPAN);
    gl.uniform4f(u.uCar, car.at[0], car.at[2], car.forward[0], car.forward[2]); gl.uniform1f(u.uNose, -shape.nose - 0.3); gl.uniform1f(u.uTail, -shape.tail);
    gl.uniform4f(u.uShine, lamps(s.car.b), s.head, s.brake, mix(0.85, 0.35, s.flood));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.bindVertexArray(empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, few ? 1200 : 2800);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  return { set, stand, shine, fall };
}
