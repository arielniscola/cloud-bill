# Movimientos y cierre de caja

::: info Requiere
Módulo **Finanzas** · ver la caja: administrador o finanzas · cerrarla o anular movimientos: administrador.
:::

Una **caja** junta el dinero que entra y sale del local: cobros en efectivo y con tarjeta, pagos a proveedores en efectivo y los retiros o ingresos que cargues a mano. No hace falta «abrirla» cada día: toda caja **activa** está disponible para cobrar. El **cierre** resume lo que pasó desde el cierre anterior.

## Ver los movimientos

1. Andá a **Finanzas → Cajas** y abrí la caja.
2. Ves los movimientos con su tipo, concepto e importe. Podés filtrar por **Desde** / **Hasta**, por tipo (**Ingresos** / **Egresos**) y por motivo.

![Caja 1: ventas del día, fondo de cambio y un retiro](/capturas/finanzas/caja-detalle.png)

## Registrar un retiro o un ingreso

Para todo lo que entra o sale de la caja sin ser una venta ni un pago a proveedor: el fondo de cambio de la mañana, un retiro del dueño, un gasto chico, un depósito en el banco.

1. En la caja, hacé clic en **Retiro / Ingreso**.
2. Elegí si es un **retiro (egreso)** o un **ingreso** y el **Concepto**:

   | Egresos | Ingresos |
   |---|---|
   | Retiro de efectivo | Aporte |
   | Depósito bancario | Fondo de cambio |
   | Gasto | Extracción bancaria |
   | Otro | Otro |

3. Escribí el **Importe** y el nombre de quien se lleva o trae la plata. Opcional: un **Motivo** (por ejemplo, «Combustible») para agrupar los movimientos en los reportes.
4. Si es un depósito o una extracción bancaria, elegí la cuenta: el movimiento también impacta en el banco.
5. Guardá. Podés imprimir el comprobante para que lo firmen quien entrega y quien recibe.

![Ventana de retiro o ingreso de caja](/capturas/finanzas/caja-retiro.png)

### Motivos de caja

Los motivos son una lista tuya para clasificar los retiros e ingresos (combustible, viáticos, sueldos…). Se arman en **Finanzas → Motivos de caja**:

1. Escribí el nombre en **Nuevo motivo**.
2. En **Se usa en**, elegí **Retiros**, **Ingresos** o **Retiros e ingresos**. Al registrar un movimiento solo se ofrecen los motivos de ese sentido.
3. Hacé clic en **Agregar**.

![Motivos de caja del supermercado](/capturas/finanzas/motivos-caja.png)

Cada motivo muestra cuántos movimientos lo usan. Un motivo con movimientos no se borra: al eliminarlo queda **desactivado**, conserva su historia y deja de ofrecerse.

## Cerrar la caja

1. En la caja, hacé clic en **Cerrar caja**.
2. El sistema muestra el **Período** (desde el último cierre hasta ahora), la cantidad de **Movimientos** y los totales de **Ingresos**, **Egresos** y **Neto**.
3. Contá el efectivo y compará con el neto. Anotá cualquier diferencia en **Observaciones**.
4. Hacé clic en **Confirmar cierre**.

![Cierre de la Caja 1](/capturas/finanzas/caja-cierre.png)

Los cierres anteriores quedan en el **Historial de cierres** de la caja, con el detalle y quién los hizo.

## Qué pasa después

- Los movimientos incluidos en un cierre quedan cerrados: un retiro o ingreso manual ya no se puede anular.
- El próximo cierre arranca desde este.

## Errores comunes

**No puedo anular un retiro**
: Ya entró en un cierre de caja. Registrá un movimiento contrario.

**«El motivo "…" es para retiros»** (o para ingresos)
: Elegiste un motivo del otro sentido. Elegí otro o cambiá en **Motivos de caja** dónde se usa.

**«El motivo "…" está desactivado»**
: Reactivalo en **Finanzas → Motivos de caja** o elegí otro.

**Al cobrar dice que no hay cajas**
: No hay ninguna caja activa. Un administrador puede crearla o reactivarla en **Finanzas → Cajas**.

## Ver también

- [Cobrar una factura](/ventas/cobrar-una-factura)
- [Pagar a un proveedor](/compras/orden-de-pago)
- [Cuentas bancarias](/finanzas/bancos): depósitos y extracciones.
