// Gastos automáticos con Apple Pay
// --------------------------------
// Recibe cada pago desde un atajo del iPhone (automatización "Transacción"),
// lo guarda en una hoja de Google, lo categoriza y devuelve un aviso para
// mostrar como notificación. También envía resúmenes por email y sirve los
// datos al widget.
//
// Pega este archivo en script.google.com (proyecto nuevo) y despliégalo como
// aplicación web. Todo lo que tienes que tocar está en CONFIG.

const CONFIG = {
  HOJA: 'Gastos Apple Pay',      // nombre de la hoja que se crea en tu Drive
  MONEDA: 'EUR',                 // solo se usa en los textos
  ZONA: 'Europe/Madrid',         // tu zona horaria (formato IANA)
  DIA_COBRO: 1,                  // día del mes en que empieza tu ciclo (p. ej. 25 si cobras el 25)
  DIAS_QUE_DEVUELVE: 70,         // cuántos días de gastos le da al widget
  TOKEN: '',                     // opcional: si pones una clave, el atajo y el widget tienen que enviarla

  // Presupuesto mensual por categoría (valores de ejemplo, pon los tuyos).
  // El orden importa: tiene que ser el mismo que en el widget.
  PRESUPUESTO: { Super: 400, Restaurantes: 200, Transporte: 120, Ropa: 100, Ocio: 150, Otros: 150, Fijos: 900 },

  // Comercio -> categoría. Se busca el texto en minúsculas dentro del nombre del comercio.
  // La primera regla que encaja gana. Si no encaja ninguna, va a "Otros"
  // y puedes cambiarla a mano en la columna Categoría de la hoja.
  REGLAS: [
    ['Super', ['mercadona', 'carrefour', 'lidl', 'aldi', 'alcampo', 'eroski', 'supermerc', 'market']],
    ['Transporte', ['uber', 'cabify', 'bolt', 'renfe', 'metro', 'bus', 'repsol', 'cepsa', 'shell', 'parking']],
    ['Restaurantes', ['starbucks', 'cafe', 'coffee', 'restaurant', 'bar ', 'mcdonald', 'burger', 'pizza', 'glovo', 'just eat', 'deliveroo']],
    ['Ropa', ['zara', 'h&m', 'nike', 'adidas', 'uniqlo', 'mango', 'pull&bear', 'bershka', 'decathlon']],
    ['Ocio', ['cine', 'cinema', 'spotify', 'netflix', 'ticket', 'steam', 'playstation']],
  ],
};

const CATEGORIAS = Object.keys(CONFIG.PRESUPUESTO);
const TOTAL = Object.values(CONFIG.PRESUPUESTO).reduce((a, b) => a + b, 0);
const FIJOS = CONFIG.PRESUPUESTO.Fijos || 0;
const SEMANAL = Math.round((TOTAL - FIJOS) * 7 / 30.4); // gasto variable por semana, sin fijos
const M = CONFIG.MONEDA;

function hoja_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  const ss = SpreadsheetApp.create(CONFIG.HOJA);
  const sh = ss.getSheets()[0];
  sh.appendRow(['Registrado', 'Fecha', 'Comercio', 'Importe', 'Categoría', 'Tarjeta']);
  sh.setFrozenRows(1);
  props.setProperty('SHEET_ID', ss.getId());
  return sh;
}

function categoria_(comercio) {
  const m = String(comercio || '').toLowerCase();
  for (const [cat, palabras] of CONFIG.REGLAS) if (palabras.some(p => m.includes(p))) return cat;
  return 'Otros';
}

// "EUR 37.50", "37,50 €", "1.234,00" -> 37.5 / 1234
function importe_(texto) {
  if (typeof texto === 'number') return texto;
  let s = String(texto || '').replace(/[^\d.,]/g, '');
  if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return Math.round(parseFloat(s) * 100) / 100;
}

