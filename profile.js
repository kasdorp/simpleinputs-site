// The account's own page, in place of the drive: the profile, the membership,
// the shared laps, the linked Telegram and the security, a tab and an address
// each (#account, #account/membership and so on). It does what the program's
// account page does, through the same requests. Signing in is account.js's.
(() => {
  "use strict";

  const Account = window.Account, { make, button, field, face, explain } = Account.tools, { ask, RESEND } = Account;
  const root = document.documentElement, page = document.getElementById("profile"), main = document.querySelector("main");
  const TABS = ["profile", "membership", "laps", "links", "security"], WAIT = 10 * 60e3, MOST = 5 * 1024 * 1024;
  const BOOSTY = "https://boosty.to/simpleinputs";

  const SAY = {
    ru: {
      tabs: ["Профиль", "Membership", "Мои круги", "Привязки", "Безопасность"], account: "Аккаунт", out: "Выйти", save: "Сохранить", cancel: "Отмена", change: "Сменить", copy: "Скопировать", copied: "Скопировано",
      picture: "Сменить аватар", noPicture: "Убрать", since: (day) => `Аккаунт создан ${day}`,
      nickname: "Ник", nicknameHint: "От 3 до 24 символов: буквы, цифры, пробелы, точки, дефисы и подчёркивания. Его видят другие пилоты.",
      brief: { email: "Почта", plan: "План", telegram: "Telegram", laps: "Общие круги" }, notLinked: "Не привязан", notShared: "Не делитесь", privacy: "Политика конфиденциальности",
      plan: "Ваш план", until: (day, left) => `Действует до ${day}, ещё ${left}`, days: { one: "день", few: "дня", many: "дней" }, boosty: "Действует, пока вы подписаны на Boosty", ever: "Без продлений, не заканчивается", free: "Базовые оверлеи и дашборд",
      yours: "Что вам открыто", manage: "Подписка на Boosty", compare: "Сравнить планы",
      how: "Как включить Pro", steps: [["Привяжите Telegram", "По нему программа узнаёт о подписке"], ["Оформите Pro на Boosty"], ["Вступите в закрытый чат", "Подключите тот же Telegram в настройках Boosty: его бот пришлёт приглашение. Вступите, и Pro включится сам."]],
      subscribe: "Оформить на Boosty", life: "Lifetime", buy: "Купить на Boosty",
      after: "После оплаты напишите разработчику, чтобы вам его выдали. Укажите почту аккаунта и имя на Boosty.",
      share: "Делиться своими кругами", shareHint: "Другие пилоты увидят ваш лучший круг на каждой трассе в каждой машине, с вашим ником, и смогут сравнить с ним свой. Настоящее имя и сетапы не отправляются.",
      shared: (n) => `Сейчас в общем доступе: ${n}. Выключите, и сервер их удалит.`, laps: { one: "круг", few: "круга", many: "кругов" }, none: "Пока делиться нечем. Круг отправляется после сессии, в которой он проехан.",
      track: "Трасса", car: "Машина", game: "Игра", time: "Время", drop: "Удалить круг", dropAsk: "Другие пилоты его больше не увидят. Более быстрый круг здесь отправится как обычно.", dropYes: "Удалить", dropFailed: "Не удалось удалить круг. Проверьте подключение и попробуйте ещё раз.",
      why: "Привяжите Telegram, который подключён к вашему Boosty. Подписка Pro откроется здесь сама, ключи вводить не нужно.", link: "Привязать", linkIt: "Привязать Telegram", linked: "Привязан",
      press: "В Telegram нажмите «Старт», затем «Привязать»", scan: "Telegram на телефоне? Наведите камеру на этот код.", itself: "Когда привяжете, страница обновится сама.", open: "Открыть Telegram",
      found: "Подписка на Boosty найдена, Pro включён.", notFound: "Подписки Pro на Boosty пока не видно. Когда оформите её, войдите в закрытый чат с этого Telegram, и Pro включится сам.",
      unlink: "Отвязать", unlinkPro: "Pro из подписки на Boosty отключится, пока вы не привяжете Telegram снова.", unlinkFree: "Подписка на Boosty не сможет включить Pro, пока вы не привяжете Telegram снова.",
      email: "Почта", emailHint: "Пришлём код на новую почту. На других устройствах нужно будет войти заново.", code: "Код из письма", sent: (to) => `Отправлен на ${to}. Действует 10 минут. Если письма нет, загляните в спам.`,
      again: "Отправить ещё раз", againIn: (s) => `Отправить ещё раз через ${s} с`, totp: "Код из Google Authenticator", totpHint: "Телефона нет под рукой? Введите один из резервных кодов.",
      two: "Двухфакторная защита", twoOn: "Включена", twoHint: "При входе, кроме кода из письма, понадобится код из Google Authenticator на вашем телефоне.", turnOn: "Включить", turnOff: "Отключить",
      scanIt: "В Google Authenticator нажмите плюс и отсканируйте этот код.", key: "Если не сканируется, введите ключ:", byHand: "Или введите в нём этот ключ:", copyKey: "Скопировать ключ", inApp: "Открыть Google Authenticator", confirm: "Подтвердить",
      recovery: "Сохраните резервные коды: если телефона не будет, каждый поможет войти один раз. Больше мы их не покажем.", saved: "Коды сохранены",
    },
    en: {
      tabs: ["Profile", "Membership", "My laps", "Linked accounts", "Security"], account: "Account", out: "Sign out", save: "Save", cancel: "Cancel", change: "Change", copy: "Copy", copied: "Copied",
      picture: "Change picture", noPicture: "Remove", since: (day) => `Account created on ${day}`,
      nickname: "Nickname", nicknameHint: "3 to 24 characters: letters, digits, spaces, dots, dashes and underscores. Other drivers see it.",
      brief: { email: "E-mail", plan: "Plan", telegram: "Telegram", laps: "Shared laps" }, notLinked: "Not linked", notShared: "Not shared", privacy: "Privacy policy",
      plan: "Your plan", until: (day, left) => `Active until ${day}, ${left} left`, days: { one: "day", other: "days" }, boosty: "Active for as long as you subscribe on Boosty", ever: "No renewals, it never runs out", free: "Basic overlays and the dashboard",
      yours: "What you have", manage: "Subscription on Boosty", compare: "Compare the plans",
      how: "How to turn Pro on", steps: [["Link Telegram", "The program learns of the subscription from it"], ["Subscribe to Pro on Boosty"], ["Join the closed chat", "Connect the same Telegram in Boosty's settings: its bot sends you an invite. Join, and Pro turns on by itself."]],
      subscribe: "Subscribe on Boosty", life: "Lifetime", buy: "Buy on Boosty",
      after: "Once you have paid, write to the developer to be given it. Tell them your account's e-mail and your name on Boosty.",
      share: "Share my laps", shareHint: "Other drivers will see your best lap on each track in each car, with your nickname, and can compare theirs with it. Your real name and your setups are not sent.",
      shared: (n) => `Shared now: ${n}. Switch it off, and the server deletes them.`, laps: { one: "lap", other: "laps" }, none: "Nothing is shared yet. A lap is sent after the session it was driven in.",
      track: "Track", car: "Car", game: "Game", time: "Time", drop: "Delete the lap", dropAsk: "Other drivers will no longer see it. A quicker lap here will be shared as usual.", dropYes: "Delete", dropFailed: "The lap could not be deleted. Check the connection and try again.",
      why: "Link the Telegram that is connected to your Boosty: a Pro subscription then opens here by itself, with no keys to enter.", link: "Link", linkIt: "Link Telegram", linked: "Linked",
      press: "In Telegram press Start, then Link", scan: "Telegram is on your phone? Point its camera at this code.", itself: "This page will show it as soon as it is linked.", open: "Open Telegram",
      found: "Your Boosty subscription is there: Pro is on.", notFound: "No Pro subscription from Boosty yet. Once you have one, join the closed chat from this Telegram and Pro turns on by itself.",
      unlink: "Unlink", unlinkPro: "Pro from your Boosty subscription turns off until you link Telegram again.", unlinkFree: "A Boosty subscription will not be able to turn Pro on until you link Telegram again.",
      email: "E-mail", emailHint: "We will send a code to the new e-mail. Your other devices will be signed out.", code: "The code from the e-mail", sent: (to) => `Sent to ${to}. It works for 10 minutes. If it is not there, look in the spam folder.`,
      again: "Send again", againIn: (s) => `Send again in ${s} s`, totp: "The code from Google Authenticator", totpHint: "No phone at hand? Enter one of your recovery codes.",
      two: "Two-factor sign-in", twoOn: "On", twoHint: "Besides the code from the e-mail, signing in will ask for one from Google Authenticator on your phone.", turnOn: "Turn on", turnOff: "Turn off",
      scanIt: "In Google Authenticator press the plus and scan this code.", key: "If it does not scan, enter the key:", byHand: "Or enter this key there:", copyKey: "Copy the key", inApp: "Open Google Authenticator", confirm: "Confirm",
      recovery: "Save these recovery codes: without your phone, each lets you in once. They will not be shown again.", saved: "I have saved them",
    },
  };
  const say = () => SAY[Account.lang], locale = () => Account.lang === "en" ? "en-GB" : "ru-RU";
  const count = (n, words) => `${n} ${words[new Intl.PluralRules(locale()).select(n)] ?? words.many ?? words.other}`;
  const date = (day) => day.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }).replace(" г.", "");
  const clock = (seconds) => { const ms = Math.round(seconds * 1000), rest = ms % 60000; return `${Math.floor(ms / 60000)}:${(rest / 1000).toFixed(3).padStart(6, "0")}`; };

  // ---------- What the page is at ----------

  let shown = false, tab = "profile", stood = 0, answered = !Account.marked;
  let busy = false, trouble = null, focus = null, asking = null, laps = null, loading = false, linking = null, move = null, two = null;
  const forget = () => { trouble = asking = move = two = null; };

  const asked = () => { const m = /^#account(?:\/(\w+))?$/.exec(location.hash); return m && (TABS.includes(m[1]) ? m[1] : "profile"); };
  const address = (to) => "#account" + (to === "profile" ? "" : "/" + to);
  const bare = () => location.pathname + location.search;

  /** Shows what the address asks for: the page's one way in, out and between its tabs. */
  function route() {
    const to = Account.user || !answered ? asked() : null, was = shown;
    if (asked() && !to && !Account.box.open) Account.enter(asked());
    if (to && to !== tab) { tab = to; forget(); }
    shown = Account.shown = !!to;
    if (shown !== was) {
      if (shown) stood = scrollY; else { forget(); linking = laps = null; }
      root.classList.toggle("inside", shown);
      page.hidden = !shown;
      scrollTo({ top: shown ? 0 : stood, behavior: "instant" });
      Account.turned?.(shown);
      if (shown && Account.user) Account.refresh();
    }
    if (shown && Account.user && !laps && !loading) load();
    draw();
  }
  function open(to = "profile") {
    if (shown) history.replaceState(null, "", address(to)); else history.pushState(null, "", address(to));
    route();
    if (shown) scrollTo({ top: 0, behavior: "instant" });
  }
  function leave() {
    if (!shown) return;
    history.pushState(null, "", bare());
    route();
  }

  async function run(place, request, then) {
    if (busy) return;
    const who = Account.user.id;
    busy = true; trouble = null; draw();
    const answer = await request();
    busy = false;
    if (Account.user?.id !== who) { draw(); return; }
    if (answer.error === "unauthorized") { Account.become(null); Account.enter(asked(), "unauthorized"); return; }
    if (answer.error) trouble = { place, text: explain(answer.error) };
    if (answer.user) Account.become(answer.user);
    then?.(answer);
    draw();
  }

  // ---------- Pieces ----------

  const p = (text, cls = "hint") => make("p", { className: cls, textContent: text });
  const acts = (...inside) => make("div", { className: "acts" }, ...inside);
  const wrong = (place) => make("p", { className: "problem", role: "alert", textContent: trouble?.place === place ? trouble.text : "" });
  const part = (title, ...inside) => make("section", {}, title && make("h3", {}, ...[title].flat()), ...inside.flat());
  const away = (text, href, cls = "button small") => make("a", { className: cls, href, textContent: text, ...(href.startsWith("http") && { target: "_blank", rel: "noopener" }) });
  const form = (does, ...inside) => { const el = make("form", { noValidate: true, onsubmit: (e) => { e.preventDefault(); if (!busy) does(el); } }, ...inside); return el; };
  const submit = (text, cls = "button small", off = false) => make("button", { className: cls, textContent: text, disabled: busy || off });
  /** A box that takes six digits, or a recovery code where one will do, and goes on by itself when they are all there. */
  function digits(name, label, then, recovery = false) {
    const el = field(name, label, "", { inputMode: recovery ? "text" : "numeric", autocomplete: "one-time-code", maxLength: recovery ? 12 : 7, className: "digits" });
    const whole = recovery ? /^\s*(\d{3}\s?\d{3}|[a-z\d]{4}-?[a-z\d]{4})\s*$/i : /^\s*\d{3}\s?\d{3}\s*$/;
    el.querySelector("input").oninput = (e) => { if (!busy && whole.test(e.target.value)) then(e.target.value); };
    return el;
  }
  function copier(text, words) {
    const el = button(words, "button small plain", async () => {
      try { await navigator.clipboard.writeText(text); } catch { return; }
      el.textContent = say().copied;
      setTimeout(() => { el.textContent = words; }, 1500);
    });
    return el;
  }
  /** What the plans' board of the page says of a plan, so that prices and lists are written in one place. */
  const board = (plan) => document.querySelectorAll(".plans article")[{ free: 0, pro: 1, lifetime: 2 }[plan]];
  const listed = (plan) => [...board(plan).querySelectorAll("li")].map((li) => make("li", { textContent: li.textContent }));
  function price(plan) {
    const el = make("p", { className: "price" }, ...[...board(plan).querySelector(".price").cloneNode(true).childNodes]), year = board(plan).querySelector(".year");
    if (year) el.append(" ", make("span", { textContent: year.textContent }));
    return el;
  }
  const planName = () => ({ pro: "Pro", lifetime: "Lifetime" })[Account.user.plan.name] ?? "Free";
  function planLasts() {
    const s = say(), { name, until } = Account.user.plan;
    if (name === "lifetime") return s.ever;
    if (name !== "pro") return s.free;
    if (!until) return s.boosty;
    // The last day is one of the days left.
    const left = Math.round((Date.parse(until) - Date.parse(new Date().toISOString().slice(0, 10))) / 864e5) + 1;
    return s.until(date(new Date(until + "T12:00:00")), count(left, s.days));
  }

  // ---------- Profile ----------

  const choose = make("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif,image/bmp" });
  choose.onchange = () => {
    const file = choose.files[0];
    choose.value = "";
    if (!file) return;
    if (file.size > MOST) { trouble = { place: "picture", text: explain("too_large") }; draw(); return; }
    run("picture", () => ask("PUT", "me/avatar", file));
  };

  function profile() {
    const s = say(), user = Account.user, mine = own();
    const name = field("nickname", s.nickname, user.nickname, { autocomplete: "nickname", maxLength: 24 }), box = name.querySelector("input"), save = submit(s.save);
    const same = () => { save.disabled = busy || !box.value.trim() || box.value.trim() === user.nickname; };
    box.oninput = same; box.dataset.of = user.nickname;
    const row = (what, value, to) => make("a", { href: address(to), onclick: (e) => { e.preventDefault(); open(to); } }, make("span", { textContent: what }), make("b", { textContent: value }));
    return [part(null, make("div", { className: "who" }, face(), make("div", {},
        make("b", { textContent: user.nickname }), p(s.since(date(new Date(user.created_at)))),
        acts(button(s.picture, "button small plain", () => choose.click(), busy), user.avatar_url && button(s.noPicture, "button small plain", () => run("picture", () => ask("DELETE", "me/avatar")), busy)), wrong("picture")))),
      part(null, form(() => run("nickname", () => ask("PATCH", "me", { nickname: box.value.trim() })), make("div", { className: "line" }, name, save), p(s.nicknameHint), wrong("nickname"))),
      part(null, make("nav", { className: "brief" }, row(s.brief.email, user.email, "security"), row(s.brief.plan, planName(), "membership"),
        row(s.brief.telegram, user.telegram_linked ? user.telegram_name ?? s.linked : s.notLinked, "links"), row(s.brief.laps, user.share_laps ? String(mine?.length ?? "") : s.notShared, "laps"))),
      make("p", { className: "hint" }, away(s.privacy, Account.API + "/privacy", "")),
    ];
  }

  // ---------- Membership ----------

  function membership() {
    const s = say(), user = Account.user, { name } = user.plan;
    const now = part(s.plan, make("p", { className: "big", textContent: planName() }), p(planLasts()),
      name === "pro" && !user.plan.until && acts(away(s.manage, BOOSTY, "button small plain")));
    const yours = part(s.yours, make("ul", { className: "have" }, ...(name === "lifetime" ? [...listed("pro"), ...listed("lifetime").slice(1)] : listed(name))),
      name !== "lifetime" && acts(button(s.compare, "button small plain", () => document.querySelector('[data-go="5"]').click(), false)));
    const at = user.telegram_linked ? 1 : 0, step = (i, ...more) => make("li", { className: i < at ? "done" : i === at ? "next" : "" }, make("b", { textContent: s.steps[i][0] }), ...more);
    const how = name === "free" && part(s.how, make("ol", {},
      step(0, p(at ? user.telegram_name ?? s.linked : s.steps[0][1]), at === 0 && acts(button(s.linkIt, "button small", () => { open("links"); linkTelegram(); }))),
      step(1, price("pro"), acts(away(s.subscribe, BOOSTY, at === 1 ? "button small" : "button small plain"))),
      step(2, p(s.steps[2][1]))));
    const life = name !== "lifetime" && part(s.life, price("lifetime"), make("ul", { className: "have" }, ...listed("lifetime")),
      make("p", { className: "hint" }, s.after + " Discord idankeni, Telegram ", away("@Kasdorp", "https://t.me/Kasdorp", ""), ", ", away("support@simpleinputs.app", "mailto:support@simpleinputs.app", "")),
      acts(away(s.buy, board("lifetime").querySelector("a").href, "button small plain")));
    return [now, how, yours, life];
  }

  // ---------- Laps ----------

  const own = () => laps?.filter((lap) => !lap.taken_down && !lap.withdrawn).sort((a, b) => a.track.localeCompare(b.track) || a.car.localeCompare(b.car) || a.game.localeCompare(b.game));
  async function load() {
    loading = true;
    const answer = await ask("GET", "me/laps");
    loading = false;
    if (answer.laps) { laps = answer.laps; draw(); }
  }

  function shared() {
    const s = say(), user = Account.user, mine = user.share_laps ? own() : null;
    const box = make("input", { type: "checkbox", name: "share", checked: user.share_laps, disabled: busy });
    box.onchange = () => run("share", () => ask("PATCH", "me", { share_laps: box.checked }), (answer) => { if (!answer.error) { laps = null; load(); } });
    const sharing = part(null, make("label", { className: "tick" }, box, make("span", { textContent: s.share })), p(s.shareHint), mine && p(mine.length ? s.shared(count(mine.length, s.laps)) : s.none, "now"), wrong("share"));
    if (!mine?.length) return [sharing];
    const key = (lap) => [lap.game, lap.track, lap.car].join("|");
    const rows = mine.flatMap((lap) => {
      const drop = button("", "bin", () => { asking = key(lap); trouble = null; focus = "ask"; draw(); }, busy);
      drop.ariaLabel = drop.title = s.drop; drop.dataset.key = "bin " + key(lap); drop.append(icon("M5 6.5h10M8 6.5V4.8h4v1.7M6.2 6.5l.7 9h6.2l.7-9"));
      const row = make("tr", {}, make("td", { textContent: lap.track }), make("td", { textContent: lap.car }), make("td", { textContent: lap.game === "iracing" ? "iRacing" : "LMU" }), make("td", { textContent: clock(lap.seconds) }), make("td", {}, drop));
      if (asking !== key(lap)) return [row];
      const query = new URLSearchParams({ game: lap.game, track: lap.track, car: lap.car });
      const no = button(s.cancel, "button small plain", () => { asking = null; focus = "bin " + key(lap); draw(); }, busy);
      no.dataset.key = "ask";
      const cell = make("td", { colSpan: 5 }, p(s.dropAsk), acts(button(s.dropYes, "button small red", () => run("lap", () => ask("DELETE", "me/laps?" + query), (answer) => {
        if (answer.error) { trouble = { place: "lap", text: s.dropFailed }; return; }
        asking = null; laps = laps.filter((other) => key(other) !== key(lap));
      }), busy), no), wrong("lap"));
      row.className = "asked";
      return [row, make("tr", { className: "ask" }, cell)];
    });
    return [sharing, part(null, make("table", {}, make("thead", {}, make("tr", {}, ...[s.track, s.car, s.game, s.time].map((text) => make("th", { scope: "col", textContent: text })), make("td"))), make("tbody", {}, ...rows)))];
  }

  // ---------- Telegram ----------

  function linkTelegram() {
    if (busy) return;
    // Opened by the press itself: a tab opened after the answer would be blocked as a pop-up.
    const there = window.open("", "_blank");
    if (there) there.opener = null;
    run("telegram", () => ask("POST", "me/telegram"), (answer) => {
      if (answer.error) { there?.close(); return; }
      linking = { url: answer.url, over: Date.now() + WAIT };
      if (there) there.location = answer.url;
    });
  }

  function links() {
    const s = say(), user = Account.user, pro = user.plan.name === "pro" && !user.plan.until;
    if (user.telegram_linked) {
      const state = pro ? s.found : user.plan.name === "free" ? s.notFound : null;
      if (asking === "unlink") {
        const no = button(s.cancel, "button small plain", () => { asking = null; draw(); }, busy);
        no.dataset.key = "ask";
        return [part("Telegram", make("p", { className: "big", textContent: user.telegram_name ?? s.linked }), p(pro ? s.unlinkPro : s.unlinkFree),
          acts(button(s.unlink, "button small red", () => run("telegram", () => ask("DELETE", "me/telegram"), (answer) => { if (!answer.error) asking = null; }), busy), no), wrong("telegram"))];
      }
      return [part("Telegram", make("p", { className: "big", textContent: user.telegram_name ?? s.linked }), state && p(state), acts(button(s.unlink, "button small plain", () => { asking = "unlink"; focus = "ask"; draw(); }, busy)), wrong("telegram"))];
    }
    if (!linking) return [part("Telegram", p(s.why), acts(button(s.linkIt, "button small", linkTelegram, busy)), wrong("telegram"))];
    return [part("Telegram", make("div", { className: "code" }, window.qr(linking.url), make("div", {}, make("b", { textContent: s.press }), p(s.scan, "hint by-camera"), p(s.itself),
      acts(away(s.open, linking.url), button(s.cancel, "button small plain", () => { linking = null; draw(); }, busy)))))];
  }

  // ---------- Security ----------

  const sendEmail = (to) => run("email", () => ask("POST", "me/email/code", { email: to, language: Account.lang }), (answer) => {
    if (answer.error) return;
    move = { step: "code", to, resend: Date.now() + RESEND * 1000 }; focus = "emailcode";
  });
  const changeEmail = (totp) => run("email", () => ask("PUT", "me/email", { email: move.to, code: move.code, language: Account.lang, ...(totp && { totp }) }), (answer) => {
    if (!answer.error) { move = null; return; }
    if (answer.error === "totp_needed") { move.step = "totp"; trouble = null; focus = "emailtotp"; return; }
    // The e-mail's code ran out under the authenticator's: back to where a new one is asked for.
    if (answer.error === "code_expired") move.step = "code";
    focus = move.step === "code" ? "emailcode" : "emailtotp";
  });
  const beginTwo = () => run("two", () => ask("POST", "me/2fa"), (answer) => {
    if (answer.error === "totp_on") { trouble = null; Account.refresh(); }
    if (answer.error) return;
    two = { step: "setup", secret: answer.secret, uri: answer.uri }; focus = "twofactor";
  });
  const confirmTwo = (code) => run("two", () => two.step === "setup" ? ask("PUT", "me/2fa", { code, language: Account.lang }) : ask("POST", "me/2fa/off", { code, language: Account.lang }), (answer) => {
    if (answer.error) { focus = "twofactor"; return; }
    two = answer.recovery_codes ? { step: "recovery", codes: answer.recovery_codes } : null;
  });

  function security() {
    const s = say(), user = Account.user;
    const cancel = (what) => button(s.cancel, "button small plain", what, busy);
    let email;
    if (!move) {
      const to = field("newemail", s.email, user.email, { type: "email", autocomplete: "email" }), box = to.querySelector("input"), go = submit(s.change, "button small plain");
      const same = () => { const text = box.value.trim(); go.disabled = busy || !text || text.toLowerCase() === user.email.toLowerCase(); };
      box.oninput = same; box.dataset.of = user.email;
      email = form(() => sendEmail(box.value.trim()), make("div", { className: "line" }, to, go), p(s.emailHint), wrong("email"));
    } else if (move.step === "code") {
      const left = Math.ceil((move.resend - Date.now()) / 1000), again = button(left > 0 ? s.againIn(left) : s.again, "button small plain resend", () => sendEmail(move.to), busy || left > 0);
      email = form((el) => { move.code = el.elements.emailcode.value; changeEmail(); }, digits("emailcode", s.code, (code) => { move.code = code; changeEmail(); }), p(s.sent(move.to)), wrong("email"), acts(again, cancel(() => { move = null; trouble = null; draw(); })));
    } else email = form((el) => changeEmail(el.elements.emailtotp.value), digits("emailtotp", s.totp, changeEmail, true), p(s.totpHint), wrong("email"), acts(cancel(() => { move = null; trouble = null; draw(); })));

    const stop = cancel(() => { two = null; trouble = null; draw(); }), title = [s.two, user.two_factor && !two && make("em", { textContent: s.twoOn })].filter(Boolean);
    const type = (recovery) => [digits("twofactor", s.totp, confirmTwo, recovery), recovery && p(s.totpHint), wrong("two")];
    let factor;
    if (!two) factor = [p(s.twoHint), acts(user.two_factor ? button(s.turnOff, "button small plain", () => { two = { step: "off" }; focus = "twofactor"; draw(); }, busy) : button(s.turnOn, "button small", beginTwo, busy)), wrong("two")];
    else if (two.step === "setup") factor = [make("div", { className: "code" }, window.qr(two.uri), make("div", {}, p(s.scanIt, "hint by-camera"), p(s.key, "hint by-camera"), make("p", { className: "by-hand" }, away(s.inApp, two.uri, "button small plain")), p(s.byHand, "hint by-hand"), make("p", { className: "secret", textContent: two.secret.match(/.{1,4}/g).join(" ") }), acts(copier(two.secret, s.copyKey)))),
      form((el) => confirmTwo(el.elements.twofactor.value), ...type(false), acts(submit(s.confirm), stop))];
    else if (two.step === "off") factor = [form((el) => confirmTwo(el.elements.twofactor.value), ...type(true), acts(submit(s.turnOff, "button small red"), stop))];
    else factor = [p(s.recovery, "now"), make("ul", { className: "codes" }, ...two.codes.map((code) => make("li", { textContent: code }))), acts(button(s.saved, "button small", () => { two = null; draw(); }, busy), copier(two.codes.join("\n"), s.copy))];
    return [part(null, email), part(title, ...factor)];
  }

  // ---------- Drawing ----------

  const NS = "http://www.w3.org/2000/svg";
  function icon(d) {
    const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", "0 0 20 20"); svg.setAttribute("class", "icon"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", d);
    svg.append(path);
    return svg;
  }
  const ICONS = [
    "M10 9.6a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6zM3.6 17c.3-3 2.9-4.6 6.4-4.6s6.1 1.6 6.4 4.6",
    "M2.8 5h14.4v10H2.8zM2.8 8.4h14.4M5.6 12h3.2",
    "M10 17a6.2 6.2 0 1 0 0-12.4A6.2 6.2 0 0 0 10 17zM8 2.4h4M10 7.6v3.4l2.2 1.4",
    "M8.4 11.6l3.2-3.2M9 6.4l1.8-1.8a3.2 3.2 0 0 1 4.6 4.6L13.6 11M11 13.6l-1.8 1.8a3.2 3.2 0 0 1-4.6-4.6L6.4 9",
    "M10 2.8l6 2.2v4.6c0 3.6-2.5 6.3-6 7.6-3.5-1.3-6-4-6-7.6V5z",
  ];
  const PAGES = { profile, membership, laps: shared, links, security };
  const named = (el) => el && page.contains(el) ? el.dataset.key || el.name || el.textContent : null;

  function draw() {
    if (!shown) return;
    if (!Account.user) { page.replaceChildren(); return; }
    const s = say(), boxes = new Map([...page.querySelectorAll("input:not([type=checkbox])")].map((el) => [el.name, el])), had = focus ?? named(document.activeElement), at = page.dataset.tab, along = page.querySelector(".tabs")?.scrollLeft ?? 0;
    const exit = button("", "out", signOut);
    exit.append(icon("M8 3.2H3.8v13.6H8M12.4 6.6l3.6 3.4-3.6 3.4M16 10H7.6"), make("span", { textContent: s.out }));
    const menu = make("nav", { className: "tabs", ariaLabel: s.account }, ...TABS.map((name, i) => {
      const el = make("a", { href: address(name), onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(name); } }, icon(ICONS[i]), make("span", { textContent: s.tabs[i] }));
      if (name === tab) el.setAttribute("aria-current", "page");
      return el;
    }), exit);
    page.replaceChildren(menu, make("div", { className: "sheets" }, make("h2", { textContent: s.tabs[TABS.indexOf(tab)] }), ...PAGES[tab]().filter(Boolean)));
    page.dataset.tab = tab;
    // On a phone the tabs are a row that runs off the screen: the open one is brought into it.
    menu.scrollLeft = along;
    if (at !== tab) menu.scrollLeft = menu.querySelector("[aria-current]").offsetLeft - (menu.clientWidth - menu.querySelector("[aria-current]").offsetWidth) / 2;
    // Drawn again, a box keeps what was typed into it, unless what it stands for has changed.
    for (const el of page.querySelectorAll("input:not([type=checkbox])")) {
      const old = at === tab && boxes.get(el.name);
      el.disabled = busy;
      if (old && old.dataset.of === el.dataset.of) el.value = old.value;
      el.oninput && el.dataset.of !== undefined && el.oninput({ target: el });
    }
    if (!had) return;
    const to = [...page.querySelectorAll("a, button, input")].find((el) => named(el) === had);
    if (to && !to.disabled) { to.focus({ preventScroll: true }); if (focus && to.select && to.value) to.select(); focus = null; } else focus = busy || focus ? had : null;
  }

  async function signOut() {
    if (busy) return;
    busy = true; draw();
    const answer = await ask("POST", "logout");
    busy = false;
    if (answer.error && answer.error !== "unauthorized") { draw(); return; }
    history.replaceState(null, "", bare());
    Account.become(null);
  }

  // ---------- Time and the outside ----------

  setInterval(() => {
    if (!shown || !Account.user) return;
    const again = page.querySelector(".resend");
    if (again && move && !busy) { const left = Math.ceil((move.resend - Date.now()) / 1000); again.disabled = left > 0; again.textContent = left > 0 ? say().againIn(left) : say().again; }
    if (linking && Date.now() > linking.over) { linking = null; draw(); }
  }, 500);
  setInterval(() => { if (shown && linking && !busy && document.visibilityState === "visible") Account.refresh(); }, 4000);
  // Back from Boosty or Telegram: what was done there shows.
  document.addEventListener("visibilitychange", () => { if (shown && Account.user && !busy && document.visibilityState === "visible") Account.refresh(); });

  for (const what of ["popstate", "hashchange"]) addEventListener(what, route);
  // The way in was closed without going in: the address is the page's again.
  Account.box.addEventListener("close", () => { if (!Account.user && asked()) { history.replaceState(null, "", bare()); route(); } });
  Account.changed = () => { if (Account.user?.telegram_linked) linking = null; route(); };
  Account.open = open;
  Account.leave = leave;

  if (answered) route();
  else {
    route();
    Account.refresh().then((answer) => {
      answered = true;
      if (answer.error === "offline" && asked()) { const to = asked(); route(); Account.enter(to, "offline"); } else if (!answer.user) route();
    });
  }
})();
