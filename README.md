# 💸 Gastos automáticos con Apple Pay + widget de iPhone

Pagas con el iPhone y, sin tocar nada, el gasto se guarda en una hoja de Google, se categoriza solo y te llega una notificación con cómo vas de presupuesto. En la pantalla de inicio, un widget te dice cuánto te queda del mes y cuánto puedes gastar al día.

Sin apps de terceros, sin conectar el banco y gratis: **Atajos de iOS + Google Apps Script + Google Sheets + un widget de la app de Claude**.

> 🇬🇧 **TL;DR:** Pay with Apple Pay → an iOS Shortcut sends the amount and merchant to a Google Apps Script → it's logged in a Google Sheet, auto-categorized, and you get a notification with your budget status. Weekly and monthly email alerts. A Claude iPhone widget shows what's left of your monthly budget. No bank connection, no paid apps. Code and docs in Spanish, config is a single block at the top of each file.

---

## ✨ Qué hace

- **Registro automático:** cada pago con Apple Pay (de la tarjeta que elijas) entra en una hoja de Google con fecha, comercio, importe y categoría.
- **Categorías por comercio:** reglas simples por palabras ("mercadona" → Super, "zara" → Ropa…). Lo que no reconoce va a "Otros" y lo cambias a mano en la hoja.
- **Notificación tras cada pago:** por ejemplo *"25 EUR en Restaurantes. Semana: 180 de 258. Quedan 1.300 EUR del mes."* Con ⚠️ si te pasas de la categoría, de la semana o del mes.
- **Emails de resumen:** cada domingo a las 19:00 (cómo ha ido la semana) y el último día del ciclo (cierre del mes por categorías).
- **Widget para iPhone:** blanco con los números en naranja. Lo que te queda, gasto por día, barra de "depósito" con una marca de dónde deberías ir hoy, gasto semanal y, en el tamaño grande, barras por categoría. También botones +10 / +50 / +100 para apuntar a mano lo que no pagas con Apple Pay (efectivo, transferencias…). Funciona también en la pantalla de bloqueo.
- **Ciclo configurable:** si cobras el 25, tu "mes" va del 25 al 24.

## 🧩 Cómo funciona

```
 Pagas con Apple Pay
        │
        ▼
 Atajo de iOS (automatización "Transacción")
        │  POST {importe, comercio, tarjeta}
        ▼
 Google Apps Script (aplicación web) ──► Hoja de Google "Gastos Apple Pay"
        │  responde {aviso}                        ▲
        ▼                                          │ GET cada 30 min
 Notificación en el iPhone              Widget de iPhone (app de Claude)

 + Activadores del script: email el domingo a las 19:00 y al cerrar el ciclo
```

## 📁 Archivos

| Archivo | Qué es |
|---|---|
| [`apps-script/Code.gs`](apps-script/Code.gs) | El script de Google: guarda los pagos, categoriza, calcula avisos, manda emails y sirve los datos al widget. |
| [`widget/widget.js`](widget/widget.js) | El código del widget de iPhone (formato de widgets de la app de Claude). |
| [`widget/widget.json`](widget/widget.json) | La descripción del widget (diseño, permisos de red, frecuencia de actualización). |
| [`docs/atajo-ios.md`](docs/atajo-ios.md) | Paso a paso del atajo en el iPhone. |

## 🚀 Instalación (unos 15 minutos)

### 1. Configura el script

Abre [`apps-script/Code.gs`](apps-script/Code.gs) y cambia el bloque `CONFIG` de arriba:

| Campo | Para qué |
|---|---|
| `MONEDA` | Texto de la moneda en avisos y emails (`EUR`, `USD`…). |
| `ZONA` | Tu zona horaria, por ejemplo `Europe/Madrid`. |
| `DIA_COBRO` | Día en que empieza tu ciclo (1 = mes natural, 25 si cobras el 25). |
| `PRESUPUESTO` | Tus categorías y su límite mensual. "Fijos" no cuenta para el límite semanal. |
| `REGLAS` | Palabras del nombre del comercio → categoría. Añade las de tus tiendas. |
| `TOKEN` | Opcional pero recomendado: una clave inventada que el atajo y el widget tendrán que enviar. |

### 2. Crea la hoja y publica el script

1. Entra en [script.google.com](https://script.google.com), crea un **Proyecto nuevo**, borra lo que trae y pega `Code.gs` entero.
2. Elige la función `prueba` y dale a **Ejecutar**. Acepta los permisos. Se crea en tu Drive la hoja con una fila de prueba (bórrala luego).
3. Elige `instalarAlertas` y **Ejecutar** una vez. Acepta el permiso de enviar emails. Esto programa los resúmenes.
4. **Implementar → Nueva implementación → Aplicación web.** "Ejecutar como": **Yo**. "Quién tiene acceso": **Cualquier usuario** (la opción sin "con cuenta de Google"; si no, el atajo y el widget reciben una página de login).
5. Copia la URL que termina en `/exec`.

> Cuando cambies el código, ve a **Implementar → Gestionar implementaciones → lápiz → Nueva versión → Implementar**. La URL no cambia.

### 3. Monta el atajo del iPhone

Resumen (detalle en [`docs/atajo-ios.md`](docs/atajo-ios.md)):

1. **Atajos → Automatización → Nueva → Transacción.** Elige tu tarjeta y marca **Ejecutar inmediatamente**.
2. **Obtener contenido de URL** → tu URL `/exec`, método **POST**, cuerpo **JSON** con `importe`, `comercio`, `tarjeta` (y `token` si lo usas).
3. **Obtener valor de diccionario** → clave `aviso`.
4. **Mostrar notificación** → ese valor.

Paga algo y comprueba que aparece la fila en la hoja.

### 4. Añade el widget

El widget está hecho para los **widgets de la app de Claude en iPhone** (función en beta; necesita una versión reciente de iOS y de la app, y un plan de pago de Claude).

1. En [`widget/widget.js`](widget/widget.js), cambia el bloque de arriba: `SHEET` (tu URL `/exec`), `TOKEN`, `CUR`, `PAYDAY` y `CATS` (las **mismas categorías y en el mismo orden** que `PRESUPUESTO` del script).
2. En la app de Claude del iPhone, pídele que te cree un widget de pantalla de inicio con ese código (pega `widget.js` y `widget.json`). Cuando lo abras, dale permiso para conectarse a `script.google.com`.
3. En la pantalla de inicio: mantén pulsado → **Editar → Añadir widget → Claude → Widgets**, y luego **Editar widget** para elegir "Gastos del mes".

¿Prefieres otro widget? El script devuelve JSON con un simple GET (`/exec?token=...`), así que puedes leerlo desde cualquier app de widgets que haga peticiones web.

## ⚠️ Límites que conviene saber

- **Solo Apple Pay en tienda.** El activador "Transacción" de iOS salta al pagar acercando el iPhone o el Watch. Transferencias, recibos domiciliados y compras dentro de apps no entran: apúntalos con los botones del widget o a mano en la hoja.
- **iOS a veces falla.** El activador "Transacción" puede dar error por tiempo de espera, y también salta con pagos rechazados. El script siempre responde con un `aviso`, y si no pudo guardar el gasto te lo dice.
- **Tu URL es una llave.** Quien la tenga puede leer y añadir gastos. No la publiques y usa `TOKEN`.
- **Los emails y avisos solo cuentan lo que hay en la hoja.** Lo que apuntes con los botones del widget se guarda en el propio widget y solo lo suma el widget.

## 📄 Licencia

[MIT](LICENSE). Úsalo, cámbialo y compártelo.
