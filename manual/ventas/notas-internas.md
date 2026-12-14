# Notas internas

::: info Requiere
Rol administrador, vendedor, finanzas o compras.
:::

Una **nota interna** cambia el saldo de la cuenta corriente de un cliente o un proveedor **sin emitir un comprobante fiscal**. Sirve para un interés por mora, una bonificación, un redondeo o la corrección de un error.

| Tipo | En un cliente | En un proveedor |
|---|---|---|
| **Nota de Débito** | Aumenta lo que el cliente te debe. | Aumenta lo que le debés. |
| **Nota de Crédito** | Reduce lo que el cliente te debe. | Reduce lo que le debés. |

::: tip ¿Nota interna o nota de crédito?
Si hace falta un comprobante para el cliente o para el IVA (por ejemplo, por una devolución de mercadería), emití una [nota de crédito](./nota-de-credito). La nota interna no sale en el Libro IVA ni se autoriza en ARCA.
:::

## Crear una nota interna

1. Andá a **Ventas → Notas Internas** (o **Compras → Notas Internas** para proveedores) y hacé clic en **Nueva nota**.
2. En **Aplicar a**, elegí **Cliente** o **Proveedor**.
3. Elegí el **Tipo**: **Nota de Débito** o **Nota de Crédito**. Debajo se explica qué hace con el saldo.
4. Elegí el cliente o proveedor, la **Moneda** y el **Monto**.
5. Escribí el **Motivo** (por ejemplo, «Interés por mora») y, si querés, **Notas adicionales**.
6. Hacé clic en **Crear nota interna**.

![Nueva nota interna](/capturas/ventas/nota-interna-nueva.png)

## Ver y anular notas

La lista muestra todas las notas con su número (`NI-AAAA-NNNNNNNN`), tipo, cliente o proveedor, motivo, monto y estado. Podés filtrar por tipo, estado y cliente o proveedor.

![Notas internas](/capturas/ventas/notas-internas.png)

Algunas notas las crea el sistema solo. Por ejemplo, cuando rechazan un cheque se genera una nota de débito al cliente por el importe del cheque.

Para deshacer una nota, hacé clic en **Anular**: se revierte el movimiento en la cuenta corriente y la nota queda como **Anulada**.

## Errores comunes

**«El monto debe ser positivo»**
: Escribí un monto mayor a cero. El tipo (débito o crédito) define si suma o resta.

**«El motivo es requerido»**
: Completá el motivo: es lo que se ve en la cuenta corriente.

## Ver también

- [Cuenta corriente de un cliente](./cuenta-corriente)
- [Proveedores y su cuenta corriente](../compras/proveedores)
- [Cheques: cartera, depósito y rechazo](../finanzas/cheques)
