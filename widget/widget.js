// Gastos del mes: lo que queda del presupuesto del ciclo y apuntar gastos con un toque.
// Widget para la pantalla de inicio del iPhone (widgets de la app de Claude).
// Lee los pagos de Apple Pay que guarda el Apps Script en tu hoja de Google.

// ---- CONFIGURA AQUÍ ----
const SHEET = "https://script.google.com/macros/s/TU_ID_DE_IMPLEMENTACION/exec"; // la URL /exec de tu Apps Script
const TOKEN = "";        // la misma clave que CONFIG.TOKEN del script (déjalo vacío si no usas)
const CUR = "EUR";       // moneda que se muestra
const PAYDAY = 1;        // día del mes en que empieza tu ciclo (igual que CONFIG.DIA_COBRO)
// Mismas categorías y en el mismo orden que CONFIG.PRESUPUESTO del script. "s" = nombre corto opcional.
const CATS = [
  { n: "Super", b: 400 }, { n: "Restaurantes", s: "Rest.", b: 200 }, { n: "Transporte", s: "Transp", b: 120 },
  { n: "Ropa", b: 100 }, { n: "Ocio", b: 150 }, { n: "Otros", b: 150 }, { n: "Fijos", b: 900 },
];
// ------------------------

const TOTAL = CATS.reduce((t, c) => t + c.b, 0);
const STEPS = [10, 50, 100];

const P = (light, dark) => ({ light, dark });
const GROUND = P("#FFFFFF", "#161412"), INK = P("#1C1A18", "#F4F1EE"), GRAY = P("#1C1A18B3", "#F4F1EEB3"), MUTED = P("#1C1A189E", "#F4F1EE8C");
const ORANGE = P("#C2410C", "#FF8A3D"), HOT = P("#B42318", "#FF6B5E"), TRACK = { color: INK, opacity: 0.12 };
const FIJOS = CATS.findIndex(c => c.n === "Fijos"), WEEK_B = Math.round((TOTAL - (CATS[FIJOS]?.b || 0)) * 7 / 30.4);   // presupuesto semanal de gasto variable (sin fijos)

const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fmt = n => { const s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "."); return (n < 0 ? "−" : "") + s; };
const sayD = day => { const p = partsOf(day); return p.n + " " + MES[p.month - 1]; };

function cycle(ctx) {
  const today = dayOf(ctx.now, ctx.timeZone), p = partsOf(today);
  const start = p.n >= PAYDAY ? dayAt(p.year, p.month, PAYDAY) : dayAt(p.year, p.month - 1, PAYDAY);
  const sp = partsOf(start), end = dayAt(sp.year, sp.month + 1, PAYDAY - 1);
  const log = (ctx.state.log || []).concat(ctx.state.auto || []).filter(e => e.d >= start && e.d <= end);
  const spent = log.reduce((t, e) => t + e.a, 0), by = CATS.map((_, i) => log.filter(e => e.c === i).reduce((t, e) => t + e.a, 0));
  const days = end - start + 1, left = TOTAL - spent, remain = end - today + 1;
  const pace = (today - start + 1) / days, monday = today - (partsOf(today).weekday + 6) % 7;
  const week = (ctx.state.log || []).concat(ctx.state.auto || []).filter(e => e.d >= monday && e.d <= today && e.c !== FIJOS).reduce((t, e) => t + e.a, 0);
  const varSpent = spent - (by[FIJOS] || 0), fast = varSpent > (TOTAL - (CATS[FIJOS]?.b || 0)) * pace * 1.1 && varSpent > 0;
  return { today, start, end, log, spent, by, days, left, remain, perDay: left > 0 ? left / remain : 0, pace, week, weekOver: week > WEEK_B, fast };
}
// La alerta que manda: mes pasado, semana pasada, o ritmo del mes por encima.
const alertOf = c => c.left < 0 ? "Mes pasado" : c.weekOver ? "Semana +" + fmt(c.week - WEEK_B) : c.fast ? "Vas rápido" : "";

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 15, o = {}) => t(s, font, "regular", { color: GRAY, ...o });

