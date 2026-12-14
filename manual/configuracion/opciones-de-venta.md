# Recargo por horario, mayúsculas y aviso de precios

::: info Requiere
Rol administrador.
:::

Tres ajustes de **Sistema → General → Operaciones** que cambian cómo se carga una venta.

## Recargo por horario

Para cobrar un porcentaje extra en cierta franja horaria, por ejemplo de noche.

1. Abrí **Operaciones → Recargo por horario**.
2. Tildá **Aplicar recargo por horario**.
3. Indicá la franja con **Desde** y **Hasta**, y el **Recargo** en %.
4. Hacé clic en **Guardar**.

![Recargo por horario](/capturas/config/recargo-horario.png)

Dentro de esa franja, al agregar un producto a una factura o a una orden de pedido, el precio unitario ya viene recargado. **No cambia el precio de lista** del producto. Si el recargo está corriendo en ese momento, la pantalla avisa «Ahora mismo el recargo está activo.».

La franja puede pasar la medianoche (por ejemplo, de 22:00 a 06:00).

## Textos en mayúscula

Si activás **Guardar textos en mayúscula** en **Operaciones → Textos en mayúscula**, se guardan en mayúscula los nombres de productos, rubros, categorías, marcas, depósitos, cajas, cuentas bancarias, tarjetas y motivos de caja, además de los domicilios y localidades. Rige para las altas, las ediciones y las importaciones.

Las notas, observaciones, descripciones largas, emails y SKU no cambian. Los nombres de clientes y proveedores van siempre en mayúscula, con la opción activada o no.

- Al guardar la opción, también se pasan a mayúscula los datos ya cargados. El sistema dice cuántos registros cambió.
- Si después la desactivás, lo que ya está en mayúscula **no vuelve** a minúscula.

## Aviso de precio desactualizado

En **Operaciones → Precios** definís cuándo se marca un precio como viejo en las órdenes de pedido:

- **Aviso naranja**: el precio no se actualiza hace más de esa cantidad de días.
- **Aviso rojo**: el precio está muy desactualizado y necesita atención.

El número del aviso naranja tiene que ser menor que el del rojo.

## Errores comunes

**«El recargo debe ser mayor a 0 y hasta 100 %»**
: Escribí un porcentaje entre 1 y 100.

**«El horario de inicio y fin no pueden ser iguales»**
: La franja necesita un horario de inicio y uno de fin distintos.

**«El umbral naranja debe ser menor que el rojo»**
: Revisá los días de los dos avisos.

## Ver también

- [Impresión de comprobantes y envío por correo](./impresion-y-correo)
- [Configuración inicial](/primeros-pasos/configuracion-inicial)
