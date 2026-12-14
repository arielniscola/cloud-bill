# Notas de crédito y débito de proveedores

::: info Requiere
Módulo **Compras** · rol administrador, finanzas o compras.
:::

Cuando un proveedor te manda una **nota de crédito** (por una devolución, una bonificación o un error de precio) o una **nota de débito** (por un interés o una diferencia), se carga igual que una factura de compra.

| Comprobante | Qué hace con la deuda |
|---|---|
| **Nota de crédito** | Resta de lo que le debés al proveedor. |
| **Nota de débito** | Suma a lo que le debés, igual que una factura. |

## Pasos

1. Andá a **Compras → Facturas** y hacé clic en **Nueva factura**.
2. Elegí el **Proveedor** y escribí el **Número** tal como figura en el papel.
3. En **Tipo**, elegí **N. crédito** o **N. débito** y la letra.
4. En **Comprobante de origen (opcional)**, elegí la factura del proveedor a la que corresponde. La letra se ajusta sola para coincidir con la de esa factura. Si la dejás sin elegir, la nota se carga directo en la cuenta corriente del proveedor para imputarla después.
5. Cargá los importes (neto, IVA y total) o los productos, igual que en una factura. Ver [Cargar una factura de compra](./factura-de-compra).
6. En **Pago**, dejá **Cuenta corriente** para que impacte en la deuda con el proveedor.
7. Hacé clic en **Guardar nota de crédito** (o **Guardar nota de débito**).

![Alta de una nota de crédito de compra](/capturas/compras/nc-proveedor-formulario.png)

## Qué pasa después

- La nota queda en **Compras → Facturas** y en la cuenta corriente del proveedor. En el ejemplo, la nota de crédito de Lácteos San José por 6 yogures vencidos baja la deuda en $ 10.164.
- Si elegiste el comprobante de origen, el detalle muestra a qué factura corresponde.
- **No mueve stock.** Si devolviste mercadería, el stock se corrige aparte con un ajuste. Ver [Ajustar stock y conteo físico](../stock/ajustar-stock).
- La nota de crédito entra al Libro IVA Compras en negativo.

![Nota de crédito de Lácteos San José vinculada a su factura](/capturas/compras/nc-proveedor.png)

## Usar la nota de crédito para cancelar una factura

La nota de crédito queda como saldo a tu favor en la cuenta del proveedor. Para aplicarla a una factura impaga, imputala desde la cuenta corriente del proveedor. Ver [Proveedores y su cuenta corriente](./proveedores#cancelar-una-factura-con-una-nota-de-credito-o-un-pago-a-cuenta).

La nota de débito, en cambio, se paga como cualquier factura: aparece entre las pendientes al hacer la orden de pago.

## Nota de crédito o nota interna

Si el proveedor no te mandó un comprobante (por ejemplo, te hizo una bonificación de palabra), registrala como **nota interna**. Ver [Notas internas](../ventas/notas-internas).

## Errores comunes

**«Falta para poder guardar»**
: La lista en rojo dice qué falta: el proveedor, el número del comprobante o el total.

**No aparece la factura en «Comprobante de origen»**
: Primero elegí el proveedor. Solo se listan sus facturas.

## Ver también

- [Cargar una factura de compra](./factura-de-compra)
- [Proveedores y su cuenta corriente](./proveedores)
- [Notas internas](../ventas/notas-internas)
