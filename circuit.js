// What stands along the road: the walls with their fence, the grandstand, the
// pit building, the frames that carry the lamps, and in the corner the kerbs,
// tyres, masts and trees. All of it was modelled and lit in Blender
// (helpers/env): a part is a mesh and a picture of the light that falls on it.
//
// A part is made along a straight line and bent along the road here: its x is
// the way out from the wall's face, its y the way along, its z the height.

export default async function circuit({ gl, COMMON, program, road, wall, lamps, half, from, to, few }) {
  // The pictures have a version of their own: they change less often than the code.
  const here = new URL(import.meta.url), file = (name) => new URL(`env/${name}?v=1`, here);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const random = (a, b, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };

  // ---------- The files ----------

  const picture = async (name) => createImageBitmap(await (await fetch(file(name))).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  function smooth(kind, levels) {
    gl.generateMipmap(kind);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (levels) gl.texParameteri(kind, gl.TEXTURE_MAX_LEVEL, levels);
    if (aniso) gl.texParameterf(kind, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(few ? 4 : 8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }

  async function kit() {
    const plain = (await fetch(file("kit.bin"))).body.pipeThrough(new DecompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(plain).arrayBuffer());
    const long = new DataView(bytes.buffer).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long)));
    let p = 4 + long;
    const take = (n) => { p += n; return bytes.subarray(p - n, p); };
    return list.map(({ name, points, corners, solid, wide, low, span }) => {
      // Each figure's low bytes, then its high ones; places are steps from one point to the next.
      const places = (n) => { const a = take(n), b = take(n), out = new Uint16Array(n); for (let i = 0, v = 0; i < n; i++) out[i] = v = v + (a[i] | b[i] << 8) & 65535; return out; };
      const at = [places(points), places(points), places(points)], facing = [take(points), take(points), take(points)], uv = [places(points), places(points)], kind = take(points);
      const data = new ArrayBuffer(points * 20), f = new Float32Array(data), s = new Uint8Array(data), u = new Uint16Array(data);
      for (let i = 0; i < points; i++) {
        for (let k = 0; k < 3; k++) { f[i * 5 + k] = low[k] + at[k][i] / 65535 * span[k]; s[i * 20 + 12 + k] = facing[k][i]; }
        s[i * 20 + 15] = kind[i]; u[i * 10 + 8] = uv[0][i]; u[i * 10 + 9] = uv[1][i];
      }
      const a = take(corners), b = take(corners), c = wide ? [take(corners), take(corners)] : null, index = new Uint32Array(corners);
      for (let i = 0, newest = 0; i < corners; i++) {
        index[i] = newest - (a[i] + b[i] * 256 + (c ? c[0][i] * 65536 : 0));
        newest = Math.max(newest, index[i] + 1);
      }
      return { name, data, index, solid, low, span };
    });
  }

  const NAMES = ["stand", "pits", "edge", "gantry", "kerb", "tyres", "mast", "post", "tree", "pitsend", "standend"];
  const [parts, lights, groundP, wearP] = await Promise.all([kit(), Promise.all(NAMES.map((name) => picture((few ? "s/" : "") + name + ".webp"))), picture("ground.webp"), picture("wear.webp")]);

  // ---------- The road as a table, for the parts to bend along ----------

  const fade = (b) => 1 - step(395, 440, b) * (1 - step(850, 895, b));
  const table = gl.createTexture(), long = Math.round(to - from) + 1;
  {
    const data = new Float32Array(long * 8);
    for (let i = 0; i < long; i++) {
      const b = from + i, r = road.here(b);
      data.set([r.at[0], r.at[2], r.heading, lamps(b)], i * 4);
      data.set([wall(b, -1), wall(b, 1), fade(b), 0], (long + i) * 4);
    }
    gl.bindTexture(gl.TEXTURE_2D, table);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, long, 2, 0, gl.RGBA, gl.FLOAT, data);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  }

  // ---------- Shaders ----------

  const PART_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec3 aNormal;
  layout(location = 2) in float aKind;
  layout(location = 3) in vec2 aUv;
  layout(location = 4) in vec4 iAt;      // where along the road, which side, which way along, how big
  layout(location = 5) in vec4 iHow;     // how far out, from the wall or the middle, how it is turned, its tone
  uniform mat4 uView; uniform sampler2D uRoad; uniform float uStiff;
  out vec3 vAt, vNormal, vLit; out vec2 vUv, vPlate;
  flat out int vKind; flat out float vTurn;
  void main() {
    float c = cos(iHow.z), s = sin(iHow.z);
    vec3 p = vec3(aAt.x * c - aAt.y * s, aAt.x * s + aAt.y * c, aAt.z) * iAt.w, n = vec3(aNormal.x * c - aNormal.y * s, aNormal.x * s + aNormal.y * c, aNormal.z);
    // What stands alone is not bent: a tree inside the corner would be wrung flat.
    float along = iAt.z * p.y;
    float b = clamp(iAt.x + along * (1.0 - uStiff) - ${from.toFixed(1)}, 0.0, ${(long - 2).toFixed(1)}), i = floor(b), t = b - i;
    vec4 r = mix(texelFetch(uRoad, ivec2(int(i), 0), 0), texelFetch(uRoad, ivec2(int(i) + 1, 0), 0), t);
    vec4 w = mix(texelFetch(uRoad, ivec2(int(i), 1), 0), texelFetch(uRoad, ivec2(int(i) + 1, 1), 0), t);
    vec3 forward = vec3(sin(r.z), 0.0, -cos(r.z)), right = vec3(cos(r.z), 0.0, sin(r.z));
    vAt = vec3(r.x, p.z, r.y) + forward * along * uStiff + right * iAt.y * (iHow.x + iHow.y * (iAt.y < 0.0 ? w.x : w.y) + p.x);
    vNormal = right * (iAt.y * n.x) + forward * (iAt.z * n.y) + vec3(0.0, n.z, 0.0);
    vLit = vec3(r.w, w.z, iHow.w); vUv = aUv; vKind = int(aKind + 0.5);
    // The plate with our name reads from left to right on both sides of the road.
    vPlate = vec2(0.5 - iAt.y * iAt.z * (aAt.y - 12.0) / 3.9, (aAt.z - 0.25) / 0.70);
    vTurn = mod(floor((iAt.x + uOffset) / 28.0 + 0.5), 2.0);
    gl_Position = uView * vec4(vAt, 1.0);
  }`;
  const PART_F = COMMON + `
  in vec3 vAt, vNormal, vLit; in vec2 vUv, vPlate;
  flat in int vKind; flat in float vTurn;
  uniform sampler2D uLight, uWords;
  uniform vec3 uAccent;
  uniform float uFlood, uSnow, uOpen, uSnowFrom, uFades;
  out vec4 colour;
  void main() {
    vec3 t = texture(uLight, vUv).rgb, c = t * t * t * 4.0;
    // uOpen: made under the masts of the corner, not under the lamps over the road.
    float own = vKind == 1 ? 1.0 : mix(0.10 + 0.90 * vLit.x + 0.85 * uFlood, 0.07 + 0.90 * uFlood + 0.22 * vLit.x, uOpen);
    c *= vKind == 1 ? 1.0 : own * vLit.z;
    if (vKind == 2) {
      vec2 at = vPlate;
      if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) c *= 1.0 + 12.0 * texture(uWords, vec2(at.x, (6.0 + uSnow * vTurn - at.y) / 7.0)).r;
    }
    if (vKind == 3) c *= mix(vec3(1.0), uAccent, 0.90) * 2.1;
    float top = normalize(vNormal).y;
    if (uSnow > 0.0 && vAt.y > uSnowFrom && top > 0.42) {
      float lies = smoothstep(0.55, 0.80, top + (noise(vAt.xz * 5.0) - 0.5) * 0.25);
      c = mix(c, snowTone(vAt) * (0.05 + 0.26 * vLit.x + 0.30 * uFlood), lies);
    }
    // The buildings end where the corner opens: in the haze, not at once.
    colour = vec4(mix(FOG, fogged(c, vAt), mix(1.0, vLit.y, uFades)), 1.0);
  }`;

  /** The wire between the posts and the ropes across it: thinner than a point of the screen, so each is as faint as it is thin. */
  const WIRE_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  layout(location = 1) in vec3 aWhat;    // along the road, up the fence, the lamps there
  uniform mat4 uView;
  out vec3 vAt, vWhat;
  void main() { vAt = aAt; vWhat = aWhat; gl_Position = uView * vec4(aAt, 1.0); }`;
  const WIRE_F = COMMON + `
  in vec3 vAt, vWhat;
  uniform float uFlood;
  out vec4 colour;
  float thread(float x, float every, float thick) {
    float w = fwidth(x), off = abs(mod(x + every * 0.5, every) - every * 0.5), wide = max(thick, w);
    return mix(smoothstep(wide * 0.5 + w * 0.5, wide * 0.5 - w * 0.5, off) * thick / wide, thick / every, smoothstep(every * 0.35, every * 0.8, w));
  }
  void main() {
    float p = vWhat.x + uOffset, y = vWhat.y;
    float net = 1.0 - (1.0 - thread(p + y, 0.075, 0.0042)) * (1.0 - thread(p - y, 0.075, 0.0042));
    float rope = y < 2.5 ? thread(y - 0.40, 0.50, 0.016) * step(0.2, y) : 0.0;
    float a = 1.0 - (1.0 - net) * (1.0 - rope);
    vec3 c = vec3(0.085, 0.095, 0.110) * (0.16 + 0.75 * vWhat.z + 0.6 * uFlood);
    a *= 0.62;
    colour = vec4(fogged(c, vAt) * a, a);
  }`;

  /** Night over the circuit: its own light on the haze, thin cloud, stars, and woods along the horizon as dark as the fog. */
  const SKY_V = `#version 300 es
  uniform vec3 uX, uY, uZ; uniform vec2 uWide, uShift;
  out vec3 vWay;
  void main() {
    vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
    vWay = uX * (q.x - uShift.x) * uWide.x + uY * (q.y - uShift.y) * uWide.y - uZ;
    gl_Position = vec4(q, 1.0, 1.0);
  }`;
  const SKY_F = COMMON + `
  in vec3 vWay; uniform float uTurned, uSnow; out vec4 colour;
  void main() {
    vec3 r = normalize(vWay); r.y *= uTurned;
    float up = r.y, round_ = atan(r.x, -r.z) * 40.0;
    vec3 c = mix(vec3(0.0185, 0.0255, 0.0430), vec3(0.0040, 0.0060, 0.0120), smoothstep(0.0, 0.50, up)) + vec3(0.021, 0.023, 0.027) * exp(-max(up, 0.0) * 11.0);
    vec2 q = r.xz / (max(up, 0.0) + 0.16);
    float cloud = noise(q * 1.3 + 3.0) * 0.55 + noise(q * 3.1) * 0.30 + noise(q * 7.3) * 0.15;
    c += vec3(0.020, 0.023, 0.030) * smoothstep(0.50, 0.86, cloud) * smoothstep(0.02, 0.22, up);
    if (up > 0.05) {
      vec2 s = vec2(atan(r.x, -r.z) * 130.0, up * 190.0), cell = floor(s);
      float star = hash(cell + 400.0);
      if (star > 0.985) c += vec3(0.75, 0.85, 1.0) * (star - 0.985) * 14.0 * exp(-dot(fract(s) - 0.5, fract(s) - 0.5) * 26.0) * smoothstep(0.05, 0.25, up) * (1.0 - smoothstep(0.45, 0.7, cloud));
    }
    // Hills, and on them the tops of the trees.
    float hill = 0.016 + 0.020 * noise(vec2(round_ * 0.10 + 40.0, 1.0)), tops = 0.006 * noise(vec2(round_ * 2.2 + 400.0, 2.0)) + 0.0045 * noise(vec2(round_ * 7.0 + 900.0, 3.0));
    float edge = fwidth(up) + 0.0008;
    c = mix(FOG * mix(1.0, 1.25, uSnow), c, smoothstep(-edge, edge, up - hill - tops));
    c = mix(FOG, c, smoothstep(-0.004, 0.008, up));
    colour = vec4(c, 1.0);
  }`;

  /** The land past the road's own strip. */
  const LAND_V = COMMON + `
  layout(location = 0) in vec3 aAt;
  uniform mat4 uView; out vec3 vAt;
  void main() { vAt = aAt; gl_Position = uView * vec4(aAt, 1.0); }`;
  const LAND_F = COMMON + `
  in vec3 vAt; uniform mediump sampler2DArray uGround; uniform float uFlood; out vec4 colour;
  void main() {
    vec3 t = texture(uGround, vec3(vAt.xz / 1.3, 2.0)).rgb;
    vec3 c = t * t * vec3(0.20, 0.17, 0.20) * (0.55 + 0.75 * noise(vAt.xz * 0.12) + 0.35 * noise(vAt.xz * 0.9));
    colour = vec4(fogged(c * (vec3(0.03, 0.04, 0.06) + 0.62 * uFlood), vAt), 1.0);
  }`;
  const partP = program(PART_V, PART_F), wireP = program(WIRE_V, WIRE_F), skyP = program(SKY_V, SKY_F), landP = program(LAND_V, LAND_F);

  // ---------- In the graphics card ----------

  function buffer(kind, data, use = gl.STATIC_DRAW) { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; }
  const MOST = 128, own = {};
  /** What a part needs to know beside its mesh: whether it was lit by the masts, and from what height snow lies on it. */
  const HOW = { stand: [0, 13.2], pits: [0, 8.0], edge: [0, 9], gantry: [0, 7.3], kerb: [1, 9], tyres: [1, 0.9], mast: [1, 99], post: [1, 3.5], tree: [1, 99], pitsend: [0, 8.0], standend: [0, 2.3] };
  parts.forEach(({ name, data, index, solid, low, span }) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, data);
    [[3, gl.FLOAT, false, 0], [3, gl.BYTE, true, 12], [1, gl.UNSIGNED_BYTE, false, 15], [2, gl.UNSIGNED_SHORT, true, 16]].forEach(([size, type, normal, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, normal, 20, at); });
    buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    const stands = new Float32Array(MOST * 8), standsB = buffer(gl.ARRAY_BUFFER, stands.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [4, 5]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    const light = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, light);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, lights[NAMES.indexOf(name)]);
    smooth(gl.TEXTURE_2D, 5);
    // The middle of the part and how far it reaches, to leave out what the camera does not see.
    const mid = low.map((v, k) => v + span[k] / 2);
    own[name] = { vao, count: index.length, solid, stands, standsB, light, n: 0, list: [], people: 0, mirrored: 0, mid, reach: Math.hypot(...span) / 2, open: HOW[name][0], snow: HOW[name][1] };
  });

  const ground = gl.createTexture(), wear = gl.createTexture();
  {
    const size = groundP.width, paper = Object.assign(document.createElement("canvas"), { width: size, height: size }), g = paper.getContext("2d");
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, ground);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, 3);
    for (let i = 0; i < 3; i++) { g.drawImage(groundP, 0, -i * size); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, paper); }
    smooth(gl.TEXTURE_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D, wear);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, wearP);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    smooth(gl.TEXTURE_2D);
  }

  const wire = (() => {
    const at = [], index = [];
    // Out from the wall's face, the height, and how far up the fence that is.
    const SHAPE = [[0.13, 1.15, 0], [0.13, 3.47, 2.32], [-0.38, 4.14, 3.16]];
    for (const side of [-1, 1])
      for (let b = from, i = 0; b <= to; b += 2, i++) {
        const first = at.length / 6, n = SHAPE.length;
        for (const [out, y, up] of SHAPE) at.push(...road.place(b, side * (wall(b, side) + out), y), b, up, lamps(b));
        if (i) for (let k = 0; k < n - 1; k++) index.push(first - n + k, first - n + k + 1, first + k, first - n + k + 1, first + k + 1, first + k);
      }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, new Float32Array(at));
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index));
    gl.bindVertexArray(null);
    return { vao, count: index.length };
  })();
  const land = (() => {
    const m = road.here(640).at, r = 420, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, new Float32Array([[-r, -r], [r, -r], [-r, r], [r, r]].flatMap(([x, z]) => [m[0] + x, -0.06, m[2] + z])));
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindVertexArray(null);
    return vao;
  })();
  const empty = gl.createVertexArray();

  // ---------- Where it all is ----------

  /** Kerbs: on which side, from where, to where. */
  const KERBS = [[-1, 438, 480], [-1, 555, 606], [1, 617, 692], [-1, 687, 753], [-1, 798, 831], [1, 984, 1020]];
  /** What stands in each 28 metres of a period, on the right and on the left. */
  const RIGHT = ["stand", "stand", "stand", "gap"], LEFT = ["pits", "pits", "pits", "gap"];
  /** How much brighter than its lamps make it: a crowd in the dark is no crowd. */
  const TONE = { stand: 1.9, pits: 1.1 };
  /** The corner, which the camera sees from above: [part, where, side, from the wall, turned, size]. */
  const CORNER = [];
  for (let b = 592; b < 728; b += 4) CORNER.push(["tyres", b, -1, 0, 0, 1]);
  for (const [b, side, out] of [[548, -1, 1.5], [612, -1, 2], [676, -1, 2], [742, -1, 1.5], [585, 1, 1], [700, 1, 1]]) CORNER.push(["mast", b, side, out, 0, 1]);
  for (const [b, side] of [[576, -1], [650, -1], [748, -1], [652, 1]]) CORNER.push(["post", b, side, 0.9, 0, 1]);
  const WOODS = [];
  {
    const line = []; for (let b = 420; b <= 900; b += 8) line.push([b, road.place(b, 0)]);
    for (let k = 0; k < (few ? 120 : 330); k++) {
      const b = 430 + random(k, 1) * 440, side = random(k, 2) < 0.66 ? -1 : 1, out = 9 + 52 * random(k, 3) ** 1.2;
      const p = road.place(b, side * (wall(b, side) + out));
      // The road comes back beside itself: nothing grows on its other half.
      if (line.some(([, q]) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 24)) continue;
      WOODS.push(["tree", b, side, out, random(k, 4) * 6.28, 0.75 + 0.55 * random(k, 5)]);
    }
  }

  /** People are left out past the first distance, the mirror in the road sees as far as the second. */
  const FAR = 2.35, PEOPLE = few ? 60 : 125, MIRROR = few ? 90 : 170;
  /** What the camera sees of it this time. V takes a place to the screen, eye is where it is seen from. */
  function set(s, V, eye, snows) {
    for (const p of Object.values(own)) p.list.length = 0;
    const planes = [[1, 0], [-1, 0], [0, 1]].map(([x, y]) => {
      const q = [0, 4, 8, 12].map((k) => V[k + 3] + x * V[k] + y * V[k + 1]), l = Math.hypot(q[0], q[1], q[2]);
      return q.map((v) => v / l);
    });
    const ahead = [V[3], V[7], V[11], V[15]], far = Math.min(520, FAR / s.fog * (few ? 0.62 : 1));
    /** out is from the wall where held is 1, from the middle of the road where it is 0. */
    const put = (name, b, side, { way = 1, out = 0, held = 1, turn = 0, size = 1, tone = 1 } = {}) => {
      const p = own[name];
      if (b < from + 2 || b > to - 32) return;
      const mid = b + way * p.mid[1], [x, , z] = road.place(mid, side * (held * wall(mid, side) + out + p.mid[0])), y = p.mid[2], r = p.reach * size + 1;
      const off = Math.hypot(x - eye[0], z - eye[2]) - r;
      if (off > far || ahead[0] * x + ahead[1] * y + ahead[2] * z + ahead[3] < -r) return;
      for (const q of planes) if (q[0] * x + q[1] * y + q[2] * z + q[3] < -r) return;
      p.list.push([off, b, side, way, size, out, held, turn, tone]);
    };
    const { b } = s.car, { offset } = s, back = b - 260, front = b + 430;
    for (let k = Math.floor((back + offset) / 28); k * 28 - offset < front; k++) {
      const at = k * 28 - offset, n = ((k % 4) + 4) % 4;
      // The plates with our name come where they always were.
      for (const side of [-1, 1]) put("edge", at - 8.5, side);
      if (at + 28 > 440 && at < 850) continue;
      for (const [side, row] of [[1, RIGHT], [-1, LEFT]]) {
        const name = row[n];
        if (name === "gap") {
          if (!snows) for (let i = 0; i < 5; i++) put("tree", at + 2 + i * 6 + random(k, i) * 3, side, { out: 7 + 8 * random(k, i, side), turn: random(k, i, 7) * 6.28, size: 0.8 + 0.4 * random(k, i, 9), tone: 2.2 });
          // The ends of the two rows this gap lies between.
          const next = row[0];
          put(next + "end", at, side, { way: -1, tone: TONE[next] });
          put(next + "end", at + 28, side, { tone: TONE[next] });
        } else if (k % 2) put(name, at + 28, side, { way: -1, tone: TONE[name] });
        else put(name, at, side, { tone: TONE[name] });
      }
    }
    for (let k = Math.ceil((back + offset) / 14); k * 14 - offset < front; k++) {
      const at = k * 14 - offset, [x, , z] = road.place(at, 0);
      // Seen from just above, a frame under the camera would hide the car.
      const hides = eye[1] > 9 && eye[1] < 24 && Math.hypot(x - eye[0], z - eye[2]) < 16;
      if (lamps(at) > 0.02 && !hides) put("gantry", at, 1, { held: 0 });
    }
    for (const [side, a, c] of KERBS) for (let at = a; at < c; at += 3) put("kerb", at, side, { out: half, held: 0 });
    if (b > 300 && b < 1000) {
      for (const [name, at, side, out, turn, size] of CORNER) put(name, at, side, { out, turn, size });
      if (!snows) for (const [name, at, side, out, turn, size] of WOODS) put(name, at, side, { out, turn, size });
    }
    // The nearest first: what stands behind them is then not painted at all.
    for (const p of Object.values(own)) {
      const list = p.list.sort((a, c) => a[0] - c[0]).slice(0, MOST), within = (far) => { const i = list.findIndex(([off]) => off > far); return i < 0 ? list.length : i; };
      p.n = list.length; p.people = within(PEOPLE); p.mirrored = within(MIRROR);
      list.forEach(([, ...how], i) => p.stands.set(how, i * 8));
      if (p.n) { gl.bindBuffer(gl.ARRAY_BUFFER, p.standsB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.stands, 0, p.n * 8); }
    }
  }

  /** Behind everything and so drawn last: what hides it costs nothing. Axes are the camera's own, and turned is -1 in the mirror under the road. */
  function sky(eye, s, common, [x, y, z], fov, aspect, shift, turned) {
    common(skyP, eye, s);
    const u = skyP.u, t = Math.tan(fov * Math.PI / 360);
    gl.uniform3fv(u.uX, x); gl.uniform3fv(u.uY, y); gl.uniform3fv(u.uZ, z);
    gl.uniform2f(u.uWide, t * aspect, t); gl.uniform2fv(u.uShift, shift); gl.uniform1f(u.uTurned, turned);
    gl.depthMask(false); gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthFunc(gl.LESS); gl.depthMask(true);
  }

  const STIFF = new Set(["mast", "post", "tree"]);
  /** In the mirror only what is large and what shines. */
  const SMALL = new Set(["kerb", "tyres", "mast", "post", "tree"]);
  function stand(V, eye, s, common, words, mirrored, snows) {
    common(partP, eye, s);
    const u = partP.u;
    gl.uniformMatrix4fv(u.uView, false, V);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, table); gl.uniform1i(u.uRoad, 2);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, words); gl.uniform1i(u.uWords, 1);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uLight, 0);
    for (const [name, p] of Object.entries(own)) {
      if (!p.n || (mirrored && SMALL.has(name))) continue;
      gl.bindTexture(gl.TEXTURE_2D, p.light);
      gl.uniform1f(u.uOpen, p.open); gl.uniform1f(u.uStiff, STIFF.has(name) ? 1 : 0); gl.uniform1f(u.uSnowFrom, p.snow); gl.uniform1f(u.uFades, /^(stand|pits)/.test(name) ? 1 : 0);
      gl.bindVertexArray(p.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.standsB);
      const some = (corners, first, n) => {
        if (n <= 0) return;
        for (const i of [4, 5]) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, first * 32 + (i - 4) * 16);
        gl.drawElementsInstanced(gl.TRIANGLES, corners, gl.UNSIGNED_INT, 0, n);
      };
      if (mirrored) some(p.solid, 0, p.mirrored);
      else if (p.solid === p.count) some(p.count, 0, p.n);
      else { some(p.count, 0, p.people); some(p.solid, p.people, p.n - p.people); }
    }
    if (mirrored || snows) return;
    common(landP, eye, s);
    gl.uniformMatrix4fv(landP.u.uView, false, V);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, ground); gl.uniform1i(landP.u.uGround, 0);
    gl.bindVertexArray(land); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** The wire, over all that stands behind it. */
  function net(V, eye, s, common) {
    common(wireP, eye, s);
    gl.uniformMatrix4fv(wireP.u.uView, false, V);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.bindVertexArray(wire.vao); gl.drawElements(gl.TRIANGLES, wire.count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  return { set, sky, stand, net, ground, wear, get drawn() { return Object.fromEntries(Object.entries(own).map(([k, p]) => [k, p.n])); } };
}
