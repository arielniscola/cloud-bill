# Pagar a un proveedor

::: info Requiere
Módulo **Compras** · rol administrador o compras.
:::

Los pagos a proveedores se registran con una **orden de pago (OP)**. Tiene dos momentos: se **emite** (queda preparada) y después se **marca como pagada** (sale el dinero).

## Antes de empezar

- Las facturas que vas a pagar tienen que estar cargadas. Ver [Cargar una factura de compra](./factura-de-compra).
- Para pagar en efectivo, tiene que haber una caja activa. Para transferencias, la cuenta bancaria de origen.

## Pasos

1. Andá a **Compras → Órdenes de Pago** y hacé clic en **Nueva orden de pago**. También podés abrir una factura de compra y hacer clic en **Pagar**: el formulario se abre con esa factura marcada.
2. Elegí el **Proveedor**. Aparecen sus facturas pendientes.
3. Marcá las facturas que pagás y, si pagás una parte, corregí el **Monto a pagar** de cada una.
   Sin facturas marcadas, la OP es un **pago a cuenta**: el importe queda como saldo a favor con el proveedor.
4. Opcional:
   - **Retenciones**: si sos agente de retención, las que tenga configuradas el proveedor se proponen solas; con **Agregar retención** cargás otra. Se descuentan del pago. Ver [Retenciones y SICORE](./retenciones).
   - **Excedente / notas**: si pagás de más, el excedente queda a cuenta del proveedor.
   - **Ajustes** (solo con el módulo de contabilidad): un **Descuento** (resta) o un **Interés** (suma) que acordaste con el proveedor.
5. **Formas de pago**: elegí el medio de pago y el importe. Con **+ Agregar** podés combinar varios (por ejemplo, parte en efectivo y parte por transferencia):
   - **Efectivo**: elegí la **Caja**.
   - **Transferencia**: elegí la **Cuenta bancaria** y la referencia. Debajo ves el saldo de la cuenta; si no alcanza, el sistema avisa pero deja emitir la OP.
   - **Cheques**: con **Pagar con cheques**, de terceros en cartera o propios de una chequera.
6. Abajo a la derecha, el indicador tiene que decir **Cuadra**. Si dice **Falta** o **Sobra**, ajustá los importes.

   ![Orden de pago a Distribuidora del Centro por transferencia](/capturas/compras/orden-pago-formulario.png)

7. Hacé clic en **Emitir Orden de Pago**. La OP queda **pendiente de pago** y la podés imprimir para que la firme quien autoriza.
8. Cuando el pago se hace efectivo, abrí la OP y hacé clic en **Marcar como Pagada**, y confirmá.

   ![Orden de pago a Lácteos San José, ya pagada](/capturas/compras/orden-pago-detalle.png)

## Qué pasa después

Recién al **marcarla como pagada**:

- Las facturas incluidas pasan a **Pagada** o **Pago parcial**.
- El pago se descuenta de la cuenta corriente del proveedor.
- El dinero sale de la caja o cuenta bancaria elegida; los cheques salen de cartera.
- Las retenciones quedan registradas para el reporte de retenciones y SICORE.

Una OP emitida pero no pagada no mueve dinero ni cuenta corriente.

## Corregir una orden de pago

Una OP no se edita: se **cancela** desde su detalle (botón **Cancelar**) y se emite otra. Si ya estaba pagada, al cancelarla se revierten los movimientos.

## Errores comunes

**«Seleccioná al menos una factura o ingresá un importe para el pago a cuenta»**
: No hay facturas marcadas ni importe de pago a cuenta.

**«El total a pagar debe ser mayor a 0 luego de los ajustes»**
: Los descuentos y retenciones dejaron el neto en cero o negativo.

**El botón «Emitir Orden de Pago» está deshabilitado**
: Las formas de pago no cuadran con el neto a pagar. Mirá el indicador **Falta** / **Sobra**.

## Ver también

- [Cargar una factura de compra](./factura-de-compra)
- [Movimientos y cierre de caja](/finanzas/caja)
- [Retenciones y SICORE](./retenciones)
- [Cuentas bancarias](/finanzas/bancos)
