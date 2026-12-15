# Atajo de iOS: enviar cada pago de Apple Pay al script

Necesitas la app **Atajos** (viene con iOS) y la URL `/exec` de tu Apps Script.

## 1. Crear la automatización

1. Abre **Atajos → Automatización → +** (Nueva automatización).
2. Elige **Transacción**.
3. Selecciona la tarjeta (o tarjetas) de Wallet que quieres registrar. Puedes filtrar también por categoría o comercio, pero lo normal es dejarlo en "Cualquiera".
4. Marca **Ejecutar inmediatamente** (si no, te pedirá confirmación en cada pago).
5. Toca **Siguiente → Nuevo atajo en blanco**.

## 2. Acciones

**a) Obtener contenido de URL**
- URL: `https://script.google.com/macros/s/TU_ID_DE_IMPLEMENTACION/exec`
- Método: **POST**
- Cuerpo de la solicitud: **JSON**, con estos campos de tipo texto:

| Clave | Valor (variable de la transacción) |
|---|---|
| `importe` | Importe |
| `comercio` | Comerciante |
| `tarjeta` | Tarjeta o pase |
| `token` | tu `TOKEN` (solo si lo configuraste en el script) |

Los nombres exactos de las variables pueden cambiar un poco según la versión de iOS y el idioma.

**b) Obtener valor de diccionario**
- Obtener **Valor** para la clave `aviso` en **Contenido de la URL**.

**c) Mostrar notificación**
- Texto: el **Valor del diccionario** del paso anterior.

## 3. Probar

Haz un pago pequeño con Apple Pay. Deberías ver:
- una fila nueva en la hoja,
- una notificación tipo *"4 EUR en Restaurantes. Semana: 4 de 258. Quedan 1.996 EUR del mes."*

Si no aparece nada:
- Abre la URL `/exec` en Safari. Si te pide iniciar sesión, la implementación no está en "Cualquier usuario".
- Si el atajo da error pero la fila sí está en la hoja, suele ser el tiempo de espera del activador de iOS. No pasa nada, el gasto se guardó.