const warn = (s, o = {}) => HStack({ spacing: 4, ...o }, Icon("warning", { font: 15, style: "fill", color: HOT }), t(s, 15, "semibold", { color: HOT, privacy: true, minScale: 0.8 }));
const hero = (c, font = 28) => VStack({ align: "leading", spacing: 2, ...LEFT },
  alertOf(c) ? warn(alertOf(c)) : Text("Te quedan", { font: 15, color: GRAY, lineLimit: 1 }),
  t((c.left < 0 ? "−" : "") + fmt(Math.abs(c.left)) + " " + CUR, font, "bold", { color: c.left >= 0 ? ORANGE : HOT, contentTransition: "numericText", accentable: true, privacy: true, minScale: 0.8 }));
const weekBlock = c => VStack({ align: "trailing", spacing: 2, fixedSize: true },
  Text("Esta semana", { font: 15, color: GRAY }),
  t(fmt(c.week) + " / " + fmt(WEEK_B), 20, "bold", { color: c.weekOver ? HOT : ORANGE, privacy: true, monospacedDigit: true }));

// El depósito: lo gastado llena la barra; la raya marca dónde deberías ir hoy.
function tank(c, w, h) {
  const used = Math.min(c.spent / TOTAL, 1), mark = Math.min(c.pace, 1);
  return ZStack({ align: "leading", width: w, height: h + 8 },
    Capsule({ fill: TRACK, width: w, height: h }),
    Capsule({ fill: c.spent > TOTAL ? HOT : ORANGE, width: Math.max(h, used * w), height: h, opacity: c.spent ? 1 : 0, privacy: true }),
    Capsule({ fill: HOT, width: 3, height: h + 8, offset: { x: Math.min(w - 3, mark * w - 1.5) } }));
}

const catOf = ctx => CATS[ctx.state.cat ?? 0];
const chip = (ctx, w) => Button({ action: "next" }, t(catOf(ctx).s || catOf(ctx).n, 15, "semibold", { minScale: 0.8, width: w, height: 36, border: { color: { color: INK, opacity: 0.35 }, width: 1 }, cornerRadius: 10, label: "Categoría " + catOf(ctx).n + ", cambiar" }));
const addBtn = (a, word) => Button({ action: "add", args: { a } }, t("+" + a + (word ? " " + word : ""), word ? 13 : 15, "semibold", { color: GROUND, background: ORANGE, maxWidth: "infinity", height: 36, cornerRadius: 10, label: "Añadir " + a + " " + CUR + (word ? " a " + word : "") }));
const undo = (ctx, w = 36) => Button({ action: "undo", hidden: !(ctx.state.log || []).length }, Icon("arrow-bend-up-left", { label: "Deshacer", font: 17, weight: "semibold", color: INK, width: w, height: 36, border: { color: { color: INK, opacity: 0.35 }, width: 1 }, cornerRadius: 10 }));

function row(c, i, h) {
  const v = c.by[i], b = CATS[i].b, over = v > b, w = 84;
  return HStack({ spacing: 10, height: h, maxWidth: "infinity" },
    t(CATS[i].n, 15, "semibold", LEFT),
    ZStack({ align: "leading", width: w, height: 6 }, Capsule({ fill: TRACK, height: 6, width: w }),
      Capsule({ fill: over ? HOT : ORANGE, height: 6, width: Math.max(6, Math.min(v / b, 1) * w), opacity: v ? 1 : 0, privacy: true })),
    t(fmt(v) + " / " + fmt(b), 15, over ? "semibold" : "regular", { color: over ? HOT : ORANGE, monospacedDigit: true, privacy: true, width: 96, frameAlign: "trailing", textAlign: "trailing" }));
}

