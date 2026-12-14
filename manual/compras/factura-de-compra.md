# Cargar una factura de compra

::: info Requiere
Módulo **Compras** · rol administrador o compras.
:::

En el sistema, la compra a un proveedor se registra con dos comprobantes distintos:

| Comprobante | Para qué sirve |
|---|---|
| **Remito de compra** | Hace **entrar la mercadería** al stock. |
| **Factura de compra** | Registra la **deuda** con el proveedor y el IVA crédito fiscal. **No mueve stock.** |

## Antes de empezar

- El proveedor tiene que estar cargado (**Compras → Proveedores**).
- Para cargar la factura con productos, los productos tienen que existir en el catálogo.

## Primero: recibir la mercadería

Cuando llega el pedido, cargá el remito para que el stock suba:

1. Andá a **Compras → Remitos de Compra** y hacé clic en **Nuevo remito**.
2. Elegí el **Proveedor**, el **Almacén destino** y la **Fecha**.
3. Agregá los productos con las cantidades recibidas. Si el producto maneja lotes, cargá **Lote** y **Vencimiento**.
4. Guardalo: el stock sube en ese almacén.

::: tip Usuarios de depósito
Si el remito lo carga alguien con rol de depósito, queda **pendiente de confirmación** y el stock entra cuando un administrador lo confirma. Ver [Recibir mercadería](./recepcion-de-mercaderia).
:::

## Pasos para la factura

1. Andá a **Compras → Facturas** y hacé clic en **Nueva factura**.
2. **Comprobante:**
   - **Proveedor** y **Número**, tal como figura en el papel (por ejemplo `0003-00004521`).
   - **Tipo**: Factura, N. crédito, N. débito u Otro, y la **letra** (A, B, C o M).
   - **Fecha**, **Vencimiento** y, si la computás para IVA en otro mes, la fecha de **Imputación**.
   - **Moneda**: si la factura es en dólares, elegí USD y revisá la **cotización** (el botón **Dólar de hoy** la trae sola).
3. **Ítems.** Elegí el modo de carga:
   - **Con productos**: una línea por producto con cantidad, costo unitario, descuento e IVA. Si el costo facturado es distinto del que tiene el producto, aparece un aviso debajo de la línea.
   - **Solo totales**: cargás el neto gravado y el IVA por alícuota, sin detallar productos.
4. **Otros tributos** (si la factura los trae): percepciones de IVA o Ingresos Brutos, impuestos internos u otros. Suman al total.
5. **Pago:**
   - **Cuenta corriente**: la factura queda como deuda, para pagarla después con una orden de pago.
   - **Contado**: elegí la forma de pago. Igual figura en la cuenta corriente del proveedor.
6. Revisá el resumen de la derecha (netos e IVA por alícuota, total) y hacé clic en **Guardar factura**.
7. Si algún costo cambió, el sistema te muestra los productos afectados y te deja elegir cuáles actualizar. Con **mantener margen**, el precio de venta acompaña al costo nuevo.

![Factura A de Distribuidora del Centro: yerba, aceite y café](/capturas/compras/factura-compra.png)

::: tip Si tenés que salir a la mitad
Mientras cargás, el formulario se guarda solo («Borrador guardado · se restaura si salís»). Al volver a **Nueva factura**, lo encontrás donde lo dejaste.
:::

## Qué pasa después

- La factura aparece en **Compras → Facturas** con su saldo pendiente.

  ![Listado de facturas de compra](/capturas/compras/facturas-lista.png)

- La deuda se suma a la cuenta corriente del proveedor (**Compras → Ctas. Ctes.**).
- Entra al **Libro IVA Compras** del mes de imputación. Ver [Sacar el libro IVA](/fiscal/libro-iva).
- **El stock no cambia**: la mercadería entra con el remito.
- Para pagarla, abrí la factura y hacé clic en **Pagar**, o seguí [Pagar a un proveedor](./orden-de-pago).

## Errores comunes

**«Elegí el proveedor»**
: El proveedor es obligatorio. Si no existe, crealo primero en **Compras → Proveedores**.

**«El número es requerido»**
: Copiá el número del comprobante del proveedor, con el punto de venta.

**El stock no subió**
: La factura no mueve stock. Cargá el remito de compra (ver arriba).

## Ver también

- [Notas de crédito y débito de proveedores](./notas-de-credito-y-debito)
- [Pagar a un proveedor](./orden-de-pago)
- [Actualizar precios](/catalogo/actualizar-precios)
