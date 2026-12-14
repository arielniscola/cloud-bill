# Cheques: cartera, depósito y rechazo

::: info Requiere
Módulo **Finanzas** con bancos y cheques (plan PRO o superior) · ver la cartera: administrador o finanzas · depositar y cambiar estados: administrador.
:::

Cuando un cliente te paga con cheque, el cobro se registra en el momento y el cheque queda **en cartera** hasta que lo depositás, lo endosás a un proveedor o lo devolvés. Desde **Finanzas → Banco de Cheques** seguís cada cheque hasta que se acredita o se rechaza.

## Cobrar con cheque

1. Registrá el cobro como siempre (ver [Cobrar una factura](/ventas/cobrar-una-factura)) y elegí el método **Cheque**.
2. Elegí el **Banco emisor** y escribí el **N° de cheque** en tres partes: banco, sucursal y número.
3. Cargá la **Fecha de vencimiento**, que es la fecha desde la que se puede depositar.
4. Hacé clic en **Confirmar pago**.

![Cobro de una factura con un cheque a 30 días](/capturas/finanzas/cheque-cobro.png)

El cobro descuenta la deuda del cliente en ese momento. El cheque queda **En cartera**.

## Ver la cartera

Andá a **Finanzas → Banco de Cheques**. En la pestaña **Cobranzas (recibos)** están los cheques recibidos al cobrar. Arriba ves cuántos hay en cada estado y abajo la lista, con el recibo, el cliente, el banco, el número, el importe, el vencimiento y el comprobante de origen.

![Cartera con dos cheques, uno vencido, uno acreditado y uno rechazado](/capturas/finanzas/cheques-cartera.png)

- Los que ya pasaron su vencimiento y siguen en cartera se marcan en rojo y se filtran con **Vencidos**.
- Para encontrar uno, buscalo por número en **Buscar por N° de cheque** o filtrá por cliente.
- Cada cheque tiene un botón **Acción** con lo que se puede hacer según su estado.

| Estado | Qué significa | Acciones posibles |
|---|---|---|
| **En cartera** | Lo tenés vos | Depositar, devolver al cliente, marcar como rechazado |
| **Depositado** | Lo llevaste al banco o a la caja | Marcar como acreditado o como rechazado |
| **Acreditado** | El banco lo pagó | Ninguna: es el final del circuito |
| **Rechazado** | El banco no lo pagó | Volver a cartera |
| **Devuelto** | Se lo devolviste al cliente | Volver a cartera |

## Depositar un cheque

1. En la fila del cheque, hacé clic en **Acción → Marcar como depositado**.
2. Elegí el destino:
   - **Cuenta bancaria**, si lo depositás en el banco.
   - **Caja**, si lo cambiaste por efectivo.
3. Elegí la cuenta o la caja y hacé clic en **Depositar**.

![Depósito de un cheque en la cuenta corriente del banco](/capturas/finanzas/cheque-depositar.png)

Al depositarlo, el importe entra a la cuenta bancaria como «Depósito cheque …» o a la caja como un ingreso «Cheque depositado». La cuenta corriente del cliente no cambia, porque el cobro ya estaba registrado.

Cuando el banco lo acredite, hacé clic en **Acción → Marcar como acreditado**.

## Si el cheque se rechaza

1. En la fila del cheque, hacé clic en **Acción → Marcar como rechazado**.
2. Elegí cómo se le vuelve a cobrar al cliente:
   - **Débito interno**: una nota de débito interna, no fiscal, en su cuenta corriente. Se revierte sola si el cheque vuelve a cartera.
   - **Nota de Débito**: emite una Nota de Débito fiscal por el importe del cheque. No se envía a ARCA al rechazar; la autorizás después desde el comprobante.
3. Hacé clic en **Rechazar cheque**.

![Rechazo de un cheque: débito interno o Nota de Débito](/capturas/finanzas/cheque-rechazar.png)

**Qué pasa:**

- El importe vuelve a la deuda del cliente, con el débito interno o la Nota de Débito.
- Si el cheque **ya estaba depositado**, el importe sale de donde entró. En la cuenta bancaria queda un movimiento «Rechazo cheque …» y en la caja un egreso «Cheque rechazado». Así el saldo del banco o de la caja vuelve a ser el real.

![El depósito y el rechazo del mismo cheque en la cuenta bancaria](/capturas/finanzas/banco-rechazo.png)

Si el cliente te da el mismo cheque para presentarlo de nuevo, usá **Acción → Volver a cartera**: el débito interno se anula y el cheque se puede volver a depositar.

## Otras salidas de la cartera

- **Devolver al cliente**: **Acción → Devolver al cliente**. El cheque queda **Devuelto** y no toca la cuenta corriente: si el cliente te paga de otra forma, registrá ese cobro aparte.
- **Endosar a un proveedor**: se hace desde la orden de pago, con **Pagar con cheques**. Ver [Pagar a un proveedor](/compras/orden-de-pago).
- **Egresar de cartera**: para cualquier otra salida (por ejemplo, cambio en una financiera), usá el botón **Egresar de cartera**, elegí el cheque y el motivo. Queda registrado quién y cuándo, en la pestaña **Egresos de cartera**.

Los cheques que no vienen de un cobro (por ejemplo, uno que te dieron por otra operación) se cargan con **Ingreso** y se ven en **Ingresos manuales**. Funcionan igual: con **Marcar depositado** elegís la cuenta bancaria y el importe se acredita; si después se rechaza, se debita. Un cheque recibido no se puede marcar como acreditado sin depositarlo antes.

## Errores comunes

**«El cheque ya fue depositado»**
: Ya está registrado el depósito. Revisá la cuenta bancaria o la caja: el importe ya entró.

**«El cheque está rechazado: volvelo a cartera antes de depositarlo»**
: Para presentarlo de nuevo, primero **Acción → Volver a cartera**.

**«El rechazo generó la Nota de Débito … Anulala antes de volver el cheque a cartera.»**
: Al rechazarlo elegiste **Nota de Débito**. Anulá esa nota desde su detalle, en **Ventas → Facturas**, y después volvé el cheque a cartera.

**«Transición de estado inválida (…)»**
: El cheque no puede pasar a ese estado desde el actual. Por ejemplo, un cheque **Acreditado** ya no se puede rechazar.

**«Este movimiento lo generó un cheque: se revierte desde Banco de Cheques»**
: Los ingresos y egresos de caja de un cheque no se anulan desde la caja: cambiá el estado del cheque.

## Ver también

- [Cobrar una factura](/ventas/cobrar-una-factura)
- [Cuenta corriente de un cliente](/ventas/cuenta-corriente)
- [Movimientos y cierre de caja](/finanzas/caja)
- [Pagar a un proveedor](/compras/orden-de-pago)
- [Cuentas bancarias](/finanzas/bancos)
