# Cuentas bancarias

::: info Requiere
Módulo **Bancos y cheques** · rol administrador o finanzas.
:::

Cada cuenta bancaria de la empresa lleva su saldo y sus movimientos. Casi todos se generan solos cuando cobrás, pagás o depositás.

## Dar de alta una cuenta

1. Andá a **Finanzas → Cuentas Bancarias** y hacé clic en **Nueva cuenta**.
2. Completá el **Nombre de la cuenta** (por ejemplo, «Cuenta corriente pesos»), el **Banco** y, si querés, el **N° de cuenta / CBU**.
3. Elegí la **Moneda**: **Pesos (ARS)** o **Dólares (USD)**.
4. Guardá.

Arriba de la lista ves el **Total ARS** y el **Total USD** de las cuentas activas.

![Cuentas bancarias](/capturas/finanzas/bancos-cuentas.png)

::: tip Bancos y cuentas no son lo mismo
**Finanzas → Bancos** es solo el catálogo de nombres de bancos (Nación, Galicia…), para elegirlos al cargar cheques. Ahí no hay saldos.
:::

## Ver los movimientos

Hacé clic en una cuenta para ver el **Saldo actual** y sus movimientos, del más nuevo al más viejo.

![Movimientos de la cuenta corriente en pesos](/capturas/finanzas/banco-cuenta-detalle.png)

### Qué genera movimientos

| Operación | Movimiento |
|---|---|
| Cobro por transferencia a esa cuenta (factura, orden de pedido o pago a cuenta) | Ingreso |
| Depósito de un cheque en esa cuenta | Ingreso. Si después se rechaza, un egreso por el mismo importe |
| Orden de pago con transferencia desde esa cuenta | Egreso |
| Retiro de la caja con **Depósito bancario** | Ingreso |
| Ingreso a la caja con **Extracción bancaria** | Egreso |

## Registrar un movimiento a mano

Para lo que no pasa por el sistema: comisiones, impuestos al débito y crédito, intereses o el saldo inicial.

1. En la cuenta, hacé clic en **Movimiento**.
2. Elegí el **Tipo**: **Ingreso (crédito)** o **Egreso (débito)**.
3. Completá el monto, la **Descripción** (por ejemplo, «Comisión mantenimiento») y la **Fecha**.
4. Hacé clic en **Registrar**.

![Registrar un movimiento bancario](/capturas/finanzas/banco-movimiento.png)

Cuando empezás a usar el sistema, cargá el saldo que tiene hoy la cuenta como un ingreso con la descripción «Saldo inicial».

## Dejar de usar una cuenta

Una cuenta con movimientos no se puede eliminar: editala y desactivala. Queda en la lista como **Inactiva**, con su historia, y no se ofrece más al cobrar o pagar.

## Errores comunes

**«La cuenta tiene movimientos y no se puede eliminar. Desactivala para dejar de usarla.»**
: Editá la cuenta y desactivala.

**«Completá descripción y monto»**
: Al registrar un movimiento a mano, los dos son obligatorios.

**El saldo no coincide con el del banco**
: Revisá si faltan comisiones o impuestos: el banco los descuenta solo y en el sistema hay que cargarlos a mano.

## Ver también

- [Cheques: cartera, depósito y rechazo](./cheques)
- [Movimientos y cierre de caja](./caja)
- [Pagar a un proveedor](../compras/orden-de-pago)
