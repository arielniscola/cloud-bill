# Emitir una nota de crédito

::: info Requiere
Módulo **Ventas** · rol administrador o vendedor · para mandarla a ARCA: la factura de origen tiene que tener **CAE**.
:::

La nota de crédito (NC) corrige una factura ya emitida: mercadería devuelta, un precio mal cobrado o una venta que hay que anular. Siempre se hace **desde la factura de origen**, y la NC queda vinculada a ella.

::: tip ¿Anular o hacer una nota de crédito?
Una factura que ya tiene **CAE** de ARCA no se puede anular: se revierte con una nota de crédito por el total. **Anular factura** solo aparece en facturas sin CAE y sin cobros.
:::

## Antes de empezar

- La factura tiene que estar **Emitida**, **Autorizada**, **Parcialmente Pagada** o **Pagada**. Un borrador no lleva NC: se edita o se elimina.
- Tené a mano qué se devuelve y en qué cantidad.

## Pasos

1. Andá a **Ventas → Facturas** y abrí la factura que querés corregir.
2. Hacé clic en **Más → Generar nota de crédito**.
3. Se abre **Nueva Nota de Crédito** ya completa con los datos de la factura:
   - **Cliente** y **Tipo de comprobante**: la letra de la NC es la misma que la de la factura (una Factura B lleva Nota de Crédito B).
   - **Comprobante de origen**: la factura de la que partiste.
   - **Ítems**: todos los de la factura, con sus cantidades y precios.
   - **Notas**: «NC por Factura B …», para que se lea en el comprobante.
4. **Dejá solo lo que se devuelve.** Borrá con el tachito los ítems que no vuelven y corregí las cantidades. En el ejemplo, la clienta devolvió 2 de los 4 yogures que compró:

   ![Nota de crédito por 2 yogures, con la factura de origen elegida](/capturas/ventas/nc-formulario.png)
5. Revisá el **Total** en el resumen de la derecha.
6. Opcional, si la factura ya estaba cobrada y es de contado: tildá **Registrar devolución al crear** para devolver el dinero en el mismo paso. Si no, lo hacés después desde la NC (ver [Devolver el dinero](#devolver-el-dinero)). Si la factura tenía saldo, dejalo destildado: la NC se aplica sola a ese saldo.
7. Elegí cómo guardar:

   | Botón | Qué hace |
   |---|---|
   | **Crear y emitir** | Emite la NC, sin pedir CAE. |
   | **Crear y facturar en ARCA** | Emite la NC y obtiene el **CAE** en un solo paso. Usalo si la factura de origen tiene CAE. |
   | **Guardar borrador** | La guarda sin efectos, para terminarla después. |

::: tip Descuento de precio sin devolución de mercadería
Si la NC solo corrige un precio y no vuelve nada al depósito, cargala con un producto **no inventariado**, por ejemplo uno llamado «Bonificación». Esos productos no mueven stock. Ver [Dar de alta un producto](/catalogo/alta-de-producto).
:::

## Qué pasa después

Lo que hace la NC depende de si la factura de origen tenía saldo pendiente:

| La factura de origen… | Qué hace la NC |
|---|---|
| **Tenía saldo** (no estaba cobrada del todo) | Se **aplica sola** a esa factura y le descuenta el saldo. Si la NC cubre todo lo pendiente, la factura queda *Pagada*. |
| **Ya estaba cobrada** | Queda con saldo a favor del cliente: le **devolvés el dinero** o lo usás para cobrarle otra factura. |

Además:

- **Cuenta corriente:** si la venta era a cuenta corriente, la NC baja la deuda del cliente.
- **Stock:** la mercadería vuelve al depósito de la factura de origen cuando la NC queda **saldada** (devuelta o aplicada por completo). Mientras tenga saldo pendiente, el stock no cambia.
- Cuando la NC se aplica a la factura, la factura la muestra en **Documentos relacionados → Notas de crédito aplicadas**. La NC enlaza siempre a su factura en **Comprobante de origen**.

![Nota de crédito emitida, pendiente de devolución](/capturas/ventas/nc-detalle.png)

## Devolver el dinero

Cuando la NC queda con saldo, el botón principal de su detalle es **Registrar devolución**.

1. Abrí la NC desde **Ventas → Facturas**.
2. Hacé clic en **Registrar devolución**.
3. Completá el **Monto a devolver** (viene con el total pendiente) y el **Método de pago**: efectivo (elegí la caja de la que sale), transferencia (la cuenta bancaria), tarjeta, Mercado Pago o cheque.

   ![Ventana para registrar la devolución de la nota de crédito](/capturas/ventas/nc-devolucion.png)
4. Hacé clic en **Confirmar devolución**.

La devolución genera un recibo y **sale** de la caja o de la cuenta bancaria elegida. Si devolvés todo, la NC queda *Pagada* y la mercadería vuelve al stock.

::: tip Usar la NC para cobrar otra factura
En lugar de devolver el dinero, podés usar el crédito al cobrarle otra factura al mismo cliente: en la ventana de cobro elegí **Saldo a favor** y la NC. Ver [Cobrar una factura](./cobrar-una-factura).
:::

::: warning Aprobación del dueño
Si tu empresa tiene un usuario **Dueño**, la devolución de una NC y la anulación de una NC pueden quedar **pendientes de aprobación**. Se ejecutan cuando el Dueño las aprueba.
:::

## Nota de débito

Para sumar un cargo a una factura (intereses, un flete que faltó, una diferencia de precio) el camino es el mismo: **Más → Generar nota de débito**. La nota de débito se cobra como una factura y, si la venta es a cuenta corriente, suma deuda.

## Errores comunes

**No aparece «Generar nota de crédito»**
: La factura es un borrador o está *Cancelada* (anulada), o el comprobante que abriste ya es una nota de crédito o de débito.

**«Seleccioná el comprobante de origen»**
: Toda NC necesita una factura de origen. Si la creaste desde cero, elegila en **Comprobante de origen**.

**«Sin facturas disponibles para este cliente»**
: El cliente no tiene facturas emitidas. Revisá que elegiste el cliente correcto.

**«El comprobante de origen debe estar autorizado por ARCA (con CAE) antes de emitir la nota.»**
: ARCA solo acepta una NC si la factura de origen tiene CAE. Pedí primero el CAE de la factura con **Emitir a ARCA**, o emití la NC sin CAE con **Crear y emitir**.

**«La nota de crédito ya fue devuelta»**
: La NC ya no tiene saldo: se devolvió o se aplicó por completo.

## Ver también

- [Facturar una venta](./facturar-una-venta)
- [Cobrar una factura](./cobrar-una-factura)
- [Cuenta corriente de un cliente](./cuenta-corriente)
- [Glosario](/referencia/glosario)