widget = {
  layout: 2,
  initialState: { log: [], cat: 0, auto: null },
  refreshMinutes: 30,
  timeline(ctx) { return midnights(ctx.now); },
  async load(ctx) {
    const r = await fetch(TOKEN ? SHEET + "?token=" + encodeURIComponent(TOKEN) : SHEET);
    if (!r.ok) throw new Error("HTTP " + r.status + " for hoja de gastos: " + (await r.text()).slice(0, 200));
    const j = await r.json();
    if (!j || !Array.isArray(j.items)) throw new Error("hoja de gastos: respuesta sin items");
    ctx.state.auto = j.items.slice(-400).map(x => ({ d: dayOf(String(x.d), ctx.timeZone), c: Math.min(CATS.length - 1, Math.max(0, x.c | 0)), a: +x.a || 0 })).filter(x => x.a > 0 && !isNaN(x.d));
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    add(ctx, args) {
      const d = dayOf(ctx.now, ctx.timeZone);
      const log = (ctx.state.log || []).filter(e => e.d >= d - 70);
      log.push({ d, c: ctx.state.cat ?? 0, a: +args?.a || 0 });
      ctx.state.log = log;
    },
    undo(ctx) { if ((ctx.state.log || []).length) ctx.state.log = ctx.state.log.slice(0, -1); },
    next(ctx) { ctx.state.cat = ((ctx.state.cat ?? 0) + 1) % CATS.length; },
  },
  leftOut: { small: ["next", "refresh"] },
  render(ctx) {
    const c = cycle(ctx), f = ctx.family, gap = Spacer({ minLength: 8 });
    const refresh = Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Actualizar", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "topTrailing" }));
    const perDay = VStack({ align: "trailing", spacing: 2, fixedSize: true },
      Text("Al día", { font: 15, color: GRAY }), t(fmt(c.perDay) + " " + CUR, 20, "bold", { color: ORANGE, privacy: true }));
    const side = HStack({ align: "top", spacing: 4 }, f === "medium" ? weekBlock(c) : perDay, refresh);
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: INK, color: INK, lineGap: 3, design: "rounded", padding: 4, ...FULL };
    if (f === "small") {
      return VStack({ ...root, align: "leading", spacing: 0 }, hero(c, 28), Spacer({ minLength: 6 }), tank(c, 122, 10), Spacer({ minLength: 6 }),
        HStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } }, addBtn(10, catOf(ctx).s || catOf(ctx).n), undo(ctx, 32)));
    }
    if (f === "medium") {
      return VStack({ ...root, align: "leading", spacing: 0 }, HStack({ align: "top", spacing: 8 }, hero(c, 28), side), Spacer({ minLength: 6 }),
        tank(c, 302, 10), Spacer({ minLength: 6 }), HStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } }, chip(ctx, 84), STEPS.map(a => addBtn(a)), undo(ctx)));
    }
    const big = f === "extraLarge", top = VStack({ align: "leading", spacing: 0 },
      HStack({ align: "top", spacing: 8 }, hero(c, 34), side), Spacer({ minLength: 8 }), tank(c, 302, 12), Spacer({ minLength: 12 }),
      HStack({ spacing: 8, margin: { horizontal: -4 } }, chip(ctx, 88), STEPS.map(a => addBtn(a)), undo(ctx)));
    const rowH = big ? 37 : 33;
    return VStack({ ...root, align: "leading", spacing: 0 }, top, Spacer({ minLength: 12 }),
      List({ id: "cats", spacing: 2 }, Header({ height: 32 }, t(c.weekOver ? "Semana: te pasas " + fmt(c.week - WEEK_B) : "Semana: " + fmt(c.week) + " de " + fmt(WEEK_B) + " " + CUR, 17, "semibold", { ...LEFT, minScale: 0.8, color: c.weekOver ? HOT : INK, privacy: true })), CATS.map((_, i) => row(c, i, rowH))));
  },
  lockScreen: {
    circular: ctx => { const c = cycle(ctx); return Gauge({ value: Math.max(0, c.left), min: 0, max: TOTAL, valueLabel: c.left >= 0 ? (c.left >= 1000 ? (c.left / 1000).toFixed(1) + "k" : fmt(c.left)) : "0", label: CUR, style: "circularCapacity", privacy: true }); },
    rectangular: ctx => { const c = cycle(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("Gastos del ciclo", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text((c.left >= 0 ? "Quedan " : "Pasado ") + fmt(Math.abs(c.left)) + " " + CUR, { font: 15, lineLimit: 1, minScale: 0.6, privacy: true }),
      Text(alertOf(c) || fmt(c.perDay) + " " + CUR + " al día", { font: 15, lineLimit: 1, minScale: 0.6, color: "secondary", privacy: true })); },
    inline: ctx => { const c = cycle(ctx); return Text((c.left >= 0 ? "Quedan " : "Pasado ") + fmt(Math.abs(c.left)) + " " + CUR, { lineLimit: 1, minScale: 0.6, privacy: true }); },
  },
};
