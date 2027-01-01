// The night circuit behind the page, drawn with WebGL 2 and nothing else.
//
// The road is a line in the distance driven, "b", in metres: the page's scroll
// says how far along it the car is. The lamps over the road, the lights on the
// walls and the grain of the asphalt go by "b + offset" instead, so the car can
// keep driving where the page stands still.
//
// The car is the app's own model file (Assets/Cars), read as CarMesh.cs reads it.
(() => {
  "use strict";

  // ---------- Small mathematics ----------

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

  // Matrices are kept column after column, as WebGL takes them.
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }
  const frame = (x, y, z, at) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]);
  const moved = (x, y, z) => frame([1, 0, 0], [0, 1, 0], [0, 0, 1], [x, y, z]);
  const turnX = (a) => { const c = Math.cos(a), s = Math.sin(a); return frame([1, 0, 0], [0, c, s], [0, -s, c], [0, 0, 0]); };
  const turnY = (a) => { const c = Math.cos(a), s = Math.sin(a); return frame([c, 0, -s], [0, 1, 0], [s, 0, c], [0, 0, 0]); };
  const turnZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return frame([c, s, 0], [-s, c, 0], [0, 0, 1], [0, 0, 0]); };

  /** shift moves the whole picture on the screen, in half screens: the car stands beside the text without the camera turning away from it. */
  function lens(fov, aspect, near, far, shift) {
    const f = 1 / Math.tan(fov * Math.PI / 360), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f;
    o[8] = -shift[0]; o[9] = -shift[1];
    o[10] = (far + near) / (near - far); o[11] = -1;
    o[14] = 2 * far * near / (near - far);
    return o;
  }

  function look(eye, at, up) {
    const z = unit(sub(eye, at)), x = unit(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  }

  // ---------- The road ----------

  const FROM = -160, TO = 1420, STEP = 1;
  /** Where the road turns: from, to, how far round, radians to the right. */
  const TURNS = [[405, 505, -0.5], [598, 706, 2.2], [770, 850, -0.45], [955, 1040, 0.35]];
  const HALF = 6.6;

  const road = (() => {
    const n = Math.round((TO - FROM) / STEP) + 1;
    const at = new Float32Array(n * 3);          // x, z, heading
    let x = 0, z = -FROM;
    const heading = (b) => TURNS.reduce((sum, [a, c, angle]) => sum + angle * smooth((b - a) / (c - a)), 0);
    for (let i = 0; i < n; i++) {
      const b = FROM + i * STEP, h = heading(b), m = heading(b + STEP / 2);
      at.set([x, z, h], i * 3);
      x += Math.sin(m) * STEP;
      z -= Math.cos(m) * STEP;
    }
    /** The road at b: its middle, the way forward and the way to the right. */
    function here(b) {
      const f = clamp((b - FROM) / STEP, 0, n - 1.001), i = Math.floor(f), t = f - i, k = i * 3;
      const h = mix(at[k + 2], at[k + 5], t);
      return {
        at: [mix(at[k], at[k + 3], t), 0, mix(at[k + 1], at[k + 4], t)], heading: h,
        forward: [Math.sin(h), 0, -Math.cos(h)], right: [Math.cos(h), 0, Math.sin(h)],
      };
    }
    const place = (b, d, y = 0) => { const r = here(b); return [r.at[0] + r.right[0] * d, y, r.at[2] + r.right[2] * d]; };
    return { here, place };
  })();

  /** How far the walls stand from the middle: close on the straights, away where the road turns hard. */
  const wall = (b, side) => side < 0
    ? 9.4 + 9 * smooth((b - 560) / 50) * (1 - smooth((b - 730) / 60))
    : 9.4 + 5 * smooth((b - 540) / 50) * (1 - smooth((b - 730) / 60));
  /** The lamps over the road leave the corner open. */
  const lamps = (b) => 1 - smooth((b - 455) / 45) * (1 - smooth((b - 800) / 50));

  // ---------- The car's file ----------

  async function readCar(url) {
    const file = new Uint8Array(await (await fetch(url)).arrayBuffer());
    if (String.fromCharCode(...file.subarray(0, 6)) !== "SICAR1") throw new Error("not a car");
    const plain = new Blob([file.subarray(6)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(plain).arrayBuffer()), view = new DataView(bytes.buffer);
    let p = 0;
    const single = () => { p += 4; return view.getFloat32(p - 4, true); };
    const whole = () => { p += 4; return view.getInt32(p - 4, true); };
    const take = (n) => { p += n; return bytes.subarray(p - n, p); };
    const car = {};
    for (const name of ["frontAxle", "rearAxle", "frontTrack", "rearTrack", "frontWheel", "rearWheel", "nose", "tail", "wingHeight", "wing"]) car[name] = single();
    const parts = {};
    for (let g = whole(); g > 0; g--) {
      const name = String.fromCharCode(...take(take(1)[0]));
      const half = take(1)[0] === 1, unit = name === "fine" ? 10000 : 1000;
      const points = whole(), triangles = whole();
      // Each figure's low bytes, then its high ones.
      const figures = (n, signed) => {
        const low = take(n), high = take(n), out = signed ? new Int16Array(n) : new Uint16Array(n);
        for (let i = 0; i < n; i++) out[i] = low[i] | high[i] << 8;
        return out;
      };
      const places = [0, 1, 2].map(() => {
        const steps = figures(points, true), out = new Float32Array(points);
        for (let i = 0, a = 0; i < points; i++) { a = (a + steps[i]) << 16 >> 16; out[i] = a / unit; }
        return out;
      });
      const facing = [take(points), take(points), take(points)].map((f) => new Int8Array(f.buffer, f.byteOffset, points));
      const light = take(points), material = take(points);
      const steps = figures(triangles * 3, false), corners = new Uint32Array(triangles * 3);
      for (let i = 0, newest = 0; i < corners.length; i++) {
        corners[i] = newest - steps[i];
        newest = Math.max(newest, corners[i] + 1);
      }
      // A part the same on both sides is kept as its right half.
      const sides = half ? [1, -1] : [1];
      const data = new ArrayBuffer(points * sides.length * 20), f = new Float32Array(data), s = new Int8Array(data), u = new Uint8Array(data);
      const index = new Uint32Array(corners.length * sides.length);
      sides.forEach((side, k) => {
        for (let i = 0; i < points; i++) {
          const o = k * points + i;
          f.set([places[0][i] * side, places[1][i], places[2][i]], o * 5);
          s.set([facing[0][i] * side, facing[1][i], facing[2][i], 0], o * 20 + 12);
          u.set([light[i], material[i]], o * 20 + 16);
        }
        for (let i = 0; i < corners.length; i += 3) {
          const o = k * corners.length + i;
          index[o] = k * points + corners[i];
          index[o + 1] = k * points + corners[side > 0 ? i + 1 : i + 2];
          index[o + 2] = k * points + corners[side > 0 ? i + 2 : i + 1];
        }
      });
      parts[name] = { data: u, floats: f, index };
    }
    car.parts = parts;
    return car;
  }

  // ---------- The livery's colours, as CarMesh.cs mixes them ----------

  const rgb = (hex) => [hex >> 16 & 255, hex >> 8 & 255, hex & 255];
  const WHEEL = [
    [0, 0xFF8A5C, 0xE0202E, 0xA01322, 0x560A16], [11, 0xFFC04D, 0xFF6414, 0xDB4709, 0x8E2A08], [36, 0xFFE066, 0xF9B112, 0xDD7F08, 0x9A4604],
    [55, 0xFFF07A, 0xFFCF00, 0xE08A00, 0x17140F], [95, 0xDDF04E, 0x74BE1E, 0x447416, 0x14290F], [146, 0xA6EE5A, 0x12A85A, 0x0C6C3C, 0x06301F],
    [184, 0x74F0C8, 0x0E9FBE, 0x0A647E, 0x07293F], [207, 0x38D2E8, 0x1E6EF0, 0x16449D, 0x0F1A4A], [240, 0x6CB4FF, 0x4C48EC, 0x342E9E, 0x1B1450],
    [275, 0xF08CFF, 0x8A34EE, 0x58229E, 0x260F4E], [318, 0xFF9ACB, 0xDE2A9C, 0x8D1A68, 0x3C0A34], [360, 0xFF8A5C, 0xE0202E, 0xA01322, 0x560A16],
  ].map(([hue, ...c]) => [hue, c.map(rgb)]);
  const SILVER = [0xB4BCC8, 0x6A7380, 0x40464E, 0x15181D].map(rgb);
  const PAPER = rgb(0xD7DCE3), GRAPHITE = rgb(0x0E1116);
  // What a row of the palette is made of: paint, accent, glass, black, lamp, tail, grille, tyre, rim, metal.
  const PLAIN = [0xD7DCE3, 0xEEF1F5, 0x141A22, 0x1B1D21, 0xF4F8FF, 0xFF2A22, 0x0C0D10, 0x1A1B1E, 0x4A4E56, 0x8C9098].map(rgb);
  const SMALL = [1, 2, 8, 9], SHARES = [0, 0.33, 0.66, 1, -1];
  const ROWS = 250;

  function dressFor(line) {
    const [r, g, b] = line, most = Math.max(r, g, b), range = most - Math.min(r, g, b);
    if (range <= 0) return SILVER;
    let hue = 60 * (most === r ? (g - b) / range : most === g ? 2 + (b - r) / range : 4 + (r - g) / range);
    hue = (hue + 360) % 360;
    let next = 1;
    while (next < WHEEL.length - 1 && WHEEL[next][0] < hue) next++;
    const [from, a] = WHEEL[next - 1], [to, c] = WHEEL[next];
    const share = (hue - from) / (to - from), colour = clamp((range / most - 0.12) / 0.18), dark = clamp((0.80 - most / 255) * 1.6, 0, 0.35);
    return a.map((x, i) => mix3(mix3(SILVER[i], mix3(x, c[i], share), colour), [0, 0, 0], dark));
  }

  function shade([light, full, dusk, deep], at) {
    return at < 0 ? GRAPHITE : at <= 0.33 ? mix3(PAPER, light, at / 0.33) : at <= 0.66 ? mix3(light, full, (at - 0.33) / 0.33)
      : at <= 0.83 ? mix3(full, dusk, (at - 0.66) / 0.17) : mix3(dusk, deep, (at - 0.83) / 0.17);
  }

  /** A row a material: its colour in linear light, and what it is made of. */
  function paletteFor(line) {
    const dress = dressFor(line), out = new Float32Array(ROWS * 4);
    for (let row = 0; row < ROWS; row++) {
      let kind = row, colour;
      if (row < 10) colour = PLAIN[row];
      else if (row < 30) { kind = SMALL[Math.floor((row - 10) / 5)]; colour = shade(dress, SHARES[(row - 10) % 5]); }
      else { kind = row < 140 ? 0 : 3; colour = shade(dress, ((row - 30) % 110) / 109); }
      // What is black by itself but painted shines as paint does.
      if (row >= 30) kind = 0;
      out.set([...colour.map((v) => Math.pow(v / 255, 2.2)), kind], row * 4);
    }
    return out;
  }

  // ---------- Shaders ----------

  const COMMON = `#version 300 es
  precision highp float;
  precision highp int;
  const vec3 FOG = vec3(0.0075, 0.0100, 0.0165);
  const float CEILING = 6.4, APART = 14.0;
  uniform vec3 uEye;
  uniform float uOffset, uClock;
  float box(float x, float half_, float blur) { return smoothstep(half_ + blur, half_ - blur, abs(x)) * (half_ / (half_ + blur * 0.5)); }
  vec3 fogged(vec3 c, vec3 at) { float d = distance(at, uEye); return mix(FOG, c, exp(-pow(d * uFogNear, 1.6))); }
  // In whole numbers: far down the road a fraction is too coarse, and the cells would not meet.
  float hash(vec2 p) {
    uvec2 q = uvec2(ivec2(p));
    uint h = q.x * 374761393u + q.y * 668265263u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return float((h ^ (h >> 16)) & 0xffffffu) / 16777215.0;
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 snowTone(vec3 at) { return vec3(0.40, 0.44, 0.52) * (0.78 + 0.24 * noise(at.xz * 0.35) + 0.14 * noise(at.xz * 2.1)); }
  `.replace("uniform float uOffset", "uniform float uFogNear, uOffset");

  const CAR_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec3 aNormal;
  layout(location = 2) in vec2 aWhat;
  uniform mat4 uView, uModel;
  out vec3 vAt, vNormal;
  out float vLight, vRow;
  flat out int vKind;
  uniform sampler2D uPalette;
  void main() {
    vec4 at = uModel * vec4(aAt, 1.0);
    vAt = at.xyz; vNormal = mat3(uModel) * aNormal;
    vLight = aWhat.x / 255.0; vRow = aWhat.y;
    vKind = int(texelFetch(uPalette, ivec2(int(aWhat.y + 0.5), 0), 0).a + 0.5);
    if (vKind == 5 && aAt.z < 0.0) vKind = 1;      // a towing hook at the front is as red as the lamps behind, but no lamp
    gl_Position = uView * at;
  }`;

  // The car stands under lamps that go by: each point looks up along its
  // mirrored ray and finds the lamp, the line on the wall or the dark there.
  const CAR_F = COMMON + `
  in vec3 vAt, vNormal;
  in float vLight, vRow;
  flat in int vKind;
  uniform sampler2D uPalette;
  uniform vec3 uOrigin, uForward, uRight, uAccent;
  uniform float uAhead, uLamps, uFlood, uStart, uBrake, uHead, uHeat, uWall, uGhost;
  out vec4 colour;

  vec3 around(vec3 p, vec3 r, float rough) {
    vec3 q = p - uOrigin;
    float f = dot(q, uForward), d = dot(q, uRight), rf = dot(r, uForward), rd = dot(r, uRight);
    vec3 c = mix(vec3(0.010, 0.012, 0.016), mix(vec3(0.030, 0.042, 0.070), vec3(0.012, 0.016, 0.026), clamp(r.y * 1.6, 0.0, 1.0)), smoothstep(-0.12, 0.06, r.y));
    if (r.y > 0.015) {
      float t = (CEILING - p.y) / r.y, blur = 0.03 + rough * t * 0.55;
      float along = mod(uAhead + f + rf * t + APART * 0.5, APART) - APART * 0.5, over = d + rd * t;
      float far_ = exp(-t * 0.018);
      float lamp = box(along, 0.55, blur) * box(over, 4.2, blur);
      float rail = box(abs(over) - 5.3, 0.10, blur);
      c += (vec3(9.5, 10.4, 12.0) * lamp + vec3(5.0, 5.8, 7.4) * rail) * far_ * uLamps;
      // Where there are no lamps, a wide soft light from high above.
      c += vec3(1.05, 1.12, 1.25) * uFlood * smoothstep(0.25, 0.95, r.y);
    }
    for (int side = -1; side <= 1; side += 2) {
      float to = rd * float(side);
      if (to > 0.02) {
        float t = (uWall - d * float(side)) / to, y = p.y + r.y * t;
        c += uAccent * box(y - 1.02, 0.05, 0.02 + rough * t * 0.5) * 0.8 * exp(-t * 0.02);
      }
    }
    // The five red lights, ahead of the car on the grid.
    if (uStart > 0.0 && rf > 0.05) {
      float t = (13.0 - f) / rf, y = p.y + r.y * t, over = d + rd * t;
      c += vec3(9.0, 0.30, 0.16) * uStart * box(y - 3.4, 0.7, 0.25 + rough * t * 0.5) * box(over, 3.2, 0.3 + rough * t * 0.5);
    }
    return c;
  }

  void main() {
    float row = clamp(vRow, 0.0, ${ROWS - 1}.0);
    int r0 = int(floor(row));
    vec3 paint = mix(texelFetch(uPalette, ivec2(r0, 0), 0).rgb, texelFetch(uPalette, ivec2(min(r0 + 1, ${ROWS - 1}), 0), 0).rgb, fract(row));
    vec3 n = normalize(vNormal), v = normalize(uEye - vAt);
    if (dot(n, v) < 0.0) n = normalize(n - 1.02 * dot(n, v) * v);
    float rough = 0.05, shine = 0.045, open = vLight;
    if (vKind == 2) { rough = 0.02; shine = 0.07; paint *= 0.35; }
    else if (vKind == 3) { rough = 0.38; shine = 0.045; }
    else if (vKind == 6) { rough = 0.6; shine = 0.02; }
    else if (vKind == 7) { rough = 0.7; shine = 0.03; }
    else if (vKind == 8) { rough = 0.22; shine = 0.13; }
    else if (vKind == 9) { rough = 0.2; shine = 0.45; }

    vec3 q = vAt - uOrigin;
    float along = mod(uAhead + dot(q, uForward) + APART * 0.5, APART) - APART * 0.5;
    float under = 0.62 + 0.55 * exp(-along * along / 14.0);
    // The lamp just gone and the next one light the sides that face them.
    float facing = 0.5 + 0.5 * n.y + 0.22 * dot(n, uForward) * -sign(along) * smoothstep(0.0, 3.0, abs(along));
    vec3 lit = vec3(0.92, 0.98, 1.10) * under * max(facing, 0.0) * uLamps * 0.95;
    lit += vec3(0.98, 1.0, 1.05) * uFlood * (0.30 + 0.75 * max(n.y, 0.0) + 0.25 * max(dot(n, normalize(-uForward + uRight * 0.7)), 0.0));
    lit += vec3(0.055, 0.07, 0.10);
    lit += uAccent * 0.05 * abs(dot(n, uRight)) * smoothstep(1.6, 0.4, vAt.y);
    lit += vec3(1.3, 0.05, 0.03) * uStart * max(dot(n, normalize(uForward + vec3(0, 0.25, 0))), 0.0);
    lit *= open * open;

    vec3 m = reflect(-v, n);
    float edge = pow(1.0 - max(dot(n, v), 0.0), 5.0);
    float mirror = mix(shine, 1.0, edge * (1.0 - rough) * 0.85);
    vec3 seen = around(vAt, m, rough);
    vec3 c = paint * lit * (1.0 - mirror) + seen * mirror * smoothstep(0.1, 0.75, open) * (vKind == 9 ? paint * 1.6 : vec3(1.0));

    if (vKind == 4) c = mix(c, vec3(5.0, 5.7, 6.8), uHead * 0.62 * smoothstep(0.35, 0.8, vLight));
    if (vKind == 5) c = mix(c, vec3(4.2, 0.10, 0.06), 0.30) + vec3(9.0, 0.30, 0.16) * uBrake;
    if (uHeat > 0.0) c += vec3(3.4, 0.62, 0.08) * uHeat * uHeat;
    colour = vec4(fogged(c, vAt), 1.0);
  }`;

  const ROAD_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec3 aRoad;
  uniform mat4 uView;
  out vec3 vAt; out vec3 vRoad;
  void main() { vAt = aAt; vRoad = aRoad; gl_Position = uView * vec4(aAt, 1.0); }`;

  const ROAD_F = COMMON + `
  in vec3 vAt; in vec3 vRoad;
  uniform sampler2D uMirror, uWords, uWear;
  uniform mediump sampler2DArray uGround;
  uniform vec2 uSize;
  uniform vec4 uCars[2];
  uniform vec3 uSizes[2];
  uniform vec4 uWord[5];
  uniform vec2 uFinish;
  uniform vec3 uAccent;
  uniform float uFlood, uHead, uBrake, uStart, uBox, uGhost, uSnow;
  out vec4 colour;

  float line(float x, float half_, float w) { return smoothstep(half_ + w, half_ - w, abs(x)); }
  float line(float x, float half_) { return line(x, half_, max(fwidth(x), 1e-3)); }
  /** As wall() in the page bends. */
  float bend(float b, float at, float long_) { float t = clamp((b - at) / long_, 0.0, 1.0); return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

  void main() {
    float b = vRoad.x, d = vRoad.y, lamps = vRoad.z, p = b + uOffset;
    float eye = distance(vAt, uEye), near_ = exp(-eye * 0.045);
    // The asphalt's own stones, twice, so that the eye does not find where they come round again.
    vec2 q = vec2(d, p);
    float mean = textureLod(uGround, vec3(0.5, 0.5, 0.0), 9.0).r, fine = texture(uGround, vec3(q / 1.4, 0.0)).r / mean;
    float grain = fine * 0.68 + texture(uGround, vec3(q.yx / 2.3 + 0.37, 0.0)).r / mean * 0.32;
    // What racing left on it: rubber, tar, patches. Once more as long and turned round, or the same mark is back every 56 metres.
    float worn = mix(texture(uWear, vec2(d / 16.0 + 0.5, p / 56.0)).r, texture(uWear, vec2(0.5 - d / 16.0, 0.37 - p / 91.0)).r, 0.34) * 2.0;
    float broad = noise(vec2(p * 0.07, d * 0.22));
    float on = line(d, ${HALF.toFixed(1)}), off = abs(d) - ${HALF.toFixed(1)};
    vec3 stone = mix(vec3(0.046, 0.048, 0.053), vec3(0.039, 0.041, 0.046), on) * pow(grain, 1.9) * (0.80 + 0.40 * broad);
    stone *= mix(1.0, pow(worn, 1.5), smoothstep(1.4, 0.2, off));

    // Where the corner opens: gravel where a car runs wide, grass inside it and behind the walls.
    float open_ = smoothstep(566.0, 590.0, b + 5.0 * noise(vec2(d * 0.3, 2.0))) * smoothstep(752.0, 728.0, b + 5.0 * noise(vec2(d * 0.3, 7.0)));
    float ragged = (noise(vec2(p * 0.8, d * 0.8)) - 0.5) * 0.5 + (noise(vec2(p * 5.0, d * 5.0)) - 0.5) * 0.16;
    float gravel = smoothstep(-0.12, 0.12, -d - 9.5 + ragged) * open_, grass = smoothstep(-0.15, 0.15, d - 8.3 + ragged) * smoothstep(548.0, 566.0, b) * smoothstep(752.0, 736.0, b);
    float beyond = smoothstep(0.3, 0.5, abs(d) - (d < 0.0 ? 9.4 + 9.0 * bend(b, 560.0, 50.0) * (1.0 - bend(b, 730.0, 60.0)) : 9.4 + 5.0 * bend(b, 540.0, 50.0) * (1.0 - bend(b, 730.0, 60.0))));
    grass = max(grass, beyond * smoothstep(430.0, 470.0, b) * smoothstep(860.0, 820.0, b));
    gravel *= 1.0 - beyond;
    float loose = max(gravel, grass);
    if (loose > 0.0) {
      vec3 g = texture(uGround, vec3(q / 1.6, 1.0)).rgb, h = texture(uGround, vec3(q / 1.3, 2.0)).rgb;
      // Tracks of those who ended here, and the grass mown in stripes.
      float rake = 0.86 + 0.14 * sin(d * 7.0 + 1.5 * noise(vec2(p * 0.2, d * 0.2))), mown = 0.92 + 0.16 * step(0.5, fract(d / 3.2));
      stone = mix(stone, g * g * vec3(0.27, 0.25, 0.22) * rake * (0.75 + 0.5 * broad), gravel);
      stone = mix(stone, h * h * vec3(0.20, 0.17, 0.20) * mown * (0.60 + 0.65 * noise(vec2(p * 0.35, d * 0.35))), grass);
    }

    float paint = line(abs(d) - ${(HALF - 0.32).toFixed(2)}, 0.075);
    vec3 dye = vec3(0.62);
    // Kerbs lie here, inside at the apex and outside where the car runs wide: the snow keeps off them.
    float in_ = smoothstep(618.0, 622.0, b) * smoothstep(690.0, 686.0, b), out_ = smoothstep(688.0, 692.0, b) * smoothstep(752.0, 748.0, b) + smoothstep(556.0, 560.0, b) * smoothstep(604.0, 600.0, b);

    // The grid: slots on both sides, ours is the first.
    if (b > -70.0 && b < 9.0) {
      float slot = mod(b + 70.0, 8.0) - 6.6, lane = mod(floor((b + 70.0) / 8.0), 2.0) < 0.5 ? 2.6 : -2.6;
      float wb = fwidth(b), wd = fwidth(d);
      float front = line(slot, 0.06, wb) * line(d - lane, 1.35, wd), side = line(abs(d - lane) - 1.35, 0.06, wd) * step(-1.3, slot) * step(slot, 0.06);
      paint = max(paint, max(front, side));
    }
    for (int i = 0; i < 5; i++) {
      vec2 at = vec2((d + uWord[i].z) / (2.0 * uWord[i].z), (b - uWord[i].x) / uWord[i].y);
      if (uWord[i].w > 0.5) at = 1.0 - at;      // to be read by who looks back
      if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
        float ink = texture(uWords, vec2(at.x, (float(i) + 1.0 - at.y) / 7.0)).r;
        paint = max(paint, ink * (0.72 + 0.28 * noise(vec2(p, d) * 14.0)));
      }
    }
    // The finish line, two rows of squares.
    if (b > uFinish.x && b < uFinish.x + 1.8 && on > 0.5) {
      float square = mod(floor((b - uFinish.x) / 0.6) + floor(d / 0.6 + 100.0), 2.0);
      paint = 1.0; dye = mix(vec3(0.02), vec3(0.62), square);
    }
    // The box the car stops in.
    vec2 r = vec2(d + 1.7, b - uBox);
    float frame_ = line(abs(r.x) - 2.3, 0.07) * step(abs(r.y), 3.4) + line(abs(r.y) - 3.4, 0.07) * step(abs(r.x), 2.37);
    paint = max(paint, frame_);
    dye = mix(dye, vec3(0.62, 0.45, 0.04), step(0.5, frame_));

    paint *= mix(0.86, smoothstep(0.50, 0.86, grain + (worn - 1.0) * 0.55), 0.35 + 0.55 * near_);
    stone = mix(stone, dye * (0.66 + 0.30 * grain) * mix(1.0, worn, 0.45), paint);

    // In winter: snow past the white lines, up to the walls, and a little of it blown over the asphalt.
    float snow = 0.0;
    if (uSnow > 0.0) {
      float edge = abs(d) + (noise(vec2(p * 0.45, d * 0.6)) - 0.5) * 1.5 + (noise(vec2(p * 2.3, d * 2.1)) - 0.5) * 0.5, from = ${(HALF + 0.45).toFixed(2)} + 1.2 * (d > 0.0 ? in_ : out_);
      snow = smoothstep(from, from + 1.0, edge);
      snow = max(snow, 0.16 * smoothstep(0.42, 0.85, noise(vec2(p * 0.12, d * 0.7)) * 0.7 + noise(vec2(p * 0.8, d * 2.6)) * 0.3) * smoothstep(1.0, 4.5, abs(d))) * uSnow;
      stone = mix(stone, snowTone(vAt) * mix(1.0, 0.30, uFlood), snow);
    }

    // Light: the lamps above, the car's own, the walls' lines.
    float along = mod(p + APART * 0.5, APART) - APART * 0.5;
    vec3 lit = vec3(0.92, 0.98, 1.10) * lamps * (0.42 + 0.55 * exp(-along * along / 18.0)) * exp(-d * d / 90.0);
    lit += vec3(0.98, 1.0, 1.05) * uFlood * 0.9 + vec3(0.03, 0.04, 0.06);
    float shadow = 1.0, glow = 0.0, red = 0.0;
    for (int i = 0; i < 2; i++) {
      if (i == 1 && uGhost < 0.5) break;
      vec2 q = vAt.xz - uCars[i].xy, f = uCars[i].zw; vec3 size = uSizes[i];
      float ahead = dot(q, f), aside = dot(q, vec2(-f.y, f.x));
      vec2 e = vec2(abs(aside) - size.z + 0.20, abs(ahead - (size.x + size.y) * 0.5) - (size.x - size.y) * 0.5 + 0.35);
      float out2 = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
      shadow *= mix(1.0, 0.05, smoothstep(0.75, -0.35, out2));
      float n = ahead - size.x + 0.4;
      if (n > 0.0) {
        float w = 0.55 + 0.17 * n;
        glow += (exp(-pow((aside - 0.7) / w, 2.0)) + exp(-pow((aside + 0.7) / w, 2.0))) * smoothstep(0.2, 3.5, n) * exp(-n * 0.045) * 1.15;
      }
      float a = size.y - ahead;
      red += exp(-aside * aside / 1.8) * smoothstep(-0.4, 0.6, a) * exp(-max(a, 0.0) * 0.7);
    }
    lit += vec3(0.95, 0.98, 1.05) * glow * uHead * (1.0 - 0.6 * uFlood);
    lit += vec3(1.4, 0.06, 0.03) * red * (0.10 + uBrake);
    lit += vec3(1.2, 0.05, 0.03) * uStart * exp(-pow((b - 9.0) / 9.0, 2.0)) * exp(-d * d / 40.0);
    lit += uAccent * 0.07 * exp(-max(9.4 - abs(d), 0.0) * 0.9) * (1.0 - uFlood * 0.8);
    lit *= shadow;

    // Damp asphalt: puddles mirror, the rest only shines far away.
    vec3 v = normalize(uEye - vAt);
    float wet = smoothstep(0.34, 0.86, noise(vec2(p * 0.11, d * 0.32)) * 0.65 + noise(vec2(p * 0.43, d * 0.8) + 7.0) * 0.35);
    // Tar is smooth and shines, loose stones and grass do not.
    wet = clamp(wet + smoothstep(0.72, 0.45, worn) * 0.20, 0.0, 1.0);
    float bump = (fine - 1.0) * near_;
    vec2 at = gl_FragCoord.xy / uSize + vec2(bump * 0.006, bump * 0.016) * (1.15 - wet);
    // Lamps smear towards the eye on asphalt: a few looks up and down the screen rather than one.
    vec3 seen = vec3(0.0);
    float reach = mix(0.075, 0.016, wet), soft = mix(4.0, 2.2, wet), jog = hash(gl_FragCoord.xy), cell = 2.0 * exp2(soft) / uSize.x;
    for (int i = 0; i < 7; i++) {
      float k = (float(i) + jog - 0.5) / 3.0 - 1.0, j = fract(jog + float(i) * 0.618) - 0.5;
      seen += min(textureLod(uMirror, at + vec2(j * cell, k * reach), soft).rgb, vec3(1.3)) * (1.0 - 0.72 * abs(k));
    }
    seen /= 4.12;
    float edge = pow(1.0 - max(v.y, 0.0), 4.0);
    float mirror = mix(0.05, 0.62, edge) * mix(0.45, 1.0, wet) * mix(1.0, clamp(grain, 0.5, 1.5), 0.65 * near_ * (1.0 - wet)) * (1.0 - 0.45 * paint) * (1.0 - 0.94 * snow) * (1.0 - 0.95 * loose);
    vec3 c = stone * lit + seen * mirror * mix(0.5, 1.0, shadow);
    colour = vec4(fogged(c, vAt), 1.0);
  }`;

  // The lamps over the road.
  const PLAIN_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec4 aWhat;
  uniform mat4 uView;
  out vec3 vAt; out vec4 vWhat;
  void main() { vAt = aAt; vWhat = aWhat; gl_Position = uView * vec4(aAt, 1.0); }`;
  const PLAIN_F = COMMON + `
  in vec3 vAt; in vec4 vWhat;
  uniform float uTop;
  out vec4 colour;
  void main() {
    // Gone when the camera is above them.
    vec3 c = (vWhat.x > 2.5 ? vec3(5.0, 5.8, 7.4) : vec3(9.5, 10.4, 12.0)) * vWhat.y;
    colour = vec4(fogged(c, vAt) * uTop, uTop);
  }`;

  // The lines driven, on the road.
  const LINE_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec4 aWhat;
  uniform mat4 uView;
  uniform vec2 uWide;
  out vec4 vWhat; out float vB;
  void main() { vWhat = aWhat; vB = aWhat.x; gl_Position = uView * vec4(aAt, 1.0); }`;
  const LINE_F = COMMON + `
  in vec4 vWhat;
  uniform vec3 uTint; uniform float uAlpha, uDone;
  out vec4 colour;
  void main() {
    float side = abs(vWhat.z), w = fwidth(vWhat.z);
    float edge = max(fwidth(vWhat.y), 0.004);
    vec3 c = mix(uTint, vec3(2.2, 0.05, 0.035) * (0.45 + 0.55 * vWhat.y), smoothstep(0.05 - edge, 0.05 + edge, vWhat.y));
    float a = smoothstep(1.0, 1.0 - 2.0 * w, side) * uAlpha * smoothstep(505.0, 535.0, vWhat.x) * smoothstep(800.0, 765.0, vWhat.x);
    a *= vWhat.x < uDone ? 1.0 : 0.42;
    colour = vec4(c * a, a);
  }`;

  const GLOW_V = COMMON + `
  uniform mat4 uView; uniform vec3 uAt; uniform vec2 uWide;
  out vec2 vAt;
  void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vAt = q; vec4 c = uView * vec4(uAt, 1.0); gl_Position = c + vec4(q * uWide * c.w, 0.0, 0.0); }`;
  const GLOW_F = COMMON + `
  in vec2 vAt; uniform vec3 uTint; out vec4 colour;
  void main() {
    float r = length(vAt), core = exp(-r * r * 22.0), halo = pow(max(1.0 - r, 0.0), 3.0) * 0.16;
    float streak = exp(-abs(vAt.y) * 60.0) * pow(max(1.0 - abs(vAt.x), 0.0), 2.0) * 0.22;
    colour = vec4(uTint * (core + halo + streak), 0.0);
  }`;

  const FULL_V = `#version 300 es
  out vec2 vAt;
  void main() { vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0); }`;
  const DOWN_F = `#version 300 es
  precision highp float;
  in vec2 vAt; uniform sampler2D uFrom; uniform vec2 uTexel; uniform float uFirst; out vec4 colour;
  vec3 at(vec2 o) { return min(texture(uFrom, vAt + o * uTexel).rgb, vec3(24.0)); }
  void main() {
    vec3 c = at(vec2(0)) * 4.0 + at(vec2(-1, -1)) + at(vec2(1, -1)) + at(vec2(-1, 1)) + at(vec2(1, 1));
    c /= 8.0;
    if (uFirst > 0.5) c *= smoothstep(0.9, 3.4, max(c.r, max(c.g, c.b)));
    colour = vec4(c, 1.0);
  }`;
  const UP_F = `#version 300 es
  precision highp float;
  in vec2 vAt; uniform sampler2D uFrom; uniform vec2 uTexel; out vec4 colour;
  vec3 at(vec2 o) { return texture(uFrom, vAt + o * uTexel).rgb; }
  void main() {
    vec3 c = at(vec2(-2, 0)) + at(vec2(2, 0)) + at(vec2(0, 2)) + at(vec2(0, -2)) + 2.0 * (at(vec2(-1, 1)) + at(vec2(1, 1)) + at(vec2(1, -1)) + at(vec2(-1, -1)));
    colour = vec4(c / 12.0 * 0.86, 1.0);
  }`;
  const LAST_F = `#version 300 es
  precision highp float;
  in vec2 vAt; uniform sampler2D uFrom, uBloom; uniform vec2 uFar; uniform float uRush, uClock, uAspect, uDim; out vec4 colour;
  vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  void main() {
    vec2 way = vAt - uFar;
    vec3 c = texture(uFrom, vAt).rgb;
    if (uRush > 0.004) {
      // What is far from where the road goes smears towards it, the car in the middle stays sharp.
      float reach = uRush * smoothstep(0.16, 0.75, length(way * vec2(uAspect, 1.0)));
      float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 s = vec3(0.0);
      for (int i = 0; i < 8; i++) s += texture(uFrom, vAt - way * reach * ((float(i) + jitter) / 8.0)).rgb;
      c = mix(c, s / 8.0, smoothstep(0.0, 0.01, reach));
    }
    c += texture(uBloom, vAt).rgb * 0.17;
    c *= 1.0 - 0.42 * smoothstep(0.45, 1.05, length((vAt - 0.5) * vec2(1.15, 1.0)));
    c = pow(film(c * 1.18 * uDim), vec3(1.0 / 2.2));
    c += (fract(sin(dot(gl_FragCoord.xy + fract(uClock) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;
    colour = vec4(c, 1.0);
  }`;

  // ---------- The scene ----------

  async function open(canvas, { car: carUrl, words, line, circuit: build, winter: dress_ = null }) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no WebGL 2");
    const deep = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_float_linear");
    const COLOUR = deep ? gl.RGBA16F : gl.RGBA8, KIND = deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    function program(vertex, fragment) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
        const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    }
    const carP = program(CAR_V, CAR_F), roadP = program(ROAD_V, ROAD_F), plainP = program(PLAIN_V, PLAIN_F), lineP = program(LINE_V, LINE_F),
      glowP = program(GLOW_V, GLOW_F), downP = program(FULL_V, DOWN_F), upP = program(FULL_V, UP_F), lastP = program(FULL_V, LAST_F);

    /** Snow, firs and bulbs, in their season only: winter.js. */
    let winter = null;

    function mesh(data, index, layout, stride) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      layout.forEach(([size, type, normal, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, normal, stride, at); });
      const order = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: index.length, buffer, drop() { gl.deleteVertexArray(vao); gl.deleteBuffer(buffer); gl.deleteBuffer(order); } };
    }

    // The road and what stands along it.
    const SIDES = [-46, -30, -20, -13, -9.4, -7.8, -6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6, 7.8, 9.4, 13, 17];
    const roadMesh = (() => {
      const at = [], index = [];
      let rows = 0;
      for (let b = FROM; b <= TO; b += 2, rows++) {
        const r = road.here(b), light = lamps(b);
        for (const d of SIDES) at.push(r.at[0] + r.right[0] * d, 0, r.at[2] + r.right[2] * d, b, d, light);
      }
      for (let i = 0; i < rows - 1; i++)
        for (let k = 0; k < SIDES.length - 1; k++) {
          const a = i * SIDES.length + k, c = a + SIDES.length;
          index.push(a, a + 1, c, a + 1, c + 1, c);
        }
      return mesh(new Float32Array(at), new Uint32Array(index), [[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12]], 24);
    })();
    /** The lamps near the car, made afresh each frame since they go by the offset. */
    const overhead = (() => {
      const most = 46, data = new Float32Array(most * 3 * 4 * 7), index = new Uint32Array(most * 3 * 6);
      for (let q = 0; q < most * 3; q++) index.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2], q * 6);
      const made = mesh(data, index, [[3, gl.FLOAT, false, 0], [4, gl.FLOAT, false, 12]], 28);
      return {
        ...made,
        fill(b, offset) {
          let n = 0;
          const quad = (c0, c1, d0, d1, y0, y1, what, power) => {
            [[c0, d0, y0], [c0, d1, y0], [c1, d0, y1], [c1, d1, y1]].forEach(([c, d, y]) => { data.set([...road.place(c, d, y), what, power, 0, 0], n); n += 7; });
          };
          const first = Math.ceil((b + offset - 60) / 14) * 14 - offset;
          for (let i = 0; i < most; i++) {
            const at = first + i * 14, power = lamps(at);
            if (at > TO - 20 || at < FROM + 20 || power < 0.02) continue;
            quad(at - 0.55, at + 0.55, -4.2, 4.2, 6.4, 6.4, 2, power);
            quad(at, at + 14, -5.4, -5.2, 6.4, 6.4, 3, Math.min(power, lamps(at + 14)));
            quad(at, at + 14, 5.2, 5.4, 6.4, 6.4, 3, Math.min(power, lamps(at + 14)));
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, made.buffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n);
          this.count = n / 28 * 6;
        },
      };
    })();

    const few = innerWidth < 700, along = { gl, COMMON, program, mesh, road, wall, lamps, half: HALF, from: FROM, to: TO, few };
    if (dress_) winter = dress_(along);


    /** A driven line: along(b) gives how far to the right and how hard the brake is. */
    function lineMesh(along) {
      const at = [], index = [];
      let last = -1;
      for (let b = 480; b <= 830; b += 1.5) {
        const { d, brake } = along(b), first = at.length / 7;
        for (const s of [-1, 1]) at.push(...road.place(b, d + s * 0.17, 0.09), b, brake, s, 0);
        if (last >= 0) index.push(last, last + 1, first, last + 1, first + 1, first);
        last = first;
      }
      return mesh(new Float32Array(at), new Uint32Array(index), [[3, gl.FLOAT, false, 0], [4, gl.FLOAT, false, 12]], 28);
    }

    const LAYOUT = [[3, gl.FLOAT, false, 0], [3, gl.BYTE, true, 12], [2, gl.UNSIGNED_BYTE, false, 16]];
    /** A car ready to be driven: its size, its parts in the graphics card and where its lamps are. */
    async function load(url) {
      const { parts: read, ...shape } = await readCar(url), parts = {};
      for (const [name, part] of Object.entries(read)) parts[name] = mesh(part.data, part.index, LAYOUT, 20);
      // The middle of the glass at the front on each side, and of the red at the back.
      const where = (kind, test) => {
        const sum = [0, 0, 0]; let n = 0;
        const { floats, data } = read.body;
        for (let i = 0; i < floats.length / 5; i++) {
          const x = floats[i * 5], y = floats[i * 5 + 1], z = floats[i * 5 + 2];
          if (data[i * 20 + 17] === kind && x > 0 && test(z)) { sum[0] += x; sum[1] += y; sum[2] += z; n++; }
        }
        return n ? sum.map((v) => v / n) : null;
      };
      return {
        shape, parts, headlamp: where(4, (z) => z < 0) || [0.7, 0.6, shape.nose + 0.3], taillamp: where(5, (z) => z > 0) || [0.8, 0.8, shape.tail - 0.1],
        drop() { for (const part of Object.values(parts)) part.drop(); },
      };
    }
    let [circuit, model] = await Promise.all([build(along), load(carUrl)]);

    function texture(make) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      make();
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    const palette = () => texture(() => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROWS, 1, 0, gl.RGBA, gl.FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    });
    const mine = palette(), theirs = palette();
    function dress(into, hex) {
      gl.bindTexture(gl.TEXTURE_2D, into);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROWS, 1, gl.RGBA, gl.FLOAT, paletteFor(rgb(hex)));
    }
    let accent = [0, 0, 0];
    function setLine(hex) {
      dress(mine, hex);
      accent = rgb(hex).map((v) => Math.pow(v / 255, 2.2));
      const most = Math.max(...accent, 0.05);
      accent = accent.map((v) => v / most);
    }
    setLine(line);
    dress(theirs, 0xF29A1F);

    // Words painted on the road, four of them, and for the walls our name and the winter greeting.
    const paper = document.createElement("canvas");
    paper.width = 1024; paper.height = 1792;
    const wordsT = texture(() => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    });
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    function setWords(list, greeting = "SimpleInputs") {
      const g = paper.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, 1024, 1792);
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
      list.concat("SimpleInputs", greeting).forEach((word, i) => {
        g.font = `800 ${i < 5 ? 230 : 180}px Onest, sans-serif`;
        const wide = g.measureText(word).width, k = Math.min(960 / wide, i < 5 ? 3 : 1);
        g.save(); g.translate(512, i * 256 + (i < 5 ? 210 : 190)); g.scale(k, i < 5 ? 1.12 : 1); g.fillText(word, 0, 0); g.restore();
      });
      gl.bindTexture(gl.TEXTURE_2D, wordsT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    }
    setWords(...words);

    // What it is drawn into.
    let size = [0, 0], soft = null, clear = null, mirror = null, blooms = [];
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    function target(w, h, { depth = false, many = false, mips = false } = {}) {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      let t = null, c = null, z = null;
      if (many) {
        c = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, c);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, COLOUR, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      } else {
        t = texture(() => {
          gl.texStorage2D(gl.TEXTURE_2D, mips ? 6 : 1, COLOUR, w, h);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        });
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      }
      if (depth) {
        z = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, z);
        if (many) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
        else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
      }
      return { f, t, w, h, drop() { gl.deleteFramebuffer(f); if (t) gl.deleteTexture(t); if (c) gl.deleteRenderbuffer(c); if (z) gl.deleteRenderbuffer(z); } };
    }
    function resize(w, h) {
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      if (w === size[0] && h === size[1]) return;
      size = [w, h];
      canvas.width = w; canvas.height = h;
      for (const t of [soft, clear, mirror, ...blooms]) t?.drop();
      soft = target(w, h, { depth: true, many: true });
      clear = target(w, h);
      mirror = target(Math.max(64, w >> 1), Math.max(64, h >> 1), { depth: true, mips: true });
      blooms = [];
      for (let i = 1; i <= 6; i++) blooms.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
    }

    const full = gl.createVertexArray();
    let view = null;

    function common(P, eye, s) {
      gl.useProgram(P.p);
      gl.uniform3fv(P.u.uEye, eye);
      gl.uniform1f(P.u.uFogNear, s.fog);
      if (P.u.uOffset) gl.uniform1f(P.u.uOffset, s.offset);
      if (P.u.uClock) gl.uniform1f(P.u.uClock, s.clock);
      if (P.u.uAccent) gl.uniform3fv(P.u.uAccent, accent);
      if (P.u.uFlood) gl.uniform1f(P.u.uFlood, s.flood);
      if (P.u.uSnow) gl.uniform1f(P.u.uSnow, winter ? 1 : 0);
    }
    function draw(m) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); }

    /** Puts a car on the road, or that far ahead of its place on it, and works out where its parts are. */
    function stand({ b, d, ahead = 0, yaw = 0, pitch = 0, roll = 0, steer = 0, gone = 0, model: own = model }) {
      b += ahead;
      const r = road.here(b), h = r.heading + yaw, { shape } = own;
      const forward = [Math.sin(h), 0, -Math.cos(h)], right = [Math.cos(h), 0, Math.sin(h)];
      const at = add(r.at, r.right, d), base = frame(right, [0, 1, 0], [-forward[0], 0, -forward[2]], at);
      const body = mul(base, mul(moved(0, 0.3, 0), mul(mul(turnX(-pitch), turnZ(roll)), moved(0, -0.3, 0))));
      const wheels = [0, 1, 2, 3].map((w) => {
        const front = w < 2, left = w % 2 === 0, radius = front ? shape.frontWheel : shape.rearWheel;
        const hub = mul(base, mul(moved((front ? shape.frontTrack : shape.rearTrack) * (left ? -1 : 1), radius, front ? shape.frontAxle : shape.rearAxle), front ? turnY(-steer) : moved(0, 0, 0)));
        const still = mul(hub, turnY(left ? Math.PI : 0));
        return { front, still, turned: mul(hub, mul(turnX(-gone / radius % (Math.PI * 2)), turnY(left ? Math.PI : 0))) };
      });
      return { at, forward, right, base, body, wheels, b, d, heading: h, ...own };
    }

    function drawCar(car, colours, s, ghost) {
      const u = carP.u, { parts } = car;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, colours); gl.uniform1i(u.uPalette, 0);
      const r = road.here(car.b);
      gl.uniform3fv(u.uOrigin, r.at); gl.uniform3fv(u.uForward, r.forward); gl.uniform3fv(u.uRight, r.right);
      gl.uniform1f(u.uAhead, car.b + s.offset); gl.uniform1f(u.uLamps, lamps(car.b)); gl.uniform1f(u.uWall, wall(car.b, 1));
      gl.uniform1f(u.uStart, ghost ? 0 : s.start); gl.uniform1f(u.uBrake, ghost ? 0 : s.brake); gl.uniform1f(u.uHead, s.head); gl.uniform1f(u.uHeat, 0);
      gl.uniformMatrix4fv(u.uModel, false, car.body);
      draw(parts.body);
      if (parts.odd) draw(parts.odd);
      if (parts.fine) draw(parts.fine);
      for (const w of car.wheels) {
        const end = w.front ? "front" : "rear";
        gl.uniform1f(u.uHeat, 0); gl.uniformMatrix4fv(u.uModel, false, w.turned); draw(parts["wheel." + end]);
        gl.uniform1f(u.uHeat, ghost ? 0 : s.heat); gl.uniformMatrix4fv(u.uModel, false, w.still); draw(parts["disc." + end]);
      }
    }

    function glow(V, at, tint, wide) {
      gl.uniformMatrix4fv(glowP.u.uView, false, V);
      gl.uniform3fv(glowP.u.uAt, at); gl.uniform3fv(glowP.u.uTint, tint); gl.uniform2f(glowP.u.uWide, wide, wide * size[0] / size[1]);
      gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    let yours = null, other = null;

    function things(V, eye, s, car, ghost, into) {
      common(carP, eye, s);
      gl.uniformMatrix4fv(carP.u.uView, false, V);
      drawCar(car, mine, s, false);
      if (ghost) drawCar(ghost, s.leaving ? mine : theirs, s, true);
      common(plainP, eye, s);
      gl.uniformMatrix4fv(plainP.u.uView, false, V);
      gl.uniform1f(plainP.u.uTop, s.top);
      if (s.top > 0.01) {
        if (s.top < 0.99) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
        draw(overhead);
        gl.disable(gl.BLEND); gl.depthMask(true);
      }
      circuit.stand(V, eye, s, common, wordsT, into === mirror, !!winter);
      winter?.stand(V, eye, s, common, into === mirror);
    }

    function render(s) {
      const [w, h] = size, { eye, at, up, fov, shift } = s.camera;
      const near = clamp(Math.hypot(...sub(eye, at)) * 0.04, 0.08, 4), P = lens(fov, w / h, near, 700, shift);
      const facing_ = look(eye, at, up), V = mul(P, facing_), axes = [0, 1, 2].map((k) => [facing_[k], facing_[4 + k], facing_[8 + k]]);
      view = V;
      const car = stand(s.car), second = s.leaving || s.ghost, ghost = second ? stand(second) : null;
      overhead.fill(s.car.b, s.offset);
      winter?.set(s);
      circuit.set(s, V, eye, !!winter);
      const metre = h * 0.5 / Math.tan(fov * Math.PI / 360);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true);
      gl.clearColor(0.0075, 0.0100, 0.0165, 1);

      // The world upside down under the road, for the damp asphalt.
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f);
      gl.viewport(0, 0, mirror.w, mirror.h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const under = [eye[0], -eye[1], eye[2]], U = mul(V, flip);
      things(U, under, s, car, ghost, mirror);
      circuit.sky(under, s, common, axes, fov, w / h, shift, -1);
      winter?.shine(U, under, s, common, mirror.w, mirror.h, metre * mirror.h / h);
      gl.bindTexture(gl.TEXTURE_2D, mirror.t);
      gl.generateMipmap(gl.TEXTURE_2D);

      gl.bindFramebuffer(gl.FRAMEBUFFER, soft.f);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      things(V, eye, s, car, ghost, soft);

      common(roadP, eye, s);
      const r = roadP.u;
      gl.uniformMatrix4fv(r.uView, false, V);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wordsT); gl.uniform1i(r.uWords, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, circuit.ground); gl.uniform1i(r.uGround, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, circuit.wear); gl.uniform1i(r.uWear, 3);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mirror.t); gl.uniform1i(r.uMirror, 0);
      gl.uniform2f(r.uSize, w, h);
      const both = [car, ghost || car].flatMap((c) => [c.at[0], c.at[2], c.forward[0], c.forward[2]]);
      gl.uniform4fv(r.uCars, both);
      gl.uniform3fv(r.uSizes, [car, ghost || car].flatMap(({ shape }) => [-shape.nose, -shape.tail, Math.max(shape.frontTrack, shape.rearTrack) + 0.2]));
      gl.uniform1f(r.uGhost, ghost ? 1 : 0);
      gl.uniform4fv(r.uWord, s.words.flat());
      gl.uniform2f(r.uFinish, s.finish, 0);
      gl.uniform1f(r.uBox, s.box);
      gl.uniform1f(r.uHead, s.head); gl.uniform1f(r.uBrake, s.brake); gl.uniform1f(r.uStart, s.start);
      draw(roadMesh);
      circuit.sky(eye, s, common, axes, fov, w / h, shift, 1);
      circuit.net(V, eye, s, common);

      gl.enable(gl.BLEND); gl.depthMask(false);
      if (s.lines > 0.01 && yours) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        common(lineP, eye, s);
        gl.uniformMatrix4fv(lineP.u.uView, false, V);
        gl.uniform1f(lineP.u.uAlpha, s.lines);
        gl.uniform3f(lineP.u.uTint, 1.1, 0.42, 0.03); gl.uniform1f(lineP.u.uDone, s.ghost ? s.ghost.b : 0); draw(other);
        gl.uniform3fv(lineP.u.uTint, accent.map((v) => v * 1.25)); gl.uniform1f(lineP.u.uDone, s.car.b); draw(yours);
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      common(glowP, eye, s);
      for (const [c, own] of [[car, true], [ghost, false]]) {
        if (!c) continue;
        const { headlamp, taillamp } = c;
        const seen = (local) => { const p = add(add(add(c.at, c.right, local[0]), c.forward, -local[2]), [0, 1, 0], local[1]); return p; };
        const facing = dot(unit(sub(eye, c.at)), c.forward), dist = Math.hypot(...sub(eye, c.at));
        const wide = clamp(1.9 / dist, 0.02, 0.5);
        for (const side of [-1, 1]) {
          const front = clamp((facing - 0.12) * 1.5) ** 2 * s.head;
          if (front > 0.01) glow(V, seen([headlamp[0] * side, headlamp[1], headlamp[2] - 0.12]), [0.42 * front, 0.49 * front, 0.62 * front], wide * 0.7);
          const back = clamp((-facing - 0.1) * 1.4) * (0.16 + (own ? s.brake : 0));
          if (back > 0.01) glow(V, seen([taillamp[0] * side, taillamp[1], taillamp[2] + 0.12]), [1.3 * back, 0.07 * back, 0.04 * back], wide * 0.75);
        }
      }
      gl.disable(gl.BLEND); gl.depthMask(true);
      if (winter) {
        winter.shine(V, eye, s, common, w, h, metre);
        winter.fall(V, eye, unit(sub(at, eye)), s, common, w, h, metre, car, car.shape);
      }

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft.f);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, clear.f);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

      // What is brighter than paper spreads.
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(full);
      gl.activeTexture(gl.TEXTURE0);
      const pass = (P, from, to, extra) => {
        gl.useProgram(P.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h);
        gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform1i(P.u.uFrom, 0); gl.uniform2f(P.u.uTexel, 1 / from.w, 1 / from.h);
        extra?.(P.u);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      blooms.forEach((to, i) => pass(downP, i ? blooms[i - 1] : clear, to, (u) => gl.uniform1f(u.uFirst, i ? 0 : 1)));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = blooms.length - 1; i > 0; i--) pass(upP, blooms[i], blooms[i - 1]);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(lastP.p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, blooms[0].t); gl.uniform1i(lastP.u.uBloom, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, clear.t); gl.uniform1i(lastP.u.uFrom, 0);
      const far = project(add(car.at, car.forward, 60), true);
      gl.uniform2f(lastP.u.uFar, clamp(far[0], 0.1, 0.9), clamp(far[1], 0.1, 0.9));
      gl.uniform1f(lastP.u.uRush, s.rush); gl.uniform1f(lastP.u.uClock, s.clock); gl.uniform1f(lastP.u.uAspect, w / h); gl.uniform1f(lastP.u.uDim, s.dim);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return car;
    }

    /** Where a place is on the screen: shares of its width and height, from the bottom left when raw. */
    function project(p, raw) {
      const v = view, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
      const x = (v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w * 0.5 + 0.5, y = (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w * 0.5 + 0.5;
      return [x, raw ? y : 1 - y, w];
    }

    return {
      render, resize, project, setLine, setWords, stand, load,
      /** From now on the page is driven in this car; the one before is the caller's to drop. */
      use(next) { const before = model; model = next; return before; },
      get shape() { return model.shape; },
      setLines(a, b) { yours = lineMesh(a); other = lineMesh(b); },
      get size() { return size; },
      get snows() { return !!winter; },
      get standing() { return circuit.drawn; },
      get lost() { return gl.isContextLost(); },
    };
  }

  window.Scene = { open, road, clamp, mix, mix3, smooth, add, sub, unit };
})();
