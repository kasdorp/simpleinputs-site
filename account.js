// The driver's account: signing in with a code sent to the e-mail, as in the
// program. The sign-in itself is a cookie no script can read; what is kept here
// only says there is one, so that the server is not asked about everybody who
// opens the page. What the account holds is shown by profile.js.
(() => {
  "use strict";

  const here = location.hostname, API = here === "localhost" || here === "127.0.0.1" ? `http://${here}:8091` : "https://api.simpleinputs.app";
  const RESEND = 30, PATIENCE = 12000;
  const $ = (q, from = document) => from.querySelector(q);

  const SAY = {
    ru: {
      enter: "Войти", account: "Аккаунт", close: "Закрыть", email: "Почта", get: "Получить код",
      hint: "Пришлём код для входа. Пароль не нужен, новый аккаунт создаётся так же.", privacy: "Конфиденциальность",
      code: "Код из письма", sent: (to) => `Отправлен на ${to}. Действует 10 минут. Если письма нет, загляните в спам.`,
      again: "Отправить ещё раз", againIn: (s) => `Отправить ещё раз через ${s} с`, other: "Другая почта",
      nickname: "Придумайте ник", nicknameHint: "От 3 до 24 символов: буквы, цифры, пробелы, точки, дефисы и подчёркивания. Его увидят другие пилоты.", create: "Создать аккаунт",
      sending: "Отправляем…", checking: "Проверяем…",
      totp: "Код из Google Authenticator", totpHint: "Телефона нет под рукой? Введите один из резервных кодов.",
      problems: {
        bad_email: "Это не похоже на адрес почты.", bad_nickname: "В нике от 3 до 24 символов: буквы, цифры, пробелы, точки, дефисы и подчёркивания.", nickname_taken: "Этот ник занят.", email_taken: "Аккаунт с этой почтой уже есть.",
        wrong_code: "Неверный код.", code_expired: "Этот код больше не действует. Запросите новый.", wrong_totp: "Код не подошёл. Дождитесь следующего в приложении и попробуйте ещё раз.",
        mail_failed: "Не удалось отправить письмо. Попробуйте позже.", disabled: "Этот аккаунт отключён. Напишите создателю SimpleInputs.", rate_limited: "Слишком много попыток. Подождите несколько минут и попробуйте снова.",
        bad_image: "Не удалось прочитать картинку. Подходят PNG, JPG, WebP, GIF и BMP.", too_large: "Картинка больше 5 МБ.",
        slow: "Сервер не ответил вовремя. Попробуйте ещё раз или другую сеть.",
        maybe_sent: "Сервер не ответил, но письмо могло уйти. Проверьте почту и спам: если код пришёл, введите его.",
        unauthorized: "Вы вышли из аккаунта. Войдите снова.", telegram_off: "Сейчас привязать Telegram не получится. Попробуйте позже.", offline: "Сервер не отвечает. Проверьте подключение и попробуйте позже.",
        other: "Что-то пошло не так. Попробуйте позже.",
      },
    },
    en: {
      enter: "Sign in", account: "Account", close: "Close", email: "E-mail", get: "Get a code",
      hint: "We will send you a code to sign in. No password needed, and a new account is made the same way.", privacy: "Privacy",
      code: "The code from the e-mail", sent: (to) => `Sent to ${to}. It works for 10 minutes. If it is not there, look in the spam folder.`,
      again: "Send again", againIn: (s) => `Send again in ${s} s`, other: "Another e-mail",
      nickname: "Choose a nickname", nicknameHint: "3 to 24 characters: letters, digits, spaces, dots, dashes and underscores. Other drivers will see it.", create: "Create the account",
      sending: "Sending…", checking: "Checking…",
      totp: "The code from Google Authenticator", totpHint: "No phone at hand? Enter one of your recovery codes.",
      problems: {
        bad_email: "That does not look like an e-mail address.", bad_nickname: "A nickname has 3 to 24 characters: letters, digits, spaces, dots, dashes and underscores.", nickname_taken: "This nickname is taken.", email_taken: "There is already an account with this e-mail.",
        wrong_code: "The code is wrong.", code_expired: "This code no longer works. Ask for a new one.", wrong_totp: "The code did not fit. Wait for the next one in the app and try again.",
        mail_failed: "The e-mail could not be sent. Try again later.", disabled: "This account is switched off. Write to the creator of SimpleInputs.", rate_limited: "Too many tries. Wait a few minutes and try again.",
        bad_image: "That picture cannot be read. PNG, JPG, WebP, GIF and BMP work.", too_large: "The picture is over 5 MB.",
        slow: "The server did not answer in time. Try again or use another network.",
        maybe_sent: "The server did not answer, but the e-mail may have gone. Check your mail and spam: if the code has come, enter it.",
        unauthorized: "You were signed out. Sign in again.", telegram_off: "Telegram cannot be linked right now. Try again later.", offline: "The server is not answering. Check the connection and try again later.",
        other: "Something went wrong. Try again later.",
      },
    },
  };

  const box = $("#account"), enter = $("#enter");
  let lang = "en", user = null, step = "email", busy = false, problem = null;
  let email = "", code = "", resend = 0, wanted;
  const say = () => SAY[lang];

  /**
   * The answer, or { error } with the server's word for what is wrong. Some
   * networks let a request out and hold the answer back for good, so the wait
   * has an end. A picture on its way may take as long as it needs.
   */
  async function ask(method, path, body) {
    const wait = new AbortController(), end = body instanceof Blob ? 0 : setTimeout(() => wait.abort(), PATIENCE);
    try {
      const response = await fetch(API + "/api/v1/" + path, {
        method, credentials: "include", cache: "no-store", signal: wait.signal,
        ...(body && (body instanceof Blob ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })),
      });
      const said = response.status === 204 ? {} : await response.json();
      return response.ok ? said : { error: said.error ?? "other" };
    } catch { return { error: wait.signal.aborted ? "slow" : "offline" }; } finally { clearTimeout(end); }
  }

  function mark(on) {
    try { on ? localStorage.setItem("signed", 1) : localStorage.removeItem("signed"); } catch { /* a private window keeps nothing */ }
  }
  const marked = () => { try { return localStorage.getItem("signed") === "1"; } catch { return false; } };

  function become(who) {
    user = who;
    mark(!!who);
    if (!who) step = "email";
    show();
    window.Account.changed?.();
  }

  // ---------- What is asked of the server ----------

  async function run(request, then) {
    if (busy) return;
    busy = true; problem = null;
    fill();
    const answer = await request();
    busy = false;
    if (answer.error) problem = answer.error;
    then(answer);
    fill();
  }

  const sendCode = (to) => run(() => ask("POST", "code", { email: to, language: lang }), (answer) => {
    if (answer.error === "slow") problem = "maybe_sent";
    else if (answer.error) return;
    email = to; code = ""; step = "code"; resend = Date.now() + RESEND * 1000;
  });

  const signIn = (more = {}) => run(() => ask("POST", "signin", { email, code, web: true, ...more }), (answer) => {
    if (!answer.error) { code = ""; box.close(); become(answer.user); window.Account.open(wanted); return; }
    const next = { nickname_needed: "nickname", totp_needed: "totp" }[answer.error];
    if (next) { step = next; problem = null; }
    // A code that ran out meanwhile is asked for again where codes are.
    else if (["code_expired", "wrong_code"].includes(answer.error)) { step = "code"; code = ""; }
  });

  /** What happened elsewhere, a subscription or a link in Telegram above all. */
  async function refresh() {
    const answer = await ask("GET", "me");
    if (answer.user) become(answer.user);
    else if (answer.error === "unauthorized") become(null);
    return answer;
  }

  // ---------- The window ----------

  const make = (tag, props = {}, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside.filter((part) => part || part === 0)); return el; };
  const button = (text, cls, onclick, disabled = busy) => make("button", { type: "button", className: cls, textContent: text, onclick, disabled });
  const field = (name, label, value, props) => make("label", {}, make("span", { textContent: label }), make("input", { name, value, required: true, spellcheck: false, ...props }));
  const explain = (word) => say().problems[word] ?? say().problems.other;
  const trouble = () => make("p", { className: "problem", textContent: problem ? explain(problem) : "" });

  function steps() {
    const s = say();
    const form = (submit, does, ...inside) => {
      const el = make("form", { noValidate: true, onsubmit: (e) => { e.preventDefault(); if (!busy) does(new FormData(el)); } }, ...inside, trouble(), make("button", { className: "button wide", textContent: !busy ? submit : step === "email" ? s.sending : s.checking, disabled: busy }));
      return el;
    };
    if (step === "email") return [form(s.get, (d) => sendCode(d.get("email").trim()),
      field("email", s.email, email, { type: "email", autocomplete: "email" }),
      make("p", { className: "hint" }, s.hint + " ", make("a", { href: "https://api.simpleinputs.app/privacy", target: "_blank", rel: "noopener", textContent: s.privacy })))];
    const back = button(s.other, "quiet", () => { step = "email"; problem = null; fill(); });
    if (step === "code") {
      const digits = { inputMode: "numeric", autocomplete: "one-time-code", maxLength: 7, className: "digits" };
      const el = field("code", s.code, code, digits), left = Math.ceil((resend - Date.now()) / 1000);
      // The sixth digit signs in by itself.
      $("input", el).oninput = (e) => { if (!busy && /^\s*\d{3}\s?\d{3}\s*$/.test(e.target.value)) { code = e.target.value; signIn(); } };
      return [form(s.enter, (d) => { code = d.get("code"); signIn(); }, el, problem !== "maybe_sent" && make("p", { className: "hint", textContent: s.sent(email) })),
        make("p", { className: "ways" }, button(left > 0 ? s.againIn(left) : s.again, "quiet resend", () => sendCode(email), busy || left > 0), back)];
    }
    if (step === "nickname") return [form(s.create, (d) => signIn({ nickname: d.get("nickname").trim() }),
      field("nickname", s.nickname, "", { autocomplete: "nickname", maxLength: 24 }), make("p", { className: "hint", textContent: s.nicknameHint })), make("p", { className: "ways" }, back)];
    return [form(s.enter, (d) => signIn({ totp: d.get("totp") }),
      field("totp", s.totp, "", { autocomplete: "one-time-code", maxLength: 12, className: "digits" }), make("p", { className: "hint", textContent: s.totpHint })), make("p", { className: "ways" }, back)];
  }

  const face = () => user.avatar_url
    ? make("img", { className: "face", alt: "", src: API + user.avatar_url })
    : make("span", { className: "face", textContent: user.nickname[0].toUpperCase(), ariaHidden: "true" });

  function fill() {
    if (!box.open) return;
    const s = say(), was = document.activeElement?.name, typed = box.querySelector("input")?.value, stood = box.dataset.step;
    const title = step === "email" ? s.enter : s.account, now = step;
    box.dataset.step = now;
    box.setAttribute("aria-label", title);
    box.replaceChildren(
      make("header", {}, make("b", { textContent: title }), make("button", { type: "button", className: "close", ariaLabel: s.close, onclick: () => box.close() })),
      ...steps());
    const input = $("input", box);
    // The same step drawn again keeps what was typed; a wrong code is picked out, to be typed over.
    if (input && stood === now && typed) input.value = typed;
    if (input) { input.disabled = busy; if (!busy && (stood !== now || was || problem)) { input.focus(); if (problem) input.select(); } }
  }
  setInterval(() => {
    const again = $(".resend", box);
    if (!again || busy) return;
    const left = Math.ceil((resend - Date.now()) / 1000);
    again.disabled = left > 0;
    again.textContent = left > 0 ? say().againIn(left) : say().again;
  }, 500);

  /** The way in; "to" is the part of the account the driver was going to. */
  function open(to, why = null) {
    wanted = to; problem = why;
    delete box.dataset.step;
    if (!box.open) box.showModal();
    fill();
  }

  const nobody = enter.querySelector("svg");
  /** The button in the bar: the way in, or who is in. */
  function show() {
    enter.classList.toggle("in", !!user);
    enter.replaceChildren(user ? face() : nobody, make("span", { textContent: user ? user.nickname : say().enter }));
    enter.setAttribute("aria-label", user ? `${say().account}: ${user.nickname}` : say().enter);
    fill();
  }

  const go = (to) => user ? window.Account.open(to) : open(to);
  enter.addEventListener("click", () => user && window.Account.shown ? window.Account.leave() : go());
  for (const el of document.querySelectorAll("[data-account]")) el.addEventListener("click", () => go(el.dataset.account));
  box.addEventListener("pointerdown", (e) => { if (e.target === box) box.close(); });

  window.Account = {
    say(to) { lang = to; show(); this.changed?.(); },
    get user() { return user; }, get lang() { return lang; }, get marked() { return marked(); },
    ask, become, refresh, enter: open, box, API, RESEND, tools: { make, button, field, face, explain },
  };
})();
