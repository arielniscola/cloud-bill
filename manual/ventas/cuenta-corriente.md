# Cuenta corriente de un cliente

::: info Requiere
Módulo **Ventas** con cuentas corrientes · rol administrador, vendedor o finanzas.
:::

La cuenta corriente muestra lo que cada cliente compró a crédito, lo que pagó y lo que debe.

## Ver todas las cuentas

Andá a **Ventas → Cuentas Corrientes**. Arriba tenés los totales de la empresa: **Por cobrar en pesos**, **Vencido +30 días**, clientes con **Límite excedido** y **Cobrado este mes**. Abajo, un cliente por fila con su saldo, ordenable por **Mayor saldo** o alfabéticamente.

![Cuentas corrientes de clientes](/capturas/ventas/cuentas-corrientes.png)

## Ver la cuenta de un cliente

Hacé clic en el cliente. La pantalla muestra:

- **El saldo**: «El cliente debe», «A favor del cliente» o «Sin saldo pendiente».
- **La antigüedad de la deuda**: cuánto está al día, cuánto vencido hace 1 a 30 días, 31 a 60, y más de 60.
- **Lo facturado y lo cobrado en los últimos 90 días**, y la **demora promedio** en pagar.
- **Los movimientos** con **Debe**, **Haber** y el saldo después de cada uno. Podés filtrarlos por **Facturas**, **Recibos**, **NC / ND** y **Notas internas**, o buscar un comprobante.

![Cuenta corriente de Almacén Don Pepe](/capturas/ventas/cuenta-corriente-cliente.png)

## Registrar un pago a cuenta

Si el cliente entrega dinero sin que sea para una factura puntual (una seña, un adelanto):

1. En la cuenta del cliente, hacé clic en **Registrar pago**.
2. Elegí el medio de pago, el importe y la caja o cuenta bancaria. Podés combinar varios medios.
3. Escribí una **Descripción** (por ejemplo, «Adelanto») y hacé clic en **Registrar pago**.

El importe queda como **saldo a favor** del cliente. Cuando le cobres una factura, elegí **Saldo a favor** como método de pago para aplicarlo. Ver [Cobrar una factura](./cobrar-una-factura).

::: tip Para cobrar una factura puntual
Abrí la factura y usá **Registrar cobro**: el pago queda imputado a esa factura y genera el recibo.
:::

## Fijar un límite de crédito

1. En la cuenta del cliente, hacé clic en **Límite de crédito**.
2. Escribí el máximo que puede deber, en pesos, o dejalo vacío para **Sin límite**.
3. Guardá.

Los clientes que lo superan aparecen en el indicador **Límite excedido** del listado.

## Qué genera movimientos

| Operación | Efecto en la cuenta |
|---|---|
| Factura emitida a cuenta corriente o a plazo | Suma deuda (Debe). |
| Cobro de una factura | Resta deuda (Haber). |
| Pago a cuenta | Queda como saldo a favor (Haber). |
| Nota de crédito | Resta deuda o genera saldo a favor. |
| Nota de débito | Suma deuda. |
| Factura de contado | No genera movimiento. |

## Ver también

- [Notas internas](./notas-internas): intereses, bonificaciones y correcciones de saldo.
- [Facturar una venta](./facturar-una-venta)
- [Cobrar una factura](./cobrar-una-factura)
- [Recibos, saldos a favor e imputaciones](./recibos)
- [Reportes: deudores y antigüedad](../reportes/#deudores)
