# Abonos: facturación recurrente

::: info Requiere
Módulo **Ventas** · rol administrador o vendedor.
:::

Un **abono** genera automáticamente la misma factura cada semana, mes o año: una cuota, un servicio de reparto o un alquiler. Cada factura se crea en **borrador**, así que la revisás antes de emitirla.

## Crear un abono

1. Andá a **Ventas → Abonos** y hacé clic en **Nuevo abono**.
2. Escribí el **Nombre del abono** (por ejemplo, «Reparto a domicilio mensual») y elegí el **Cliente**.
3. Elegí el **Tipo de comprobante**, la **Condición de cobro** y, si lleva productos con stock, el **Depósito de stock**.
4. Elegí la **Frecuencia**: **Semanal**, **Mensual**, **Bimestral**, **Trimestral**, **Semestral** o **Anual**. Para las mensuales o más largas, indicá el **Día del mes (1-28)**.
5. Indicá la fecha de la **Primera factura** y, si el abono termina, cuándo **Finaliza (opcional)**.
6. Agregá los ítems con **Agregar ítem**: producto, cantidad, precio e IVA.
7. Elegí las opciones:
   - **Usar precio de lista al generar**: cada factura toma el precio actual del producto. Si lo dejás destildado, se usa siempre el precio fijado en el abono.
   - **Descontar stock al emitir**: la factura descuenta stock cuando la emitís.
8. Si querés, escribí **Notas (van en cada factura)** y hacé clic en **Crear abono**.

![Abono de reparto mensual de Almacén Don Pepe](/capturas/ventas/abono-formulario.png)

## Qué pasa después

- En la fecha de cada factura, el sistema la genera **en borrador** en **Ventas → Facturas**. Abrila, revisala y emitila como cualquier otra.
- Si el cliente está **inactivo**, el abono se pausa solo.
- Pasada la fecha de finalización, el abono se desactiva.

## Administrar los abonos

En **Ventas → Abonos** ves cada abono con su **Frecuencia**, la **Próxima factura** y cuántas facturas lleva **Generadas**.

![Abonos](/capturas/ventas/abonos-lista.png)

Con los íconos de la derecha de cada abono:

- **Generar factura ahora**: crea la factura en borrador en el momento, sin cambiar la fecha de la próxima. Sirve para adelantar una cuota.
- **Pausar** / **Reactivar**: suspende la generación sin borrar el abono.
- **Editar**: cambiá precios, ítems o frecuencia. Afecta las facturas que se generen desde ese momento.

## Errores comunes

**«Agregá al menos un ítem»**
: El abono necesita al menos un producto o servicio.

**«Seleccioná un cliente»**
: Elegí a quién se le factura.

**No se generó la factura del mes**
: Revisá que el abono esté activo y que el cliente no esté inactivo. Podés generarla a mano con **Generar factura ahora**.

## Ver también

- [Facturar una venta](./facturar-una-venta)
- [Dar de alta un cliente](./clientes)
