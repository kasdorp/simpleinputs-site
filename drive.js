// The page is one drive: how far it is scrolled says where on the road the car
// is, and the road has a stop for each part of the program. This file knows the
// stops, the cameras and what the driver can press at each; scene.js draws.
(() => {
  "use strict";

  const { clamp, mix, mix3, smooth, road } = window.Scene;
  const $ = (q, from = document) => from.querySelector(q);
  const $$ = (q, from = document) => [...from.querySelectorAll(q)];
  const root = document.documentElement;
  const asked = new URLSearchParams(location.search);

  /** The New Year dress: from the first of December to the fourteenth of January, or as the address asks. */
  const today = new Date(), day = (today.getMonth() + 1) * 100 + today.getDate();
  const winter = asked.has("winter") ? asked.get("winter") === "1" : day >= 1201 || day <= 114;
  const coming = today.getFullYear() + (today.getMonth() > 5 ? 1 : 0);
  const made = new URL(document.currentScript.src).search, winterFile = "./winter.js" + made, circuitFile = "./circuit.js" + made;

  // ---------- Words ----------

  const WORDS = {
    ru: {
      road: ["ОВЕРЛЕИ", "КРУГ", "СЕТАП", "О ПРОГРАММЕ", "ФИНИШ"], wish: "С Новым годом", kmh: "км/ч", stops: ["Старт", "Оверлеи", "Круг", "Сетап", "О программе", "Финиш"],
      start: ["Крутите вниз", "Огни горят", "Поехали"], motion: ["Включить анимацию", "Выключить анимацию"], lanes: ["Скорость", "Газ", "Тормоз"],
      nothing: "Ничего: машина в порядке.", wrote: "В программе здесь появится новый файл сетапа. Ваш останется.",
      title: "SimpleInputs: оверлеи и разбор кругов для Le Mans Ultimate и iRacing",
    },
    en: {
      road: ["OVERLAYS", "LAP", "SETUP", "ABOUT", "FINISH"], wish: "Happy New Year", kmh: "km/h", stops: ["Start", "Overlays", "Lap", "Setup", "About", "Finish"],
      start: ["Scroll down", "Lights on", "Go"], motion: ["Turn animation on", "Turn animation off"], lanes: ["Speed", "Throttle", "Brake"],
      nothing: "Nothing: the car is fine.", wrote: "In the program a new setup file appears here. Yours stays.",
      title: "SimpleInputs: overlays and lap analysis for Le Mans Ultimate and iRacing",
    },
  };
  let lang = "en";
  const say = () => WORDS[lang];
  /** What is painted on the road, and in winter the wish on the walls: the finish line opens the new year. */
  const painted = () => winter ? [[...say().road.slice(0, 4), String(coming)], say().wish] : [say().road];
  const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* a private window keeps nothing */ } };

  function setLang(to) {
    lang = to;
    root.lang = to;
    document.title = say().title;
    for (const el of $$("[data-ru]")) {
      el.dataset.en ??= el.textContent;
      el.textContent = to === "en" ? el.dataset.en : el.dataset.ru;
    }
    for (const el of $$("[data-ru-label]")) {
      el.dataset.enLabel ??= el.getAttribute("aria-label");
      el.setAttribute("aria-label", to === "en" ? el.dataset.enLabel : el.dataset.ruLabel);
      if (el.title) el.title = el.getAttribute("aria-label");
    }
    $("#lang span").textContent = to.toUpperCase();
    $$("#langs button").forEach((el) => el.toggleAttribute("aria-current", el.value === to));
    const other = $("#menu .other"), next = $(`#langs button:not([value="${to}"])`);
    other.value = other.lang = next.value; other.textContent = next.textContent;
    scene?.setWords(...painted());
    $$(".map-stop").forEach((el, i) => el.setAttribute("aria-label", say().stops[i]));
    motionWords();
    widgets.say(to);
    window.Account.say(to);
    advise();
    stale = true;
  }

  // ---------- The stops ----------

  /** Where the car stands at each stop; the lap's one is driven through. */
  const GRID = -2.2, CRUISE = 232, LAP = [535, 756], BOX = 900, AHEAD = 1014, FINISH = 1104, PARK = 1115;
  const STOPS = [[GRID, GRID], [CRUISE, CRUISE], LAP, [BOX, BOX], [AHEAD, AHEAD], [PARK, PARK]], END = STOPS.length - 1;
  /** The words on the asphalt: from where, how long, half how wide, and whether they face back. */
  const PAINTED = [[150, 24, 5.4, 0], [486, 20, 4.2, 0], [842, 22, 4.8, 0], [946, 20, 5.2, 0], winter ? [1056, 30, 3.8, 1] : [1062, 22, 5, 0]];

  const sections = $$(".stop");
  let marks = [];
  /** Each stop's stretch of the page: where it is held on the screen from and to. */
  function measure() {
    if (window.Account.shown && marks.length) return;
    const high = innerHeight;
    marks = sections.map((el) => {
      const top = el.getBoundingClientRect().top + scrollY;
      return { from: top, to: Math.max(top, top + el.offsetHeight - high) };
    });
    marks[0].from = 0;
    const last = marks[marks.length - 1];
    last.to = last.from;
  }

  /** Which stop the page is at, how far through it, and where that puts the car. */
  function whereAt(y) {
    for (let k = 0; k < marks.length; k++) {
      const m = marks[k];
      if (y <= m.to || k === marks.length - 1) {
        const q = clamp((y - m.from) / Math.max(1, m.to - m.from));
        return { stop: k, held: q, way: 0, b: k === 2 ? lapAt(q) : STOPS[k][0] };
      }
      const next = marks[k + 1];
      if (y < next.from) {
        const t = (y - m.to) / (next.from - m.to);
        return { stop: k, held: 1, way: t, b: mix(STOPS[k][1], STOPS[k + 1][0], smooth(t)) };
      }
    }
  }

  // ---------- The corner: two laps through it ----------

  /** Between the places given, going flat through each. */
  function through(keys) {
    return (b) => {
      if (b <= keys[0][0]) return keys[0][1];
      for (let i = 1; i < keys.length; i++)
        if (b < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth((b - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
      return keys[keys.length - 1][1];
    };
  }
  const GRIDLANE = 2.6;
  const aside = through([[GRID + 6, GRIDLANE], [90, 0], [480, 0], [566, -4.4], [602, -4.7], [648, 4.0], [716, -4.8], [772, -4.2], [862, -1.7], [935, -1.7], [1030, 0], [PARK, -1.6]]);
  const asideTheirs = through([[480, 0], [566, -4.9], [608, -5.0], [656, 5.0], [722, -5.1], [778, -4.4], [870, 1.2]]);

  /** A lap through the corner: braked late or early, how slow at the apex, and where the throttle opens. */
  function lapOf({ top, slow, stop, from, until, open, pull }) {
    const speed = (b) => Math.min(top, Math.max(Math.sqrt(slow * slow + 2 * stop * Math.max(0, until - b)), Math.sqrt(slow * slow + 2 * pull * Math.max(0, b - open))));
    const starts = until - (top * top - slow * slow) / (2 * stop);
    const brake = (b) => clamp((b - starts) / 5) * (1 - smooth((b - (until - from)) / from));
    const gas = (b) => b < starts - 3 ? 1 : b < starts ? (starts - b) / 3 : smooth((b - open) / 34);
    const times = [0];
    for (let b = LAP[0]; b < 1000; b += 0.5) times.push(times[times.length - 1] + 0.5 / speed(b + 0.25));
    const timeAt = (b) => { const f = clamp((b - LAP[0]) / 0.5, 0, times.length - 1.01), i = Math.floor(f); return mix(times[i], times[i + 1], f - i); };
    const placeAt = (t) => {
      let a = 0, z = times.length - 1;
      while (z - a > 1) { const m = (a + z) >> 1; if (times[m] <= t) a = m; else z = m; }
      return LAP[0] + 0.5 * (a + clamp((t - times[a]) / (times[z] - times[a])));
    };
    return { speed, brake, gas, timeAt, placeAt, slow };
  }
  const mine = lapOf({ top: 75, slow: 21.4, stop: 27.5, from: 46, until: 640, open: 668, pull: 10.2 });
  const best = lapOf({ top: 75, slow: 24.6, stop: 30, from: 40, until: 642, open: 660, pull: 10.8 });
  const lapAt = (q) => mine.placeAt(q * mine.timeAt(LAP[1]));

  // ---------- Cameras ----------

  const stage = $("#stage"), across = () => stage.clientWidth || innerWidth, high = () => stage.clientHeight || innerHeight;
  const wide = () => across() / high() > 1.05;
  const above = (p, y) => [p[0], y, p[2]];
  function cameras(b, d) {
    const w = wide(), { place, here } = road, tall = w ? 1 : clamp(high() / across() / 1.6, 0.8, 1.35);
    const way = here(b), ahead = way.forward;
    // Over the corner the camera hangs between the car and the apex, turned so that both straights run down the screen.
    const held = smooth((b - 440) / 110) * (1 - smooth((b - 742) / 90)), corner = place(645, 7);
    const over = mix3(place(b, d), corner, held * 0.5);
    const f1 = here(590).forward, f2 = here(712).forward, apex = window.Scene.unit([f1[0] - f2[0], 0, f1[2] - f2[2]]);
    const north = window.Scene.unit(mix3(ahead, apex, held));
    return [
      { eye: place(GRID + (w ? 6.6 : 8.6), GRIDLANE - (w ? 3.3 : 3.4), w ? 0.92 : 1.25), at: place(b + 0.3, d, 0.55), up: [0, 1, 0], fov: w ? 35 : 38 * tall, shift: w ? [0.36, -0.10] : [0, 0.30], fog: 0.0075 },
      { eye: place(b - (w ? 9.6 : 10.5), d * 0.7, 2.5), at: place(b + 7, d * 0.7, 0.9), up: [0, 1, 0], fov: w ? 46 : 52 * tall, shift: w ? [0.10, 0.12] : [0, 0.05], fog: 0.0062 },
      { eye: above(over, w ? 84 : 112), at: above(over, 0), up: north, fov: w ? 40 : 42 * tall, shift: w ? [-0.40, 0.02] : [0, 0.34], fog: 0.0022 },
      { eye: above(window.Scene.add(place(b, d), ahead, -1.1), w ? 13 : 20), at: above(place(b, d), 0), up: ahead, fov: w ? 31 : 34 * tall, shift: w ? [-0.30, -0.05] : [0, 0.52], fog: 0.004 },
      { eye: place(b - (w ? 6.6 : 8), d + (w ? 3.2 : 3.4), w ? 1.25 : 1.7), at: place(b + 1.5, d, 0.6), up: [0, 1, 0], fov: w ? 40 : 42 * tall, shift: w ? [0.58, 0.10] : [0, 0.44], fog: 0.0062 },
      { eye: place(b + 7.4, d + (w ? 4.6 : 4.2), 1.15), at: place(b, d, 0.6), up: [0, 1, 0], fov: w ? 37 : 40 * tall, shift: w ? [0.34, 0.36] : [0, 0.42], fog: 0.0075 },
    ];
  }
  function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    return {
      eye: mix3(a.eye, b.eye, t), at: mix3(a.at, b.at, t), up: window.Scene.unit(mix3(a.up, b.up, t)),
      fov: mix(a.fov, b.fov, t), shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)], fog: mix(a.fog, b.fog, t),
    };
  }
  /** The camera goes over from one stop's place to the next's while the car is between these. */
  const HANDOVER = [[10, 78], [340, 470], [770, 880], [918, 996], [1026, 1098]];

  // ---------- The state ----------

  let scene = null, garage = null, moving = true, stale = true;
  let offset = 0, eased = 0, last = 0, speed = 0, pull = 0, gone = 0, b0 = GRID, brake = 0, scale = 1, slowFrames = 0, blink = 0, lastStop = 0, drawn = 0;

  /** The account's page covers the drive: on a wide screen the car stands on the grid beside it, whatever the page was at. */
  let absent = !!window.Account.shown;
  window.Account.turned = (on) => {
    absent = on;
    driving++;
    if (on) garage?.close(); else measure();
    fit();
    eased = away(); b0 = whereAt(eased).b; speed = pull = 0; blink = 1; stale = true;
  };
  const away = () => absent ? 0 : scrollY;

  function run(now) { requestAnimationFrame(run); step(now); }
  function step(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    const y = away(), to = whereAt(y);
    if (moving) {
      eased += (y - eased) * (1 - Math.exp(-dt * 7.5));
      if (Math.abs(y - eased) < 0.3) eased = y;
    } else eased = y;
    const at = whereAt(eased);
    // With the animation off the car does not travel: it is at one stop, then at the next.
    if (!moving && at.way > 0) { at.b = at.way < 0.5 ? STOPS[at.stop][1] : STOPS[at.stop + 1][0]; }
    const here = !moving && at.way >= 0.5 ? at.stop + 1 : at.stop;
    if (!moving && here !== lastStop) { blink = 1; lastStop = here; }
    blink = Math.max(0, blink - dt * 3.2);

    // At the overlays the car keeps driving, wherever the page stands.
    const cruising = moving ? smooth((at.b - 120) / 100) * (1 - smooth((at.b - 250) / 90)) : 0;
    const v = (at.b - b0) / dt + cruising * 78;
    b0 = at.b;
    offset += cruising * 78 * dt;
    settleRoad(at.b, cruising);
    const was = speed;
    speed += (v - speed) * (1 - Math.exp(-dt * 9));
    pull += ((speed - was) / dt - pull) * (1 - Math.exp(-dt * 5));
    gone += speed * dt;
    const inLap = at.b > LAP[0] && at.b < LAP[1];
    const slowing = clamp(-pull / 90) * (Math.abs(speed) > 1 ? 1 : 0);
    brake += ((inLap ? mine.brake(at.b) : slowing) - brake) * (1 - Math.exp(-dt * 14));

    show(at, to, now / 1000, cruising);
    const swapping = garage?.step(dt), busy = glance(dt) || swapping || Math.abs(speed) > 0.02 || cruising > 0 || blink > 0 || Math.abs(pull) > 0.05;
    if (!scene || document.hidden || !stage.clientWidth) return;
    // Snow falls where the page stands still too, though sixty pictures a second are enough for that, and thirty on a slow computer.
    const snowing = moving && scene.snows && now - drawn > (scale < 1 ? 30 : 14);
    if (!busy && !stale && !snowing) return;
    stale = false; drawn = now;
    draw(at, now / 1000, cruising);
    pace(dt, busy);
  }

  /** The buildings come round again every so many metres. Once the car leaves the overlays the road
   *  glides on to a whole number of those, so that every other stop has the same things behind it. */
  const PERIOD = 112;
  let settling = null;
  function settleRoad(b, cruising) {
    if (cruising > 0 || offset % PERIOD === 0) { settling = null; return; }
    settling ??= { b, from: offset, to: Math.ceil(offset / PERIOD) * PERIOD };
    const t = clamp(Math.abs(b - settling.b) / 90);
    offset = t < 1 ? mix(settling.from, settling.to, smooth(t)) : settling.to;
  }

  /** A slow computer gets fewer points to draw rather than fewer pictures. */
  function pace(dt, busy) {
    if (!busy) return;
    slowFrames = dt > 0.026 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
    if (slowFrames > 24 && scale > 0.5) { scale *= 0.8; slowFrames = 0; fit(); }
  }

  function fit() {
    const dots = Math.min(devicePixelRatio || 1, 2) * scale, most = 2600;
    const k = Math.min(1, most / (across() * dots));
    scene?.resize(across() * dots * k, high() * dots * k);
    stale = true;
  }

  function lit(at) { return at.stop === 0 && at.way === 0 ? Math.min(5, Math.floor(at.held * 6.4)) : 0; }
  const gone5 = (at) => at.stop > 0 || at.way > 0 || at.held > 0.93;

  /** Where the pointer is, from the middle of the screen, and the camera going after it. */
  const point = [0, 0], look = [0, 0];
  if (matchMedia("(hover: hover)").matches)
    addEventListener("pointermove", (e) => { point[0] = e.clientX / innerWidth * 2 - 1; point[1] = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  function glance(dt) {
    let far = 0;
    for (const i of [0, 1]) { look[i] += (point[i] - look[i]) * (1 - Math.exp(-dt * 3.2)); far = Math.max(far, Math.abs(point[i] - look[i])); }
    return moving && far > 0.002;
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  let view = null;
  function draw(at, clock, cruising) {
    const b = at.b, d = aside(b);
    const all = cameras(b, d);
    let camera = moving ? all[0] : all[Math.min(END, at.way >= 0.5 ? at.stop + 1 : at.stop)];
    const share = HANDOVER.map(([from, to]) => smooth((b - from) / (to - from)));
    if (moving) share.forEach((t, k) => { camera = blend(camera, all[k + 1], t); });
    if (absent) camera = { ...all[0], fov: 40, shift: [0.74, -0.08] };
    // In the garage it stands round the car, where the driver turns it.
    const inside = garage?.share ?? 0;
    if (inside) camera = blend(camera, garage.camera(b, d, across(), high()), inside);
    // A look round the car with the pointer, where the camera stands low.
    if (moving && (look[0] || look[1])) {
      const low = (1 - clamp(share[1] - share[3])) * (1 - inside), side = window.Scene.unit(cross(window.Scene.sub(camera.at, camera.eye), [0, 1, 0]));
      camera = { ...camera, eye: window.Scene.add(window.Scene.add(camera.eye, side, look[0] * 0.55 * low), [0, 1, 0], -look[1] * 0.22 * low) };
    }
    // The head of whoever holds the camera is never quite still.
    if (cruising > 0) {
      const k = 0.02 * cruising;
      camera = { ...camera, eye: window.Scene.add(camera.eye, [Math.sin(clock * 11) * k, Math.sin(clock * 17.3) * k, Math.sin(clock * 13.1) * k]) };
    }
    const over = clamp(share[1] * (1 - share[3]));
    const yaw = Math.atan2(aside(b + 1.5) - aside(b - 1.5), 3), bend = road.here(b + 2).heading - road.here(b - 2).heading;
    const lap = clamp((b - 500) / 30) * clamp((800 - b) / 30);
    // The other car is far down the road until the corner, and leaves after it.
    let ghost = null;
    if (b > 420 && b < 880) {
      const t = mine.timeAt(clamp(b, LAP[0], LAP[1]));
      const along = best.placeAt(t) + (1 - smooth((b - 420) / 110)) * 190 + smooth((b - 770) / 110) * 200 + Math.max(0, b - LAP[1]) - Math.max(0, LAP[0] - b);
      const da = asideTheirs(along);
      ghost = { b: along, d: da, yaw: Math.atan2(asideTheirs(along + 1.5) - asideTheirs(along - 1.5), 3), gone: along, steer: (road.here(along + 2).heading - road.here(along - 2).heading) * 1.6 };
    }
    const calm = 1 - over, still = moving ? 1 : 0;
    const lights = gone5(at) ? 0 : lit(at) / 5 * (1 - inside);
    const coming = garage?.coming ?? { ahead: 0, pitch: 0, brake: 0 }, left = garage?.leaving;
    scene.render({
      clock, offset, camera, fog: camera.fog, speed: still * clamp(speed, -90, 90),
      car: { b, d, yaw, ahead: coming.ahead, gone: gone + coming.ahead, steer: bend * 1.6 + yaw * 0.4, pitch: clamp(-pull * 0.00045, -0.022, 0.022) + coming.pitch, roll: clamp(bend * speed * 0.012, -0.03, 0.03) },
      ghost, leaving: left && { b, d, yaw, ...left }, brake: Math.max(brake, coming.brake), heat: clamp(brake * 0.9), head: 1, start: lights,
      flood: clamp(over * 0.92 + inside * 0.4), top: 1 - smooth((camera.eye[1] - 3.4) / 2.2), lines: lap * over,
      rush: still * clamp(Math.abs(speed) / 78, 0, 1.4) * 0.10 * calm, dim: 1 - blink * blink,
      words: PAINTED, finish: FINISH, box: BOX,
    });
    view = { b, d };
    pins(at, b, d, ghost);
  }

  // ---------- What stands over the scene ----------

  const lamps5 = $$(".lamps i"), startWord = $("#start-word"), mapDot = $("#map-car"), mapStops = $$(".map-stop"), mapName = $("#map-name");
  let shown = "", snowOnCards = null;

  function show(at, to, clock, cruising) {
    // How much of each stop's text is there: gone soon after the page moves on.
    sections.forEach((el, k) => {
      const here = at.stop === k ? 1 - smooth(at.way / 0.16) : at.stop === k - 1 ? smooth((at.way - 0.74) / 0.24) : 0;
      const old = el.dataset.here, now = here.toFixed(2);
      if (old !== now) { el.dataset.here = now; el.style.setProperty("--here", now); el.classList.toggle("on", here > 0.6); }
    });
    const on = gone5(at) ? 0 : lit(at), key = `${on}|${gone5(at)}|${lang}`;
    if (key !== shown) {
      shown = key;
      lamps5.forEach((el, i) => el.classList.toggle("lit", i < on));
      startWord.textContent = say().start[gone5(at) ? 2 : on ? 1 : 0];
    }
    const stop = at.way > 0.5 ? at.stop + 1 : at.stop;
    root.classList.toggle("parked", stop === END);
    if (stop === END && moving) snowOnCards?.(clock);
    if (root.dataset.at !== String(stop)) root.dataset.at = stop;
    const along = mix(MAPPED[at.stop], MAPPED[Math.min(END, at.stop + 1)], at.way > 0 ? smooth(at.way) : 0);
    const [x, y] = mapAt(along);
    mapDot.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    if (mapName.dataset.at !== stop + lang) {
      mapName.dataset.at = stop + lang;
      mapName.textContent = say().stops[stop];
      mapStops.forEach((el, i) => el.toggleAttribute("aria-current", i === stop));
      $$("[data-go]").forEach((el) => el.toggleAttribute("aria-current", +el.dataset.go === stop));
    }
    if (at.stop === 1 || cruising > 0) live(clock, at);
    if (at.b > 500 && at.b < 800) chart(at.b);
  }

  // ---------- The lap's map, which is also the way about the page ----------

  const TRACK = window.TRACK, MAPPED = [0.005, 0.20, 0.43, 0.63, 0.79, 0.94];
  const mapAt = (f) => {
    const n = TRACK.length, k = ((f % 1) + 1) % 1 * n, i = Math.floor(k), a = TRACK[i % n], c = TRACK[(i + 1) % n];
    return [mix(a[0], c[0], k - i) * 44, mix(a[1], c[1], k - i) * 44];
  };
  function drawMap() {
    $("#map-line").setAttribute("d", "M" + TRACK.filter((_, i) => i % 3 === 0).map((p) => `${(p[0] * 44).toFixed(1)} ${(p[1] * 44).toFixed(1)}`).join("L") + "Z");
    mapStops.forEach((el, i) => {
      const [x, y] = mapAt(MAPPED[i]);
      el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      const go = () => drive(i);
      el.addEventListener("click", go);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }

  /** Drives to a stop rather than jumping there. */
  let driving = 0;
  function drive(k) {
    garage?.close(); window.Account.leave();
    const m = marks[k], to = k === 0 ? 0 : m.from + (m.to - m.from) * (k === 2 ? 0.04 : 0.3), from = scrollY, begun = performance.now();
    if (!moving) { scrollTo({ top: to, behavior: "instant" }); return; }
    const long = clamp(Math.abs(to - from) / innerHeight * 900, 700, 4200), mark = ++driving;
    const go = (now) => {
      if (mark !== driving) return;
      const t = clamp((now - begun) / long);
      scrollTo({ top: mix(from, to, t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), behavior: "instant" });
      if (t < 1) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }
  for (const what of ["wheel", "touchstart", "keydown"]) addEventListener(what, () => { driving++; }, { passive: true });

  // ---------- Overlays ----------

  const widgets = window.Widgets.open({ wide, still: () => !moving });
  const paper = window.Widgets.paper, live = (clock) => widgets.live(clock);

  // ---------- The corner's charts ----------

  const charts = $("#charts"), readSpeed = $("#read-speed"), readTheirs = $("#read-theirs"), readDelta = $("#read-delta");
  let lineColour = "#2b91ff";
  function chart(b) {
    if (!charts.clientWidth) return;
    // The channels' names stand in a column of their own on the left, as in any telemetry program.
    const [g, w, h] = paper(charts), [from, to] = LAP, names = 76, x = (v) => names + (v - from) / (to - from) * (w - names);
    const lane = (top, high, of, colour, thick = 2, until = to) => {
      g.strokeStyle = colour; g.lineWidth = thick; g.lineJoin = "round"; g.beginPath();
      for (let v = from; v <= until; v += 1) g[v === from ? "moveTo" : "lineTo"](x(v), top + high * (1 - of(v)));
      g.stroke();
    };
    const gap = 16, a = h * 0.50, r = (h - a - gap * 2) / 2;
    const fast = (l) => (v) => (l.speed(v) - 14) / 64;
    g.fillStyle = "rgba(255,255,255,.028)";
    const lanes = [[0, a], [a + gap, r], [a + r + gap * 2, r]];
    for (const [top, high] of lanes) g.fillRect(names, top, w - names, high);
    const { fontFamily, color } = getComputedStyle(charts);
    g.fillStyle = color; g.font = `400 13px ${fontFamily}`; g.textBaseline = "middle";
    lanes.forEach(([top, high], i) => g.fillText(say().lanes[i], 0, top + high / 2));
    const THEIRS = "#f29a1f";
    lane(8, a - 16, fast(best), THEIRS, 1.5); lane(8, a - 16, fast(mine), "rgba(255,255,255,.22)", 1.5); lane(8, a - 16, fast(mine), lineColour, 2.5, Math.max(from, b));
    lane(a + gap + 5, r - 10, best.gas, "rgba(53,214,124,.32)", 1.5); lane(a + gap + 5, r - 10, mine.gas, "#35d67c", 2.2, Math.max(from, b));
    lane(a + r + gap * 2 + 5, r - 10, best.brake, "rgba(255,59,59,.32)", 1.5); lane(a + r + gap * 2 + 5, r - 10, mine.brake, "#ff3b3b", 2.2, Math.max(from, b));
    const at = x(clamp(b, from, to));
    g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(at - 0.5, 0, 1, h);
    const c = clamp(b, from, to), lost = mine.timeAt(c) - best.timeAt(c);
    readSpeed.textContent = Math.round(mine.speed(c) * 3.6);
    readTheirs.textContent = Math.round(best.speed(c) * 3.6);
    readDelta.textContent = (lost >= 0 ? "+" : "−") + Math.abs(lost).toFixed(2);
    readDelta.classList.toggle("gain", lost < 0);
  }

  // ---------- Things held to places on the road ----------

  const pedalPin = $("#pin-brake"), cornerPin = $("#pin-corner"), tyrePins = $$(".tyre");
  function pin(el, p, on, dx = 0, dy = 0) {
    const [x, y, w] = scene.project(p);
    const there = on > 0.02 && w > 0 && x > -0.1 && x < 1.1 && y > -0.1 && y < 1.1;
    el.style.opacity = there ? on.toFixed(2) : "0";
    if (there) el.style.transform = `translate(${(x * across() + dx).toFixed(1)}px, ${(y * high() + dy).toFixed(1)}px)`;
  }
  function pins(at, b, d) {
    const inLap = at.stop === 2 || (at.stop === 1 && at.way > 0.85) ? 1 : 0;
    const hard = mine.brake(b + 6) > 0.02 && inLap && b > LAP[0] ? Math.max(0.01, mine.brake(b)) : 0;
    pin(pedalPin, road.place(b, d), hard ? 1 : 0, 22, -14);
    if (hard) { pedalPin.style.setProperty("--level", hard.toFixed(2)); pedalPin.firstElementChild.textContent = Math.round(hard * 100) + "%"; }
    const past = clamp((b - 700) / 14) * (at.stop === 2 ? 1 - smooth(at.way / 0.25) : 0);
    if (past && cornerPin.dataset.lang !== lang) {
      cornerPin.dataset.lang = lang;
      const lost = mine.timeAt(730) - best.timeAt(730), [time, slow, gap] = cornerPin.children;
      time.textContent = "+" + lost.toFixed(2);
      slow.textContent = `${Math.round(mine.slow * 3.6)} ${say().kmh}`;
      gap.textContent = `−${Math.round((best.slow - mine.slow) * 3.6)}`;
    }
    pin(cornerPin, road.place(652, 11), past);
    const box = at.stop === 3 ? 1 - smooth(at.way / 0.2) : at.stop === 2 ? smooth((at.way - 0.86) / 0.12) : 0;
    const { shape } = scene;
    tyrePins.forEach((el, i) => {
      const front = i < 2, side = i % 2 ? 1 : -1, r = road.here(b), z = front ? shape.frontAxle : shape.rearAxle;
      pin(el, window.Scene.add(road.place(b, d + side * (front ? shape.frontTrack : shape.rearTrack), 0.35), r.forward, -z), box, 0, 0);
    });
  }

  // ---------- Setup ----------

  const wish = { front: 1, rear: 0 };
  const MOVES = [
    { on: () => wish.front > 0, ru: ["Передний стабилизатор", "перед острее"], en: ["Front anti-roll bar", "sharper front"], from: "P4", to: "P3" },
    { on: () => wish.front < 0, ru: ["Передний стабилизатор", "перед спокойнее"], en: ["Front anti-roll bar", "calmer front"], from: "P4", to: "P5" },
    { on: () => wish.rear > 0, ru: ["Задний стабилизатор", "зад надёжнее"], en: ["Rear anti-roll bar", "safer rear"], from: "P2", to: "P1" },
    { on: () => wish.rear < 0, ru: ["Задний стабилизатор", "зад свободнее"], en: ["Rear anti-roll bar", "looser rear"], from: "P2", to: "P3" },
    { on: () => wish.front > 0, ru: ["Тормозной баланс", "перед острее"], en: ["Brake balance", "sharper front"], from: "51.0:49.0", to: "50.0:50.0" },
    { on: () => wish.front < 0, ru: ["Тормозной баланс", "перед спокойнее"], en: ["Brake balance", "calmer front"], from: "51.0:49.0", to: "52.0:48.0" },
    { on: () => wish.rear > 0 && wish.front === 0, ru: ["Заднее крыло", "зад надёжнее"], en: ["Rear wing", "safer rear"], from: "8.1°", to: "8.8°" },
    { on: () => wish.rear < 0 && wish.front === 0, ru: ["Заднее крыло", "зад свободнее"], en: ["Rear wing", "looser rear"], from: "8.1°", to: "7.4°" },
  ];
  const moves = $("#moves"), write = $("#write"), wrote = $("#wrote");
  function advise() {
    const now = MOVES.filter((m) => m.on()).slice(0, 3);
    moves.replaceChildren(...now.map((m) => {
      const li = document.createElement("li"), [what, why] = m[lang];
      const name = document.createElement("span"), small = document.createElement("small"), from = document.createElement("span"), to = document.createElement("b");
      name.append(what, small); small.textContent = why; from.textContent = m.from; to.textContent = m.to;
      const value = document.createElement("span"); value.className = "value"; value.append(from, to);
      li.append(name, value);
      return li;
    }));
    if (!now.length) { const li = document.createElement("li"); li.className = "none"; li.textContent = say().nothing; moves.append(li); }
    write.disabled = !now.length;
    wrote.textContent = "";
  }
  function setup() {
    for (const group of $$("[data-wish]"))
      for (const button of $$("button", group))
        button.addEventListener("click", () => {
          wish[group.dataset.wish] = +button.value;
          $$("button", group).forEach((el) => el.setAttribute("aria-pressed", el === button));
          advise();
        });
    write.addEventListener("click", () => { wrote.textContent = say().wrote; });
  }

  // ---------- Colour, motion, language, version ----------

  const hex = (colour) => parseInt(colour.slice(1), 16);
  function paint(colour) {
    lineColour = colour;
    root.style.setProperty("--line", colour);
    scene?.setLine(hex(colour)); garage?.paint(colour);
    $$(".swatches button").forEach((el) => el.setAttribute("aria-pressed", el.value === colour));
    stale = true;
  }
  function colours() {
    // The same choice stands in the garage.
    const same = $("#palette").cloneNode(true);
    same.removeAttribute("id"); same.classList.remove("sheet"); same.hidden = false;
    $("#garage .board-top").insertBefore(same, $("#garage .done"));
    for (const button of $$(".swatches button")) button.addEventListener("click", () => { paint(button.value); keep("line", button.value); });
    if (kept("line") in window.Garage.SHEETS) paint(kept("line"));
  }

  const motionButtons = $$(".motion");
  function motionWords() { for (const el of motionButtons) el.textContent = say().motion[moving ? 1 : 0]; }
  function setMotion(on) {
    moving = on;
    root.classList.toggle("still", !on);
    eased = away(); b0 = whereAt(eased)?.b ?? GRID; speed = pull = 0; stale = true;
    motionWords();
  }

  /** A sheet by its button: it goes away when anything beside it is pressed, and unless it stays, when anything in it is. */
  function sheet(button, panel, stays) {
    const open = (on) => { panel.hidden = !on; button.setAttribute("aria-expanded", on); };
    button.addEventListener("click", () => open(panel.hidden));
    if (!stays) panel.addEventListener("click", () => open(false));
    addEventListener("pointerdown", (e) => { if (!panel.hidden && !button.parentElement.contains(e.target)) open(false); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { open(false); button.focus(); } });
  }

  /** The program's own manifest, so the page never names a version whose archive is not there. */
  async function version() {
    try {
      const made = await (await fetch("https://raw.githubusercontent.com/kasdorp/simpleinputs-downloads/main/latest.json", { cache: "no-cache" })).json();
      if (typeof made.version !== "string" || !String(made.url).startsWith("https://github.com/kasdorp/simpleinputs-downloads/")) return;
      $$(".version").forEach((el) => { el.textContent = made.version; });
      $$("a.download").forEach((el) => { el.href = made.url; });
    } catch { /* without a network the links go to the latest release's page */ }
  }

  async function begin() {
    const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches, chosen = asked.get("motion") ?? kept("motion");
    measure();
    drawMap(); setup(); colours();
    // English for everyone, whatever the browser speaks, until Russian is chosen here or asked for with ?lang=ru.
    setLang([asked.get("lang"), kept("lang")].find((to) => to in WORDS) ?? "en");
    sheet($("#lang"), $("#langs")); sheet($("#more"), $("#menu")); sheet($("#colors"), $("#palette"), true);
    $$("#langs button, #menu .other").forEach((el) => el.addEventListener("click", () => { setLang(el.value); keep("lang", lang); measure(); }));
    motionButtons.forEach((el) => el.addEventListener("click", () => { setMotion(!moving); keep("motion", moving ? 1 : 0); }));
    $$("[data-go]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); drive(+el.dataset.go); }));
    version();
    root.classList.toggle("winter", winter);
    try {
      // Without its dress the road is still a road.
      const file = winter && await import(winterFile).catch(() => null);
      if (file) snowOnCards = file.cards($(".plans"));
      const { first, file: carFile, open } = window.Garage, current = first(asked.get("car"), kept("car"));
      scene = await window.Scene.open($("#stage"), { car: carFile(current), words: painted(), line: hex(lineColour), circuit: (await import(circuitFile)).default, winter: file?.default });
      garage = open({ scene, current, keep: (key) => keep("car", key), moving: () => moving, settle: (cut) => { stale = true; if (cut) blink = 1; } });
      garage.paint(lineColour);
      scene.setLines((b) => ({ d: aside(b), brake: mine.brake(b) }), (b) => ({ d: asideTheirs(b), brake: 0 }));
    } catch (problem) {
      // No 3D here: the page stays a page, with pictures of the drive.
      console.warn("The drive is not drawn:", problem);
      root.classList.add("flat");
    }
    setMotion(chosen === null ? !quiet : chosen === "1");
    fit(); measure();
    addEventListener("resize", () => { fit(); measure(); });
    addEventListener("load", measure);
    document.fonts?.ready.then(() => { scene?.setWords(...painted()); measure(); stale = true; });
    eased = away(); b0 = whereAt(eased).b;
    root.classList.add("ready");
    requestAnimationFrame((now) => { last = now; run(now); });
    window.drive = { get at() { return whereAt(eased); }, get scale() { return scale; }, scene, step(n = 1) { while (n--) step(last + 16.7); } };
  }
  begin();
})();
