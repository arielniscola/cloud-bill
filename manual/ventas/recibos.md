# Recibos, saldos a favor e imputaciones

::: info Requiere
Módulo **Ventas** · rol administrador, vendedor o finanzas.
:::

Cada cobro genera un **recibo**. Esta página explica cómo encontrarlos, reimprimirlos y anularlos, y cómo se aplican los saldos a favor del cliente a sus facturas.

## Buscar un recibo

Andá a **Ventas → Recibos**. Podés filtrar por **Cliente**, **Método de pago**, **Estado** y fechas (**Fecha desde** y **Fecha hasta**). La columna **Vinculado a** dice qué cobró cada recibo: una factura, una orden de pedido o un presupuesto. Si no cobró ninguno, fue un pago a cuenta.

También ves los recibos de un cliente en la pestaña **Recibos** de su ficha, y los de una factura en la factura misma.

## Ver, imprimir o anular un recibo

Hacé clic en el recibo. El detalle muestra el cliente, el método de pago, la caja o el banco donde entró, y lo que cobró. Si usó saldo a favor, un descuento o un recargo, también aparece.

![Detalle de un recibo](/capturas/ventas/recibo-detalle.png)

- **Imprimir** o **PDF**: para entregarle una copia al cliente.
- **Cancelar recibo**: anula el cobro. El recibo queda como cancelado (no se borra), la deuda vuelve a la cuenta corriente y el comprobante que cobró recupera su saldo pendiente.

## Saldo a favor del cliente

El cliente queda con saldo a favor cuando:

- te paga un adelanto sin factura (**Registrar pago** en su cuenta corriente: ver [Cuenta corriente de un cliente](./cuenta-corriente#registrar-un-pago-a-cuenta)), o
- le emitís una nota de crédito que no se aplicó a ninguna factura.

Para usarlo, cobrá la factura con el método **Saldo a favor**: ver [Cobrar una factura](./cobrar-una-factura). Una nota de crédito hecha **sobre una factura** se aplica sola a esa factura.

## Imputaciones

Cada vez que un saldo a favor cancela una factura, queda una **imputación**: un recibo de compensación que une los dos comprobantes. No mueve dinero: solo descuenta uno contra el otro.

Las ves al pie de la cuenta corriente del cliente, en **Imputaciones realizadas**: qué factura **Canceló**, **Con** qué crédito, la fecha y quién la hizo.

![Imputaciones realizadas en la cuenta del Bar El Faro](/capturas/ventas/imputaciones.png)

Si una imputación se hizo por error, un administrador puede eliminarla con el ícono de la papelera. La imputación se borra definitivamente y la factura y el saldo a favor vuelven a quedar como estaban, para aplicarlos de nuevo.

## Errores comunes

**«Este pago a cuenta ya se aplicó a facturas. Anulá primero los recibos de compensación que lo usan.»**
: El adelanto ya canceló facturas. Eliminá esas imputaciones y después anulá el recibo del adelanto.

**«Esta imputación generó un saldo que se usó en …: eliminá esa primero»**
: El crédito que dejó esta imputación se usó en otra. Eliminá primero la imputación que se indica.

**«El recibo ya está cancelado»**
: Ese recibo ya se anuló antes. No hace falta hacer nada.

**No veo la papelera en las imputaciones**
: Solo un administrador puede eliminarlas.

## Ver también

- [Cobrar una factura](./cobrar-una-factura)
- [Cuenta corriente de un cliente](./cuenta-corriente)
- [Emitir una nota de crédito](./nota-de-credito)