const dia_ = d => Utilities.formatDate(d, CONFIG.ZONA, 'yyyy-MM-dd');
const hoy_ = () => dia_(new Date());
const fmt_ = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const tokenOk_ = t => !CONFIG.TOKEN || t === CONFIG.TOKEN;

// El atajo manda: {"importe": "...", "comercio": "...", "tarjeta": "...", "token": "..."}
// Siempre responde JSON con "aviso", aunque algo falle, para que el atajo no dé error.
function doPost(e) {
  let datos = {};
  try { datos = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, aviso: 'Gasto no guardado: datos ilegibles.' }); }
  if (!tokenOk_(datos.token)) return json_({ ok: false, aviso: 'Gasto no guardado: token incorrecto.' });
  const a = importe_(datos.importe);
  if (!(a > 0)) return json_({ ok: false, aviso: 'Gasto no guardado: importe "' + String(datos.importe).slice(0, 30) + '" no válido.' });
  const cat = categoria_(datos.comercio), lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);   // dos pagos seguidos no se pisan al escribir
    hoja_().appendRow([new Date(), hoy_(), String(datos.comercio || ''), a, cat, String(datos.tarjeta || '')]);
  } catch (err) {
    return json_({ ok: false, aviso: 'Gasto de ' + fmt_(a) + ' ' + M + ' no guardado, apúntalo a mano.' });
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
  let aviso = fmt_(a) + ' ' + M + ' en ' + cat + '.';
  try { aviso = aviso_(cat, a); } catch (err) {}
  return json_({ ok: true, aviso });
}

// ---- Alertas ligadas al presupuesto ----

function filas_() {
  return hoja_().getDataRange().getValues().slice(1).map(f => ({
    d: f[1] instanceof Date ? dia_(f[1]) : String(f[1]), a: Number(f[3]) || 0, c: String(f[4]).trim() || 'Otros',
  })).filter(x => x.a > 0);
}

function ciclo_(hoy) {
  const h = new Date(hoy + 'T12:00:00'), y = h.getFullYear(), m = h.getMonth(), D = CONFIG.DIA_COBRO;
  const ini = h.getDate() >= D ? new Date(y, m, D) : new Date(y, m - 1, D);
  const fin = new Date(ini.getFullYear(), ini.getMonth() + 1, D - 1);
  return { ini: dia_(ini), fin: dia_(fin), dias: Math.round((fin - ini) / 864e5) + 1, hechos: Math.round((h - ini) / 864e5) + 1 };
}

function lunes_(hoy) {
  const h = new Date(hoy + 'T12:00:00');
  h.setDate(h.getDate() - (h.getDay() + 6) % 7);
  return dia_(h);
}

function estado_(hoy) {
  const c = ciclo_(hoy), l = lunes_(hoy), filas = filas_();
  const mes = filas.filter(x => x.d >= c.ini && x.d <= c.fin), semana = filas.filter(x => x.d >= l && x.d <= hoy && x.c !== 'Fijos');
  const suma = xs => xs.reduce((t, x) => t + x.a, 0), porCat = {};
  mes.forEach(x => porCat[x.c] = (porCat[x.c] || 0) + x.a);
  return { c, mes: suma(mes), semana: suma(semana), porCat, quedan: TOTAL - suma(mes) };
}

function aviso_(cat, a) {
  const e = estado_(hoy_()), partes = [fmt_(a) + ' ' + M + ' en ' + cat + '.'];
  const b = CONFIG.PRESUPUESTO[cat] || 0, v = e.porCat[cat] || 0;
  if (b && v > b) partes.push('⚠️ ' + cat + ' pasado: ' + fmt_(v) + ' de ' + fmt_(b) + '.');
  else if (b && v > b * 0.8) partes.push(cat + ': ' + fmt_(v) + ' de ' + fmt_(b) + ' (más del 80%).');
  partes.push((e.semana > SEMANAL ? '⚠️ ' : '') + 'Semana: ' + fmt_(e.semana) + ' de ' + fmt_(SEMANAL) + '.');
  partes.push(e.quedan < 0 ? '⚠️ Mes pasado en ' + fmt_(-e.quedan) + ' ' + M + '.' : 'Quedan ' + fmt_(e.quedan) + ' ' + M + ' del mes.');
  return partes.join(' ');
}

