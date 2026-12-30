// The garage of the first screen: the driver takes another car, and from then on
// the whole page is driven in it. The one on the grid drives off past the
// camera, the new one comes up from behind and stops in its place.
(() => {
  "use strict";

  const { clamp, smooth, road } = window.Scene;
  const $ = (q, from = document) => from.querySelector(q);

  /** The program's own models: file, maker, car, and the maker's name for a small card. */
  const CARS = {
    Hypercar: [
      ["toyota_tr010", "Toyota", "TR010"], ["peugeot_9x8", "Peugeot", "9X8"], ["genesis_gmr001", "Genesis", "GMR-001"], ["ferrari_499p", "Ferrari", "499P"],
      ["cadillac_vseries", "Cadillac", "V-Series.R"], ["bmw_mhybrid", "BMW", "M Hybrid V8"], ["aston_valkyrie", "Aston Martin", "Valkyrie"], ["alpine_a424", "Alpine", "A424"],
      ["lamborghini_sc63", "Lamborghini", "SC63"], ["isotta_tipo6", "Isotta Fraschini", "Tipo6", "Isotta"], ["glickenhaus_scg007", "Glickenhaus", "SCG007"], ["porsche_963", "Porsche", "963"], ["vanwall_680", "Vanwall", "680"],
    ],
    LMGT3: [
      ["bmw_m4_gt3", "BMW", "M4"], ["porsche_911_gt3r", "Porsche", "911 GT3 R"], ["corvette_z06_gt3r", "Corvette", "Z06 GT3.R"], ["mercedes_amg_gt3", "Mercedes-AMG", "GT3"], ["ford_mustang_gt3", "Ford", "Mustang"],
      ["mclaren_720s_gt3", "McLaren", "720S Evo"], ["lexus_rcf_gt3", "Lexus", "RC F"], ["ferrari_296_gt3", "Ferrari", "296"], ["lamborghini_huracan_gt3", "Lamborghini", "Huracán Evo2"], ["aston_vantage_gt3", "Aston Martin", "Vantage"],
    ],
  };
  const LIST = Object.entries(CARS).flatMap(([kind, cars]) => cars.map(([key, make, model, short = make]) => ({ key, kind, make, model, short })));
  const known = (key) => LIST.find((car) => car.key === key);
  const file = (key) => `cars/${key}.bin?v=2`;
  /** The first of these that is a car of ours. */
  const first = (...keys) => keys.find(known) ?? "peugeot_9x8";
  /** One sheet of small pictures for each colour of the line, the cars one under another as in the list. */
  const SHEETS = { "#2b91ff": "blue", "#12b5d8": "cyan", "#22c55e": "green", "#ffd21f": "yellow", "#ef3340": "red", "#a855f7": "purple" };

  // How the two cars move, in metres and seconds. The old one is out of its slot
  // well before the new one is at it.
  const PULL = 10, TOP = 60, GONE = 240;
  const STOP = 14, FAST = 30, STANDS = 2.6, HARD = FAST / STOP;
  const leftAt = (t) => t < TOP / PULL ? PULL * t * t / 2 : TOP * (t - TOP / PULL / 2);
  const comesAt = (t) => t >= STANDS ? 0 : STANDS - t < HARD ? -STOP * (STANDS - t) ** 2 / 2 : -(FAST * HARD / 2 + FAST * (STANDS - t - HARD));

  function open({ scene, current, keep, moving, settle }) {
    const button = $("#change"), garage = $("#garage"), board = $(".board", garage), strip = $(".cars", garage), name = $("#garage-name"), kindName = $("#garage-kind"), problem = $(".problem", garage), kinds = $(".kinds", garage);
    let on = false, share = 0, wanted = current, busy = false, lift = 0;

    // ---------- The board ----------

    LIST.forEach((car, n) => {
      const card = document.createElement("button"), picture = document.createElement("i"), make = document.createElement("small"), model = document.createElement("span");
      card.type = "button"; card.value = car.key; card.dataset.kind = car.kind; card.setAttribute("aria-label", `${car.make} ${car.model}`);
      picture.style.setProperty("--n", n / (LIST.length - 1));
      make.textContent = car.short; model.textContent = car.model;
      card.append(picture, make, model);
      card.addEventListener("click", () => take(car.key));
      strip.append(card);
    });
    function show(kind) {
      for (const el of kinds.children) el.setAttribute("aria-pressed", el.value === kind);
      for (const el of strip.children) el.hidden = el.dataset.kind !== kind;
      strip.scrollLeft = 0;
    }
    function mark() {
      const car = known(wanted);
      name.textContent = `${car.make} ${car.model}`; kindName.textContent = car.kind;
      for (const el of strip.children) { el.setAttribute("aria-pressed", el.value === wanted); el.classList.toggle("coming", el.value === wanted && wanted !== current); }
    }
    for (const el of kinds.children) el.addEventListener("click", () => show(el.value));
    // A wheel turns the strip where it does not fit.
    strip.addEventListener("wheel", (e) => { if (strip.scrollWidth > strip.clientWidth) { e.preventDefault(); strip.scrollLeft += e.deltaY + e.deltaX; } }, { passive: false });
    new ResizeObserver(() => { lift = board.offsetHeight + 24; settle(); }).observe(board);

    function set(to) {
      if (to === on) return;
      on = to;
      document.documentElement.classList.toggle("choosing", on);
      garage.hidden = !on; $("main").inert = on;
      if (on) {
        [turn, height, spin] = START;
        problem.hidden = true;
        show(known(wanted).kind); mark();
        const card = $(`[value="${wanted}"]`, strip);
        card.focus({ preventScroll: true }); strip.scrollLeft = card.offsetLeft - strip.clientWidth / 2;
      } else button.focus({ preventScroll: true });
      if (!moving()) share = on ? 1 : 0;
      settle(!moving());
    }
    button.addEventListener("click", () => set(true));
    $(".done", garage).addEventListener("click", () => set(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && on && !$("dialog[open]")) set(false); });

    // ---------- Round the car ----------

    const START = [-0.46, 1.15, 0], REACH = 6.4;
    let [turn, height, spin] = START, held = null;
    garage.addEventListener("pointerdown", (e) => { if (board.contains(e.target)) return; held = [e.clientX, e.clientY]; spin = 0; garage.setPointerCapture(e.pointerId); garage.classList.add("turning"); });
    garage.addEventListener("pointermove", (e) => {
      if (!held) return;
      const dx = e.clientX - held[0], dy = e.clientY - held[1];
      held = [e.clientX, e.clientY];
      turn -= dx * 0.007; spin = moving() ? -dx * 0.25 : 0; height = clamp(height + dy * 0.008, 0.4, 2.7);
      settle();
    });
    for (const end of ["pointerup", "pointercancel"]) garage.addEventListener(end, () => { held = null; garage.classList.remove("turning"); });

    function camera(b, d, wide, high) {
      const tall = wide / high < 1.05, half = Math.tan((tall ? 22 : 30) * Math.PI / 180);
      return {
        eye: road.place(b + Math.cos(turn) * REACH, d + Math.sin(turn) * REACH, height), at: road.place(b, d, 0.55), up: [0, 1, 0],
        fov: clamp(Math.atan(half * high / wide) * 360 / Math.PI, 34, 100), shift: [tall ? 0 : 0.06, (lift - $(".bar").offsetHeight) / high], fog: 0.0068,
      };
    }

    // ---------- One car for another ----------

    let leaving = null, since = Infinity, stopped = null, arrived = Promise.resolve();

    function take(key) {
      if (key === wanted) return;
      wanted = key; problem.hidden = true;
      mark(); bring();
    }
    /** Fetches what was pressed last; a car pressed on the way to another is passed over. */
    async function bring() {
      if (busy) return;
      busy = true;
      while (wanted !== current) {
        const key = wanted;
        let next = null;
        try { next = await scene.load(file(key)); } catch { /* said below */ }
        await arrived;
        if (wanted !== key) { next?.drop(); continue; }
        if (!next) { wanted = current; problem.hidden = false; break; }
        current = key; keep(key);
        swap(next);
      }
      busy = false;
      mark();
    }
    function swap(next) {
      const before = scene.use(next);
      mark();
      if (!moving()) { before.drop(); settle(true); return; }
      leaving?.model.drop();
      leaving = { model: before }; since = 0;
      arrived = new Promise((done) => { stopped = done; });
    }

    /** Moves everything on; says whether there is something new to see. */
    function step(dt) {
      const still = !moving(), was = share;
      share = still ? +on : on ? Math.min(1, share + dt / 0.7) : Math.max(0, share - dt / 0.7);
      if (!held && Math.abs(spin) > 0.01) { turn += spin * dt; spin *= Math.exp(-dt * 4); } else if (!held) spin = 0;
      if (since < STANDS + 1.2) {
        since += dt;
        // Neither car may go through whoever looks on: the camera steps out of their way.
        const side = Math.sin(turn);
        if (since < STANDS && Math.abs(side) < 0.42) turn += (side < 0 ? -1 : 1) * (Math.cos(turn) > 0 ? 1 : -1) * dt * 3;
        if (stopped && (since >= STANDS || still)) { stopped(); stopped = null; }
      } else if (leaving) since += dt;
      if (leaving && (still || leftAt(since) > GONE)) { leaving.model.drop(); leaving = null; if (still) since = Infinity; }
      return share !== was || spin !== 0 || !!leaving || since < STANDS + 1.2;
    }

    return {
      step, camera, close: () => set(false),
      paint: (line) => { garage.style.setProperty("--cars", `url("${new URL(`img/cars/${SHEETS[line]}.webp?v=1`, location.href)}")`); },
      /** How far the camera is over from the page's place to the garage's. */
      get share() { return smooth(share); },
      /** The new car on its way to the slot: its nose goes down under the brakes and comes back up once it stands. */
      get coming() {
        const ahead = comesAt(since), after = since - STANDS;
        return { ahead, pitch: after < 0 ? 0.02 * smooth((since - STANDS + HARD) / 0.25) : after < 1.2 ? 0.02 * Math.exp(-6 * after) * Math.cos(15 * after) : 0, brake: after < 0 ? (STANDS - since < HARD ? 1 : 0) : clamp(1.6 - after * 2) };
      },
      /** The old one on its way out, or nothing. */
      get leaving() { return leaving && { model: leaving.model, ahead: leftAt(since), gone: leftAt(since), pitch: -0.018 * smooth(since / 0.2) }; },
    };
  }

  window.Garage = { open, first, file, LIST, SHEETS };
})();
