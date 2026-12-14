# Cobrar una factura

::: info Requiere
Módulo **Ventas** · rol con acceso a cobros (administrador, vendedor o finanzas).
:::

## Antes de empezar

- La factura tiene que estar **emitida** y con saldo pendiente. Un borrador primero hay que emitirlo.
- Para cobrar en **efectivo** o con **tarjeta** tiene que haber una **caja activa**.
- Para cobrar por **transferencia** tiene que haber al menos una cuenta bancaria cargada.

::: tip Si la factura salió de una Orden de Pedido
El cobro se registra igual, pero queda asentado también en la orden, que es la que lleva la venta. Esas facturas no ofrecen **Saldo a favor**, **Descuento o recargo** ni **Cobrar con MercadoPago**.
:::

## Pasos

1. Andá a **Ventas → Facturas** y abrí la factura.
2. Hacé clic en **Registrar cobro**. Arriba a la derecha ves el total, lo ya cobrado y el **saldo**.

   ![Factura de Almacén Don Pepe con un cobro parcial y saldo pendiente](/capturas/ventas/factura-detalle.png)
3. **Monto a cobrar.** Viene con el saldo pendiente. Podés cobrar menos (un **pago parcial**) o usar **Cobrar total**.
4. Elegí el **Método de pago** y completá lo que pide:

   ![Ventana de cobro](/capturas/ventas/cobro-modal.png)

   | Medio | Datos |
   |---|---|
   | **Efectivo** | Caja destino. |
   | **Transferencia** | Cuenta bancaria destino y, si querés, el N° de referencia. |
   | **Tarjeta** | Caja destino, tarjeta, cuotas y últimos 4 dígitos. |
   | **Mercado Pago** | N° de operación (opcional). |
   | **Cheque** | Banco emisor, número y fecha de vencimiento. El cheque queda en cartera. |
   | **Saldo a favor** | Solo aparece si el cliente tiene crédito (por ejemplo, una nota de crédito). Elegí cuál aplicar. |

5. Opcional: con **Descuento o recargo** podés cargar un **Descuento cedido** (por ejemplo, por pronto pago) o un **Recargo / interés** (por ejemplo, por pago fuera de término).
6. Revisá el resumen de arriba («Pago completo» o el saldo que queda) y hacé clic en **Confirmar pago**.

## Qué pasa después

- Se genera un **recibo** con número `REC-AAAA-XXXXXXXX`, visible en **Ventas → Recibos** y en la sección **Pagos / Recibos** de la factura.

  ![Listado de recibos](/capturas/ventas/recibos-lista.png)
- La factura pasa a **Pagada** o a **Parcialmente Pagada** si quedó saldo.
- Si la factura era a cuenta corriente, el cobro **descuenta la deuda** de la cuenta del cliente.
- El dinero ingresa en la caja o cuenta bancaria elegida. Los cheques van a la cartera de **Banco de Cheques**: ver [Cheques: cartera, depósito y rechazo](/finanzas/cheques).

## Corregir un cobro mal cargado

Un cobro no se edita: se anula el recibo y se vuelve a cobrar.

1. Abrí el recibo (desde la factura o desde **Ventas → Recibos**).
2. Hacé clic en **Cancelar recibo** y confirmá.

El recibo queda como cancelado (no se borra), la deuda vuelve a la cuenta corriente y la factura recupera su saldo pendiente.

## Errores comunes

**No aparece el botón «Registrar cobro»**
: La factura es un borrador, ya está pagada o está anulada.

**«No hay una caja abierta para registrar el efectivo»**
: No hay ninguna caja activa. Creá o reactivá una en **Finanzas → Cajas**, o elegí otro medio de pago.

**«El monto debe ser mayor a 0»**
: El monto a cobrar quedó vacío o en cero.

## Ver también

- [Facturar una venta](./facturar-una-venta): incluye cómo cobrar en el mismo paso al crear la factura.
- [Cuenta corriente de un cliente](./cuenta-corriente): pagos a cuenta y saldo a favor.
- [Emitir una nota de crédito](./nota-de-credito): devolver dinero o usar la NC como saldo a favor.
- [Movimientos y cierre de caja](/finanzas/caja)
- [Tarjetas y MercadoPago](/finanzas/tarjetas-y-mercadopago): recargos por cuotas y cobro con link o QR.
- [Glosario](/referencia/glosario)