// Los emails se mandan a la cuenta de Google que ejecuta el script.
function enviar_(asunto, lineas) {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), asunto, lineas.join('\n') + '\n\nSolo cuenta los pagos con Apple Pay guardados en la hoja "' + CONFIG.HOJA + '".');
}

// Domingo por la tarde: cómo ha ido la semana.
function resumenSemanal() {
  const e = estado_(hoy_()), pasado = e.semana > SEMANAL;
  enviar_((pasado ? '⚠️ ' : '') + 'Semana: ' + fmt_(e.semana) + ' de ' + fmt_(SEMANAL) + ' ' + M, [
    'Gasto variable esta semana: ' + fmt_(e.semana) + ' ' + M + ' de ' + fmt_(SEMANAL) + '.',
    pasado ? 'Te has pasado en ' + fmt_(e.semana - SEMANAL) + ' ' + M + '. La semana que viene, recorta esa cantidad.' : 'Vas dentro del presupuesto semanal.',
    'Del ciclo te quedan ' + fmt_(e.quedan) + ' ' + M + ' (día ' + e.c.hechos + ' de ' + e.c.dias + ').',
  ]);
}

// Se ejecuta cada día a las 9, pero solo manda email el último día del ciclo.
function resumenMensual() {
  const hoy = hoy_(), e = estado_(hoy);
  if (hoy !== e.c.fin) return;
  const lineas = CATEGORIAS.map(k => {
    const v = e.porCat[k] || 0, b = CONFIG.PRESUPUESTO[k];
    return (v > b ? '⚠️ ' : '') + k + ': ' + fmt_(v) + ' de ' + fmt_(b);
  });
  enviar_('Cierre del ciclo: ' + fmt_(e.mes) + ' de ' + fmt_(TOTAL) + ' ' + M, [
    'Ciclo ' + e.c.ini + ' a ' + e.c.fin + '.', e.quedan >= 0 ? 'Te sobran ' + fmt_(e.quedan) + ' ' + M + '.' : 'Te has pasado en ' + fmt_(-e.quedan) + ' ' + M + '.', '', ...lineas,
  ]);
}

// Ejecútala UNA vez a mano: programa los dos emails (domingo 19:00 y cada día 9:00).
function instalarAlertas() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('resumenSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(19).inTimezone(CONFIG.ZONA).create();
  ScriptApp.newTrigger('resumenMensual').timeBased().everyDays(1).atHour(9).inTimezone(CONFIG.ZONA).create();
}

// El widget pide los gastos de los últimos DIAS_QUE_DEVUELVE días.
// Respuesta: {"ok": true, "items": [{"id", "d": "yyyy-MM-dd", "a": importe, "c": índice de categoría, "m": comercio}]}
function doGet(e) {
  if (!tokenOk_(e && e.parameter && e.parameter.token)) return json_({ ok: false, error: 'token incorrecto' });
  const filas = hoja_().getDataRange().getValues().slice(1);
  const desde = dia_(new Date(Date.now() - CONFIG.DIAS_QUE_DEVUELVE * 864e5));
  const otros = CATEGORIAS.indexOf('Otros');
  const items = filas.map((f, i) => {
    const d = f[1] instanceof Date ? dia_(f[1]) : String(f[1]);
    const c = CATEGORIAS.indexOf(String(f[4]).trim());
    return { id: 'r' + (i + 2), d, a: Number(f[3]) || 0, c: c < 0 ? otros : c, m: String(f[2]).slice(0, 40) };
  }).filter(x => x.d >= desde && x.a > 0);
  return json_({ ok: true, items });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Ejecútala una vez a mano desde el editor para crear la hoja y dar permisos.
function prueba() {
  hoja_().appendRow([new Date(), hoy_(), 'Prueba (bórrala)', 1, 'Otros', '']);
}
