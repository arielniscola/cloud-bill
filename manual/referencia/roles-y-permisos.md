# Roles, permisos y aprobaciones del Dueño

Cada usuario tiene un **rol**, y el rol define qué menús ve y qué puede hacer. Los usuarios y sus roles están en **Sistema → General → Usuarios**.

## Qué ve cada rol

| Menú | Dueño y Administrador | Vendedor | Finanzas | Compras | Depósito |
|---|:-:|:-:|:-:|:-:|:-:|
| Ventas: facturas, pedidos, presupuestos, remitos y clientes | ✓ | ✓ | ✓ | | ✓ |
| Recibos, cuentas corrientes, abonos y notas internas | ✓ | ✓ | ✓ | | |
| Productos, inventario, transferencias, conteo y lotes | ✓ | ✓ | ✓ | ✓ | ✓ |
| Lista de precios, rubros, marcas, categorías, movimientos y Stock Inteligente | ✓ | ✓ | ✓ | ✓ | |
| Compras: proveedores, facturas, remitos de compra, retenciones y órdenes de pago | ✓ | | ✓ | ✓ | |
| Recepción de mercadería (Catálogo → Stock) | | | | | ✓ |
| Finanzas: cajas, bancos, cheques, tarjetas e IVA | ✓ | | ✓ | | |
| Reportes | ✓ | | ✓ | | |
| Sistema (configuración y usuarios) y campos personalizados | ✓ | | | | |

En resumen:

- **Administrador**: maneja todo el sistema, incluida la configuración.
- **Dueño**: lo mismo que el administrador y, además, aprueba las acciones protegidas que piden los demás (ver abajo).
- **Vendedor**: mostrador y ventas: facturas, presupuestos, clientes, cobros y productos.
- **Finanzas**: cajas, bancos, cheques, IVA, cuentas corrientes y reportes, además de ventas y compras.
- **Compras**: proveedores, facturas de compra, órdenes de pago y catálogo.
- **Depósito**: remitos, recepción de mercadería y consulta de stock. No ve cuentas corrientes, precios ni recibos. Los demás roles reciben la mercadería desde **Compras → Remitos de Compra**.

Además, cada empresa ve solo los **módulos** de su plan: si falta un menú para todos los usuarios, el plan no lo incluye.

::: tip Crear usuarios
Los usuarios nuevos los da de alta el soporte del sistema. Si necesitás uno, pedilo indicando el nombre, el email y el rol.
:::

## Aprobaciones del Dueño

Si la empresa tiene al menos un usuario **Dueño** activo, algunas acciones de los demás usuarios no se ejecutan directo: quedan como **solicitud** hasta que el Dueño las aprueba. Sirve para que nadie anule una venta o un recibo sin que el Dueño se entere.

### Qué acciones necesitan aprobación

El Dueño elige cuáles en **Sistema → General → Aprobaciones**, entre:

- Anular factura
- Eliminar borrador de factura
- Anular o eliminar nota de crédito / débito
- Devolución de nota de crédito
- Anular remito
- Anular remito de compra
- Anular recibo
- Anular movimiento de caja

Lo que hace el propio Dueño se ejecuta directo y queda en el historial.

### Pedir una aprobación

1. Hacé la acción como siempre (por ejemplo, **Anular** en una factura).
2. Se abre **Requiere aprobación del Dueño**. Escribí el **motivo** (es obligatorio) y hacé clic en **Enviar solicitud**.
3. El comprobante queda **bloqueado** hasta que el Dueño responda: no se puede cobrar, anular ni modificar.

Tus pedidos y su estado los ves en **Aprobaciones**, desde la campana de arriba a la derecha.

### Aprobar o rechazar

1. Cuando hay pedidos, la campana muestra **Aprobaciones pendientes**. Hacé clic para ir a **Aprobaciones**.
2. Revisá quién lo pidió, el motivo y, con **Ver comprobante**, el documento.
3. Elegí:
   - **Aprobar y ejecutar**: la acción se ejecuta en ese momento, en tu nombre.
   - **Rechazar solicitud**: la acción no se ejecuta y el comprobante se desbloquea.

   En los dos casos podés dejar un **Comentario (opcional)** para quien lo pidió.

Con **Activar avisos en este dispositivo**, el Dueño recibe una notificación en el celular o la computadora cada vez que llega un pedido.

::: warning Sin Dueño no hay control
Si la empresa no tiene ningún usuario Dueño activo, las acciones protegidas se ejecutan directo, como en cualquier otro rol con permiso.
:::

## Errores comunes

**No veo un menú que otro usuario sí ve**
: Tu rol no tiene acceso. Pedile al administrador que te cambie el rol, si corresponde.

**«Ya hay una solicitud de aprobación pendiente para este comprobante.»**
: Alguien ya pidió aprobación sobre ese comprobante. Esperá a que el Dueño responda.

**«Este comprobante tiene una solicitud de aprobación pendiente. No se puede modificar hasta que el Dueño la resuelva.»**
: El comprobante está bloqueado mientras el pedido espera respuesta.

**No aparece Aprobaciones en la configuración**
: Solo la ve un usuario con rol Dueño.

## Ver también

- [Configuración inicial](../primeros-pasos/configuracion-inicial)
- [Glosario](./glosario)
