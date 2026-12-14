# Proveedores y su cuenta corriente

::: info Requiere
Módulo **Compras** · rol administrador o compras.
:::

## Dar de alta un proveedor

1. Andá a **Compras → Proveedores** y hacé clic en **Nuevo proveedor**.
2. Escribí el **CUIT** y hacé clic en **Buscar en ARCA** para traer nombre, condición de IVA y domicilio. Si no tiene CUIT, completá el **Nombre / Razón Social** a mano.
3. Elegí la **Condición frente al IVA**. Si es responsable inscripto, el crédito fiscal de sus facturas entra al Libro IVA Compras. Si no lo es, sus comprobantes no generan crédito fiscal.
4. Completá el contacto y, si querés, las **Notas internas** (condiciones de pago, plazos de entrega).
5. Hacé clic en **Crear proveedor**.

También podés cargar muchos juntos con **Importar CSV**: solo **nombre** es obligatorio, y si el CUIT ya existe se actualiza ese proveedor.

## La ficha del proveedor

En **Compras → Proveedores**, hacé clic en un proveedor:

- Arriba: **Deuda actual**, **Comprado 12 meses**, **Facturas pendientes** con el próximo vencimiento y **Última compra**.
- **Resumen**: la deuda por antigüedad (**Por vencer**, **1 – 30 días**, **31 – 60 días**, **+60 días**) y los últimos movimientos.
- Pestañas con sus **Facturas**, **Órdenes de pago**, **Productos** (qué le comprás y a qué precio) y **Retenciones**.
- Botones para **Llamar**, escribirle por **WhatsApp** o ver la dirección en el **Mapa**.

![Ficha de Distribuidora del Centro](/capturas/compras/proveedor-ficha.png)

Desde la ficha podés ir a **Cuenta Corriente** o hacer clic en **Nueva orden de pago** para [pagarle](./orden-de-pago).

## La cuenta corriente del proveedor

Andá a **Compras → Ctas. Ctes.** y elegí el proveedor, o usá **Cuenta Corriente** desde su ficha. Arriba ves el **Saldo total en pesos** y si **Debemos al proveedor** o el saldo está **A favor nuestro**.

![Cuenta corriente de Distribuidora del Centro](/capturas/compras/proveedor-cuenta.png)

La pantalla tiene tres pestañas:

- **Movimientos**: todo lo que pasó, con filtros por tipo (**Factura**, **Nota Crédito**, **Pago**, **Retención**, **Ajuste**…) y por fecha. **Exportar** lo baja a Excel.
- **Cuenta Corriente**: las facturas que se deben y los créditos disponibles, para imputarlos entre sí.
- **Cheques**: los cheques que le entregaste.

### Qué genera movimientos

| Operación | Efecto |
|---|---|
| Factura o nota de débito de compra | Suma a lo que le debemos. |
| Nota de crédito de compra | Resta lo que le debemos. |
| Orden de pago | Resta lo que le debemos. Si no cancela facturas, queda como pago a cuenta. |
| Retención practicada | Resta lo que le debemos. |

### Cancelar una factura con una nota de crédito o un pago a cuenta

1. Abrí la pestaña **Cuenta Corriente**.
2. Tildá la factura a cancelar y la nota de crédito o el pago a cuenta que la paga. Abajo se ve cuánto se aplica y la **Diferencia**.
3. Si los créditos superan la factura, hacé clic en **Ajustar créditos a las facturas** o editá el importe de cada crédito.
4. Hacé clic en **Ajustar**.

La imputación queda en **Imputaciones realizadas**, al pie. Un administrador puede eliminarla: la factura y el crédito vuelven a quedar como estaban.

### Corregir el saldo a mano

Para una diferencia de redondeo o de cambio:

1. Hacé clic en **Nuevo ajuste**.
2. Elegí **Débito (le debemos más)** o **Crédito (a favor)**.
3. Escribí el **Importe (ARS)** y el **Motivo**, y hacé clic en **Registrar ajuste**.

Queda registrado como una nota interna en la cuenta del proveedor.

## Errores comunes

**«Ya existe un proveedor con este CUIT en tu empresa»**
: Ya está cargado. Buscalo en la lista por el CUIT.

**«Los créditos superan lo que se cancela: bajá el importe de algún crédito»**
: Estás aplicando más de lo que debe la factura. Usá **Ajustar créditos a las facturas**.

**«Sin cotización disponible para imputar en pesos»**
: Hay comprobantes en dólares y no se pudo obtener la cotización del día. Probá de nuevo en unos minutos.

## Ver también

- [Notas de crédito y débito de proveedores](./notas-de-credito-y-debito)
- [Cargar una factura de compra](./factura-de-compra)
- [Pagar a un proveedor](./orden-de-pago)
- [Recibir mercadería](./recepcion-de-mercaderia)
