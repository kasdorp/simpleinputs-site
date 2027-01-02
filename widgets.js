// The overlays of the second stop. Each one is the program's own widget,
// pictured by the program in every style and setting offered here, as two
// layers: what it writes, and the plate behind, so that the plate can fade by
// itself as it does in the program. Inputs and Delta Bar are drawn live.
(() => {
  "use strict";

  const $ = (q, from = document) => from.querySelector(q);
  const $$ = (q, from = document) => [...from.querySelectorAll(q)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;

  // ---------- What each widget offers ----------

  /** A switch: the two values stand in the picture's name. */
  const flip = (key, ru, en, on = true) => ({ kind: "flip", ru, en, values: [key + "0", key + "1"], at: on ? 1 : 0 });
  /** One of several: value, then what the button says in Russian and in English. */
  const pick = (ru, en, choices, at = 0) => ({ kind: "pick", ru, en, choices, values: choices.map((c) => c[0]), at });
  const paint = (ru, en, choices, only) => ({ kind: "paint", ru, en, choices, values: choices.map((c) => c[0]), at: 0, only });
  const styles = (...names) => names.map((n) => [n.toLowerCase(), n]);

  /** What the pedals and the wheel add to the width of Inputs. */
  const PEDALS = 57, WHEEL = 51;

  /** fit: how large its picture stands beside the others; back: the plate's own strength, where it has one that fades. */
  const TABLE = {
    inputs: { back: 93, live: [318, 99], options: [flip("p", "Педали", "Pedals"), flip("w", "Руль и передача", "Wheel and gear", false)] },
    delta: { back: 70, live: [292, 56], options: [flip("t", "Цифры", "Figures"), pick("Шкала", "Scale", [["1", "±0,5 с", "±0.5 s"], ["2", "±1 с", "±1 s"], ["4", "±2 с", "±2 s"]])] },
    standings: { fit: 0.77, back: 82, styles: styles("Timing", "Table"), options: [flip("f", "Флаги стран", "Country flags"), flip("d", "Плотные строки", "Tight rows", false)] },
    relatives: { fit: 0.72, back: 82, styles: styles("Timing", "Table"), options: [flip("f", "Флаги стран", "Country flags"), flip("d", "Плотные строки", "Tight rows", false)] },
    radar: { back: 55, options: [flip("c", "Цвета классов", "Class colours", false), pick("Видно", "Range", [["10", "10 м", "10 m"], ["20", "20 м", "20 m"], ["30", "30 м", "30 m"]], 1)] },
    fuel: { back: 72, styles: styles("Classic", "Cells", "Slim"), options: [flip("e", "Энергия", "Energy")] },
    tyres: { back: 70, styles: styles("Classic", "Compact"), options: [flip("b", "Тормоза", "Brakes"), pick("Давление", "Pressure", [["kpa", "kPa", "kPa"], ["psi", "psi", "psi"]])] },
    weather: { back: 70, styles: styles("Classic", "Strip"), options: [flip("f", "Прогноз", "Forecast"), pick("Градусы", "Degrees", [["c", "°C", "°C"], ["fh", "°F", "°F"]])] },
    trackmap: { options: [flip("p", "Места машин", "Positions"), flip("s", "Секторы", "Sectors")] },
    damage: { fit: 0.95, back: 70, styles: styles("Blocks", "Line", "Minimal"), options: [] },
    rpm: { fit: 0.78, styles: styles("Dash", "Stint", "Classic", "Boxes", "Bar"), options: [paint("Огни", "Lights", [["blue", "#00a8ff"], ["red", "#ff3b3b"], ["violet", "#b026ff"]], ["dash", "stint"])] },
    overtakes: { fit: 0.8, back: 78, styles: styles("Broadcast", "Card", "Square", "Board", "Duel", "Float"), options: [] },
    flags: { options: [flip("d", "Отрыв позади", "Gap behind")] },
    lockup: { back: 72, styles: styles("Wheels", "Strip", "Axles", "Split"), options: [paint("Цвета", "Colours", [["traffic", "linear-gradient(90deg,#35d67c 40%,#ffd23c 40% 70%,#ff4d42 70%)"], ["alpine", "linear-gradient(90deg,#2b6bff,#fff,#ff3b30)"], ["white", "#fff"]]), flip("l", "Подписи", "Labels")] },
    sectors: { back: 72, options: [flip("t", "Время круга", "Lap time", false), flip("d", "Разница", "Difference")] },
    cuts: { back: 72, options: [flip("p", "Точки", "Dots")] },
    rating: { back: 70, options: [pick("Имя", "Name", [["full", "Demo Driver", "Demo Driver"], ["initial", "D.Driver", "D.Driver"]])] },
    // Its sky is the visitor's own, as it is in the program.
    clock: { look: () => { const h = new Date().getHours(); return h >= 8 && h < 17 ? "day" : h >= 6 && h < 20 ? "dusk" : "night"; }, options: [flip("d", "Дата", "Date"), pick("Формат", "Format", [["24", "24 ч", "24 h"], ["12", "12 ч", "12 h"]])] },
  };
  const SAY = {
    ru: { size: "Размер", back: "Фон", close: "Закрыть", tune: "Настроить", style: "Стиль" },
    en: { size: "Size", back: "Background", close: "Close", tune: "Set up", style: "Style" },
  };

  // ---------- Live ones ----------

  /** A canvas ready to draw on, as sharp as the screen, and its size. */
  function paper(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
    const g = canvas.getContext("2d");
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    return [g, w, h];
  }

  const SCRIPT = [[0, 1, 0], [2.6, 1, 0], [2.75, 0, 1], [3.5, 0, 0.8], [4.3, 0, 0.1], [4.5, 0.15, 0], [5.6, 1, 0], [8.2, 1, 0], [8.3, 0.35, 0], [8.9, 0.5, 0], [9.6, 1, 0], [11.8, 1, 0], [11.95, 0, 0.92], [12.5, 0, 0.55], [13.2, 0, 0], [13.5, 0.3, 0], [14.6, 1, 0], [17, 1, 0]];
  const LONG = 17, round = (t) => ((t % LONG) + LONG) % LONG;
  function pedals(t) {
    t = round(t);
    for (let i = 1; i < SCRIPT.length; i++)
      if (t < SCRIPT[i][0]) { const [a, g, k] = SCRIPT[i - 1], [z, g2, k2] = SCRIPT[i], s = (t - a) / (z - a); return [mix(g, g2, s), mix(k, k2, s)]; }
    return [1, 0];
  }
  const wheelAt = (t) => { const f = (c, w, h) => h * Math.exp(-(((round(t) - c) / w) ** 2)); return f(4.6, 0.9, 0.36) - f(8.7, 0.8, 0.22) + f(13.4, 0.8, 0.30); };
  /** The speed those pedals give, once round, so that the end meets the beginning. */
  const SPEEDS = (() => {
    const steps = 340, out = []; let v = 250;
    for (let turn = 0; turn < 3; turn++)
      for (let i = 0; i < steps; i++) { const [gas, brake] = pedals(i / steps * LONG); v += (gas * (62 - v * 0.2) - brake * 125 - 6) * LONG / steps; if (turn === 2) out.push(v); }
    return out;
  })();
  const speedAt = (t) => SPEEDS[Math.floor(round(t) / LONG * SPEEDS.length) % SPEEDS.length];

  // ---------- The program's own look ----------

  // The colours of the program's OverlayLook: one dark plate, a light laid over it, one meaning for each colour.
  const INK = "#f2f4f8", OFF = "#333c48", DIM = "#262d37", GREEN = "#35d67c", RED = "#ff4d42", YELLOW = "#ffd23c", ORANGE = "#ff8a1f";
  /** How much of a plate is left at a setting of 0 to 100: it clears more slowly than the setting says, as in the program. */
  const share = (percent) => 1 - (1 - percent / 100) ** 2;
  const figures = (g, size, colour) => { g.font = `700 ${size}px "Montserrat Figures", Montserrat, sans-serif`; g.fillStyle = colour; };

  function panel(g, x, y, w, h, percent) {
    const left = share(percent);
    g.fillStyle = `rgba(14,17,21,${left})`; g.beginPath(); g.roundRect(x, y, w, h, 6); g.fill();
    g.fillStyle = `rgba(166,193,245,${0.085 * share(100 * left)})`; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 4); g.fill();
  }

  function drawInputs(w, t) {
    const [g, , h] = paper(w.el), s = h / TABLE.inputs.live[1], on = (i) => w.values[i] === 1;
    g.scale(s, s);
    const W = w.el.clientWidth / s, wide = W - 20 - (on(0) ? PEDALS : 0) - (on(1) ? WHEEL : 0), top = 20, high = 59, span = 5;
    panel(g, 0, 0, W, 99, w.back);
    g.fillStyle = OFF;
    for (const y of [top, top + high]) g.fillRect(10, y - 0.5, wide, 1);
    const line = (colour, of) => {
      g.strokeStyle = colour; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
      for (let x = 0; x <= wide; x += 2) { const v = of(t - span * (1 - x / wide)); g[x ? "lineTo" : "moveTo"](10 + x, top + high * (1 - v)); }
      g.stroke();
    };
    line(ORANGE, (at) => 0.5 + wheelAt(at));
    line(GREEN, (at) => pedals(at)[0]);
    line(RED, (at) => pedals(at)[1]);
    let x = 20 + wide;
    g.textAlign = "center";
    if (on(0)) {
      const [gas, brake] = pedals(t);
      for (const [value, colour] of [[brake, RED], [gas, GREEN]]) {
        g.fillStyle = DIM; g.beginPath(); g.roundRect(x, 18, 24, 76, 3); g.fill();
        g.save(); g.clip();
        g.fillStyle = colour; g.beginPath(); g.roundRect(x, 18 + 76 * (1 - value), 24, 76 * value, 3); g.fill();
        g.restore();
        figures(g, 10, INK); g.fillText(Math.round(value * 100), x + 12, 14.5);
        x += 27;
      }
      x += 3;
    }
    if (on(1)) {
      const speed = speedAt(t), c = x + 24, turn = -Math.PI / 2 + wheelAt(t) * 3.4;
      g.lineWidth = 5; g.strokeStyle = OFF; g.beginPath(); g.arc(c, 34, 17.5, 0, 7); g.stroke();
      g.save(); g.translate(c, 34); g.rotate(turn + Math.PI / 2);
      g.fillStyle = YELLOW; g.beginPath(); g.roundRect(-4.5, -21.5, 9, 5, 2.5); g.fill();
      g.restore();
      figures(g, 12.5, INK); g.fillText(Math.round(speed), c, 38.5);
      figures(g, 36, YELLOW); g.fillText(clamp(Math.floor(speed / 41) + 1, 2, 7), c, 86);
    }
  }

  function drawDelta(w, t) {
    const [g, , h] = paper(w.el), s = h / TABLE.delta.live[1];
    g.scale(s, s);
    const W = w.el.clientWidth / s, v = -0.05 - 0.16 * Math.sin(t * 0.37) - 0.05 * Math.sin(t * 1.3);
    const colour = v <= 0 ? GREEN : RED, c = W / 2, x = clamp(v / (0.5 * [1, 2, 4][w.values[1]]), -1, 1) * (c - 6);
    panel(g, 0, 0, W, 28, w.back);
    g.fillStyle = colour; g.beginPath(); g.roundRect(Math.min(c, c - x), 6, Math.abs(x), 16, x < 0 ? [0, 2, 2, 0] : [2, 0, 0, 2]); g.fill();
    g.fillStyle = INK; g.beginPath(); g.roundRect(c - 1, 3, 2, 22, 1); g.fill();
    if (w.values[0] !== 1) return;
    panel(g, c - 35, 30, 70, 26, w.back);
    figures(g, 15, colour); g.textAlign = "center"; g.fillText((v > 0 ? "+" : "-") + Math.abs(v).toFixed(2), c, 48.5);
  }

  // ---------- The stop ----------

  const BIGGEST = 140; // per cent
  const LOOK = "?v=2"; // raised when the pictures are taken anew under the same names

  function open({ wide, still }) {
    const hud = $("#hud"), stop = hud.parentElement, tune = $("#tune");
    let lang = "en", chosen = null;
    const all = {};

    function show(w, on) {
      w.chip.setAttribute("aria-pressed", on);
      w.el.hidden = !on;
      if (on) dress(w);
    }

    // ---------- How it looks ----------

    let now = 6.4;
    function draw(w) {
      if (!w.el.hidden && w.el.clientWidth) (w.key === "inputs" ? drawInputs : drawDelta)(w, still() ? 6.4 : now);
    }

    const offered = (w) => w.about.options.filter((o) => !o.only || o.only.includes(w.style));
    const picture = (w, style = w.style) =>
      "img/ov/" + [w.key, style, ...w.about.options.flatMap((o, i) => !o.only || o.only.includes(style) ? [o.values[w.values[i]]] : [])].filter(Boolean).join("-");

    async function dress(w) {
      const { el, about } = w;
      el.style.setProperty("--s", w.size / 100);
      if (about.live) {
        el.style.setProperty("--w", about.live[0] + (w.key === "inputs" && w.values[1] ? WHEEL : 0));
        el.style.setProperty("--h", about.live[1]);
        draw(w);
        place();
        return;
      }
      el.style.setProperty("--back", share(w.back ?? 100));
      const name = picture(w);
      if (w.worn === name) { place(); return; }
      const mark = ++w.turn, layers = (about.back ? [".bg.webp", ".webp"] : [".webp"]).map((end) => Object.assign(new Image(), { src: name + end + LOOK, alt: "", draggable: false }));
      try { await Promise.all(layers.map((im) => im.decode())); } catch { return; }
      // Another choice may have come while these were on their way.
      if (mark !== w.turn) return;
      w.worn = name;
      el.style.setProperty("--w", layers.at(-1).naturalWidth / 2 * (about.fit ?? 1));
      el.replaceChildren(...layers);
      place();
    }

    // ---------- Its settings ----------

    const make = (tag, props = {}, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el; };

    function choose(w) {
      if (chosen) chosen.el.classList.remove("chosen");
      chosen = w;
      stop.classList.toggle("tuning", !!w);
      tune.hidden = !w;
      if (!w) return;
      w.el.classList.add("chosen");
      // The other styles are fetched now, so that a press shows them at once.
      for (const [style] of w.about.styles ?? []) for (const end of w.about.back ? [".bg.webp", ".webp"] : [".webp"]) new Image().src = picture(w, style) + end + LOOK;
      fill();
      place();
    }

    function fill() {
      const w = chosen, say = SAY[lang];
      if (!w) return;
      const again = () => { dress(w); fill(); };
      const group = (cls, label, buttons) => { const el = make("div", { className: cls, role: "group" }, ...buttons); el.setAttribute("aria-label", label); return el; };
      const button = (text, pressed, go) => { const el = make("button", { type: "button", textContent: text, onclick: go }); el.setAttribute("aria-pressed", pressed); return el; };
      const row = (text, control, tag = "div") => make(tag, { className: "row" }, make("span", { textContent: text }), control);
      const slide = (text, from, to, value, unit, go) => {
        const said = make("output", { textContent: value + unit }), bar = make("input", { type: "range", min: from, max: to, step: 5, value });
        bar.style.setProperty("--at", (value - from) / (to - from));
        bar.oninput = () => { said.textContent = bar.value + unit; bar.style.setProperty("--at", (bar.value - from) / (to - from)); go(+bar.value); };
        const el = row(text, bar, "label"); el.append(said); return el;
      };
      const parts = [make("header", {}, make("b", { textContent: w.name }), make("button", { type: "button", className: "close", ariaLabel: say.close, onclick: () => choose(null) }))];
      if (w.about.styles) parts.push(group("looks", say.style, w.about.styles.map(([style, name]) => button(name, w.style === style, () => { w.style = style; again(); }))));
      for (const o of offered(w)) {
        const i = w.about.options.indexOf(o), text = o[lang];
        if (o.kind === "flip") {
          const box = make("input", { type: "checkbox", checked: w.values[i] === 1, onchange: () => { w.values[i] = box.checked ? 1 : 0; dress(w); } });
          box.setAttribute("role", "switch");
          parts.push(row(text, box, "label"));
        } else {
          const buttons = o.choices.map((c, k) => {
            const el = button(o.kind === "paint" ? "" : c[lang === "en" ? 2 : 1], w.values[i] === k, () => { w.values[i] = k; again(); });
            if (o.kind === "paint") { el.style.setProperty("--c", c[1]); el.ariaLabel = c[0]; }
            return el;
          });
          parts.push(row(text, group(o.kind === "paint" ? "paints" : "picks", text, buttons)));
        }
      }
      parts.push(slide(say.size, 60, BIGGEST, w.size, "%", (v) => { w.size = v; dress(w); }));
      if (w.about.back) parts.push(slide(say.back, 0, 100, w.back, "%", (v) => { w.back = v; dress(w); }));
      // What was pressed is pressed still: the panel is made anew with every choice.
      const at = tune.contains(document.activeElement) ? $$("button, input", tune).indexOf(document.activeElement) : -1;
      tune.setAttribute("aria-label", w.name);
      tune.replaceChildren(...parts);
      if (at >= 0) $$("button, input", tune)[at]?.focus({ preventScroll: true });
    }

    /**
     * The settings stand beside their widget, on the side that has room. They keep room for its biggest size: a panel
     * that made way for the growing widget would pull the slider from under the hand and send the size back and forth.
     */
    function place() {
      if (!chosen || !wide()) { tune.style.cssText = ""; return; }
      const size = chosen.el.style.getPropertyValue("--s");
      chosen.el.style.setProperty("--s", BIGGEST / 100);
      const box = stop.getBoundingClientRect(), r = chosen.el.getBoundingClientRect(), edge = 16, top = 76;
      chosen.el.style.setProperty("--s", size);
      const w = tune.offsetWidth, h = tune.offsetHeight, right = r.right - box.left + 12, left = r.left - box.left - 12 - w;
      const x = right + w <= box.width - edge ? right : left >= edge ? left : clamp(r.left - box.left, edge, box.width - w - edge);
      const beside = right + w <= box.width - edge || left >= edge;
      const y = beside ? (r.top + r.height / 2 - box.top > box.height / 2 ? r.bottom - box.top - h : r.top - box.top) : r.bottom - box.top + 12 + h < box.height ? r.bottom - box.top + 12 : r.top - box.top - h - 12;
      tune.style.left = `${Math.round(x)}px`;
      tune.style.top = `${Math.round(clamp(y, top, box.height - h - edge))}px`;
    }

    // ---------- Moved with the mouse, as in the program ----------

    let held = null;
    hud.addEventListener("pointerdown", (e) => {
      const el = e.target.closest("[data-ov]");
      if (!el || e.button) return;
      const r = el.getBoundingClientRect(), box = hud.getBoundingClientRect();
      held = { el, x: e.clientX - r.left, y: e.clientY - r.top, box, w: r.width, h: r.height, from: [e.clientX, e.clientY], moved: false };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    hud.addEventListener("pointermove", (e) => {
      if (!held || (!held.moved && Math.hypot(e.clientX - held.from[0], e.clientY - held.from[1]) < 4)) return;
      const { el, x, y, box, w, h } = held;
      if (!held.moved) { held.moved = true; el.classList.add("dragged"); stop.classList.add("moving"); }
      Object.assign(el.style, { left: `${clamp(e.clientX - box.left - x, 0, Math.max(0, box.width - w))}px`, top: `${clamp(e.clientY - box.top - y, 0, Math.max(0, box.height - h))}px`, right: "auto", bottom: "auto", translate: "none" });
    });
    hud.addEventListener("pointerup", () => { if (held) { const w = all[held.el.dataset.ov]; if (!held.moved && chosen === w) choose(null); else choose(w); } drop(); });
    hud.addEventListener("pointercancel", drop);
    function drop() { held?.el.classList.remove("dragged"); stop.classList.remove("moving"); held = null; }

    document.addEventListener("pointerdown", (e) => { if (chosen && !e.target.closest?.("#hud > *, #tune, .chips")) choose(null); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && chosen) { const w = chosen; choose(null); w.chip.focus({ preventScroll: true }); } });
    addEventListener("resize", place);

    for (const chip of $$(".chips button")) {
      const key = chip.dataset.for, about = TABLE[key];
      const w = all[key] = {
        key, about, chip, name: chip.textContent, el: $(`[data-ov="${key}"]`),
        style: about.styles?.[0][0] ?? about.look?.(), values: about.options.map((o) => o.at), size: 100, back: about.back, turn: 0,
      };
      // On a phone the big ones would hide the car.
      if (!wide() && ["standings", "radar", "fuel"].includes(key)) chip.setAttribute("aria-pressed", "false");
      chip.addEventListener("click", () => {
        const on = chip.getAttribute("aria-pressed") !== "true";
        show(w, on);
        if (on) choose(w); else if (chosen === w) choose(null);
      });
      w.el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(w); $("button", tune)?.focus(); } });
      show(w, chip.getAttribute("aria-pressed") === "true");
    }

    // A page that stands still draws these two once, so once more when their figures have come.
    document.fonts?.load('700 15px "Montserrat Figures"', "0").then(() => { draw(all.inputs); draw(all.delta); }, () => {});

    // One stands open from the start, so that nobody has to guess that they can be set up.
    if (wide()) choose(all.fuel);

    return {
      say(to) {
        lang = to;
        for (const w of Object.values(all)) w.el.setAttribute("aria-label", `${w.name}: ${SAY[to].tune.toLowerCase()}`);
        fill();
        place();
      },
      live(clock) {
        now = clock;
        draw(all.inputs);
        draw(all.delta);
      },
    };
  }

  window.Widgets = { open, paper };
})();
