# Presupuestos y órdenes de pedido

::: info Requiere
Módulo **Ventas** · crear y editar: rol administrador o vendedor · eliminar presupuestos: administrador.
:::

Dos comprobantes para vender **antes** de facturar:

| | Presupuesto | Orden de pedido |
|---|---|---|
| Para qué sirve | Cotizar: el cliente todavía no compró. | Registrar una venta cerrada que se factura después, o que no lleva factura en el momento. |
| Mueve stock | No. | **Sí**, desde que se crea: descuenta o reserva. |
| Cuenta corriente | No. | Sí, si la venta es a cuenta corriente o a plazo. |
| Se cobra | No. | Sí, desde la propia orden. |
| Es fiscal | No. | No. La factura se genera después, desde la orden. |

El circuito completo es **presupuesto → orden de pedido → factura**, pero podés empezar por cualquiera de los dos.

## Hacer un presupuesto

1. Andá a **Ventas → Presupuestos** y hacé clic en **Nuevo presupuesto**.
2. **Cliente:** opcional. Sin cliente, el presupuesto es para **Consumidor Final**.
3. **Válido hasta:** la fecha en que vence la oferta. Pasada esa fecha, el presupuesto pasa solo a *Vencido*.
4. **Condición de venta** y **Moneda**. En dólares, la cotización se aplica al momento del pago.
5. **Ítems.** Elegí el producto o escribí solo una **Descripción**: el presupuesto acepta ítems de texto libre, como un servicio a medida. Completá cantidad, precio unitario e IVA.
6. **Notas internas:** condiciones de pago, aclaraciones o vigencia.
7. Hacé clic en **Crear presupuesto**. Queda en *Borrador*.

![Presupuesto de reposición mensual para Almacén Don Pepe](/capturas/ventas/presupuesto-formulario.png)

### Seguir el presupuesto

Desde el detalle del presupuesto:

- **PDF** y **Enviar** (por mail al cliente).
- **Editar:** solo mientras está en *Borrador*.
- **Cambiar estado:** llevá el seguimiento con **Marcar como enviado**, **Marcar como aceptado**, **Marcar como rechazado** o **Marcar como vencido**. La barra de arriba muestra en qué paso está (*Borrador → Enviado → Aceptado*).

![Presupuesto enviado al Bar El Faro, con el menú para cambiar de estado](/capturas/ventas/presupuesto-detalle.png)

Un presupuesto *Rechazado* o *Convertido* ya no cambia de estado.

## Pasar un presupuesto a orden de pedido

