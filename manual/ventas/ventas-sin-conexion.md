# Vender sin conexión

::: info Requiere
Módulo **Ventas** · rol administrador, vendedor o finanzas · haber entrado al sistema al menos una vez con conexión en esa computadora.
:::

Si se corta internet, podés seguir vendiendo con **órdenes de pedido**. Quedan guardadas en la computadora y suben solas al servidor cuando vuelve la conexión.

::: warning Sin conexión no hay factura electrónica
Sin internet no se puede pedir el CAE a ARCA, así que **no se pueden hacer facturas**. Lo que se vende sin conexión se registra como orden de pedido; después se factura desde ella. Ver [Presupuestos y órdenes de pedido](./presupuestos-y-pedidos).
:::

## Cuando se corta la conexión

Arriba aparece una franja naranja: **Sin conexión.** Dice de cuándo son los datos guardados (precios, stock y clientes) y que no se puede facturar en ARCA. Las pantallas que no funcionan sin conexión se ven atenuadas.

## Vender

1. Andá a **Ventas → Órdenes de Pedido** y hacé clic en **Nueva Orden**.
2. Cargala como siempre: cliente, productos y cobro.
3. Guardala. El sistema avisa «Venta guardada sin conexión» con un número provisional `OFF-…`.

El stock guardado en la computadora se descuenta en el momento. El cobro se registra cuando la venta sube.

## Cuando vuelve la conexión

Las ventas suben solas y toman su número definitivo. Para verlas o subirlas a mano, andá a **Ventas → Ventas pendientes**:

- **Subir esta venta** la manda en el momento.
- **Descartar y devolver el stock** la borra de la computadora, si se cargó por error.

![Ventas pendientes de subir](/capturas/ventas/ventas-pendientes.png)

Cuando no queda nada por subir, la pantalla dice «No hay ventas pendientes».

::: danger No borres los datos del navegador
Hasta que suban, las ventas existen **solo en esa computadora**. No borres los datos del navegador ni uses otra computadora para buscarlas. Si cerrás sesión con ventas pendientes, el sistema te avisa; no se pierden, pero siguen sin subir hasta que vuelvas a entrar en esa misma computadora con conexión.
:::

## Errores comunes

**«No se pudo subir. Mirá el detalle del error.»**
: El servidor rechazó la venta (por ejemplo, un producto que se dio de baja). Revisá el detalle en **Ventas pendientes** y, si no se puede corregir, descartala y cargala de nuevo con conexión.

**«Sin conexión no se pueden editar órdenes ya guardadas»**
: Esperá a que vuelva la conexión para modificar una orden que ya estaba en el servidor.

**Los precios no son los últimos**
: Sin conexión se usan los precios guardados la última vez que hubo conexión. La franja de arriba dice de cuándo son.

## Ver también

- [Presupuestos y órdenes de pedido](./presupuestos-y-pedidos)
- [Facturar una venta](./facturar-una-venta)
