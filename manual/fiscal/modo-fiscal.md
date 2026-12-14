# Modo formal e informal

El sistema trabaja en dos **contextos fiscales** separados:

| Modo | Qué es |
|---|---|
| **Formal** | Operaciones declaradas: facturas electrónicas con CAE, Libro IVA. Es el modo de entrada. |
| **Informal** | Operaciones no informadas a ARCA. |

Cada comprobante (factura, presupuesto, orden de pedido, remito, recibo, compra, orden de pago) queda guardado en el modo que estaba activo cuando se cargó.

## Cambiar de modo

1. Desde cualquier pantalla, presioná **Ctrl + M**.
2. En **Cambiar contexto fiscal**, elegí:
   - **Formal**: operaciones declaradas.
   - **Informal**: operaciones no informadas.
   - **Todo**: ver los dos contextos juntos.

   También podés elegir con las teclas **1**, **2** y **3**, o con las flechas y Enter.

![Cambiar contexto fiscal](/capturas/fiscal/modo-fiscal.png)

El modo elegido queda guardado en esa computadora hasta que lo cambies.

## Cómo saber en qué modo estás

- En **Informal**, el fondo de la pantalla se tiñe de rosa.
- En **Todo**, los comprobantes informales llevan la marca **INF** y su fila se ve rosada.
- En **Formal**, la pantalla se ve normal.

## Qué cambia en el modo informal

- **No se emite ante ARCA**: no hay CAE ni factura electrónica.
- La factura informal se imprime titulada **PRESUPUESTO**, sin los datos fiscales de la empresa.
- **No entra en el Libro IVA** ni en IVA Digital.
- **La cuenta corriente se lleva aparte**: un cliente tiene un saldo formal y otro informal. En **Todo** se ven los dos.
- Listados, reportes y estadísticas muestran solo lo del modo activo, o todo junto en **Todo**.

::: tip Cargar en modo Todo
**Todo** sirve para consultar. Si cargás un comprobante con **Todo** activo, se guarda en el último modo que elegiste (formal o informal). Ante la duda, elegí el modo antes de cargar.
:::

## Errores comunes

**No encuentro una factura que cargué**
: Puede estar en el otro modo. Presioná **Ctrl + M** y elegí **Todo** para buscarla.

**«Crear y facturar en ARCA» aparece deshabilitado**
: Estás en modo informal. Cambiá a **Formal** para emitir la factura electrónica.

**«Comprobante informal: no se emite ante ARCA»**
: Una factura cargada en modo informal no se puede autorizar en ARCA.

## Ver también

- [Emitir facturas ante ARCA](./emitir-a-arca)
- [Sacar el libro IVA](./libro-iva)
- [Facturar una venta](/ventas/facturar-una-venta)