1. En el detalle del presupuesto (en *Borrador*, *Enviado* o *Aceptado*), hacé clic en **Generar orden de pedido**.
2. Se abre **Nueva Orden de Pedido (desde PRES-…)** con el cliente, los ítems, la condición de venta y las notas del presupuesto. Revisá cantidades y precios.
3. Seguí con el paso 3 de [Hacer una orden de pedido](#hacer-una-orden-de-pedido).

El presupuesto pasa a *Convertido* y muestra la orden en **Documentos relacionados → Órdenes de pedido generadas**.

## Hacer una orden de pedido

1. Andá a **Ventas → Órdenes de Pedido** y hacé clic en **Nueva Orden**.
2. Elegí el diseño de carga: **Clásico**, **Carga rápida** o **Mostrador** (para vender con lector de código de barras y cobrar en el momento). Son los mismos que en la factura: ver [Facturar una venta](./facturar-una-venta).
3. **Cliente:** opcional. Sin cliente, la orden es a **Consumidor Final** y solo puede ser de contado.
4. Cargá los ítems.
5. **Fecha de entrega (opcional)** y **Condición de venta**.
6. **Descontar stock al crear:**
   - Tildado: el stock se descuenta al crear la orden y se genera un remito ya *Entregado*.
   - Destildado: el stock queda **reservado** y se entrega después con un remito.

   Si tenés más de un depósito, elegí cuál en **Depósito donde descontar** (o **Depósito donde reservar**).
7. Elegí cómo guardar:

   | Botón | Qué hace |
   |---|---|
   | **Crear orden** | Queda en *Borrador*: editable y sin cobrar. |
   | **Crear y confirmar** | La confirma: genera el remito y la deja lista para cobrar o facturar. |

::: warning La orden mueve stock aunque esté en borrador
A diferencia de la factura, la orden **descuenta o reserva stock** y, si es a cuenta corriente, **suma la deuda** apenas se crea, incluso en *Borrador*. Si la venta se cae, cancelá la orden (o eliminala si está en borrador) para que todo vuelva atrás.
:::

::: tip Vender sin internet
La orden de pedido es el único comprobante que se puede cargar **sin conexión**. Queda guardada en el equipo y se sube sola cuando vuelve internet. Las que esperan subirse se ven en **Ventas → Ventas pendientes**.
:::

## Confirmar, cobrar y entregar

Desde el detalle de la orden:

![Orden de pedido confirmada, con un cobro parcial por transferencia](/capturas/ventas/orden-pedido-detalle.png)

- **Cambiar estado → Confirmar orden:** si la creaste en borrador. Al confirmarla se genera el remito.
- **Registrar pago** o **Cobrar con MP:** con la orden confirmada (después de facturarla, el saldo se sigue cobrando con **Registrar pago**). Se cobra igual que una factura, en uno o varios pagos (ver [Cobrar una factura](./cobrar-una-factura)). El estado pasa a *Pago parcial* o *Pagada*.
- **Remitos / Entregas:** con stock reservado, el remito queda *Pendiente*. Usá **Entregar todo** cuando el cliente retira, o abrí el remito para registrar una entrega parcial (ver [Remitos y entrega de mercadería](./remitos)).
- **Nuevo pedido:** arma una orden nueva igual a esta, útil para pedidos que se repiten.
- **Cambiar estado → Cancelar orden:** devuelve el stock y revierte la cuenta corriente.

## Facturar la orden

1. En el detalle de la orden, hacé clic en **Generar factura**.
2. Revisá el **Tipo de factura a generar**. Viene propuesto según la condición fiscal de tu empresa y del cliente (o el tipo fijado en la configuración), igual que al facturar. Si la orden no tiene cliente, se factura a **Consumidor Final** con Factura C (o con el tipo fijado en la configuración).

   ![Ventana para generar la factura desde la orden de pedido](/capturas/ventas/orden-pedido-facturar.png)
3. Hacé clic en **Generar factura**.

La factura se crea **emitida**, con los mismos ítems, y la orden pasa a *Facturada*. La factura **no** vuelve a mover stock ni cuenta corriente (eso ya lo hizo la orden), y los cobros de la orden pasan a la factura. Para pedir el CAE, abrí la factura y usá **Más → Emitir a ARCA**.

::: tip Si quedó saldo al facturar
El saldo se sigue cobrando con **Registrar pago** en la orden o con **Registrar cobro** en la factura: es el mismo cobro y aparece en los dos comprobantes. Cuando se completa, la factura queda *Pagada*.
:::

## Errores comunes

**«Solo se pueden editar presupuestos en borrador»** / **«Solo se pueden editar órdenes de pedido en borrador»**
: Ya cambió de estado. Si hace falta corregirlo, generá uno nuevo.

**«Debe confirmar la orden antes de registrar un pago»**
: La orden está en *Borrador*: usá **Cambiar estado → Confirmar orden**.

**«Algunos ítems no tienen producto asignado.»**
: La orden tiene ítems de texto libre (por ejemplo, copiados de un presupuesto). Editá la orden y asigná un producto a cada ítem: la factura solo acepta productos del catálogo.

**«Una venta a cuenta corriente requiere seleccionar un cliente»**
: Sin cliente la orden es a Consumidor Final y no puede ir a cuenta corriente. Elegí un cliente o cambiá la condición de venta.

**«No se puede registrar un pago en una orden cancelada»**
: La orden se canceló: no tiene nada para cobrar.

**«La orden ya está pagada»**
: No le queda saldo pendiente.

## Ver también

- [Vender sin conexión](./ventas-sin-conexion)
- [Facturar una venta](./facturar-una-venta)
- [Remitos y entrega de mercadería](./remitos)
- [Cobrar una factura](./cobrar-una-factura)
- [Glosario](/referencia/glosario)
