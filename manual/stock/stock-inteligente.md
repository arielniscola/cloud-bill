# Stock Inteligente: qué reponer

::: info Requiere
Módulo **Stock Inteligente** · rol administrador, vendedor, finanzas o compras.
:::

**Stock Inteligente** mira cuánto vendés de cada producto y te dice cuáles se van a quedar sin stock pronto, cuánto conviene reponer y cuáles no se mueven.

## Ver el análisis

Andá a **Catálogo → Inteligente**. Arriba elegí el almacén y el período de ventas a considerar (**Últimos 7 días** a **Últimos 90 días**).

![Stock Inteligente](/capturas/stock/inteligente.png)

Las tarjetas resumen:

- **Críticos**: se agotan antes de lo que tardás en reponer.
- **En alerta**: se acercan a ese punto.
- **Stock muerto**: hace mucho que no se venden.
- **Capital total**: el valor de todo el inventario, al costo.
- **Capital inmovilizado**: la parte que está en stock muerto.

Para cada producto, la tabla muestra:

| Columna | Qué es |
|---|---|
| **Disponible** | Stock menos lo reservado. |
| **Ventas/día** | Promedio de unidades vendidas por día en el período. |
| **Días hasta 0** | En cuántos días se agota al ritmo actual. «Sin ventas» si no se vendió en el período. |
| **Stock recom.** | Cuánto comprar para cubrir el stock de seguridad. |
| **Costo recom.** | Lo que cuesta esa compra. |
| **Riesgo** | **Crítico**, **Alerta**, **OK**, **Sin datos** o **Muerto**. |

Usá las pestañas (**Críticos**, **Alertas**, **Stock muerto**…) para ver un grupo por vez. La lista de **Críticos** es tu pedido a los proveedores de esta semana.

## Configurarlo

En **Sistema → General → Stock** definís dos valores:

- **Stock de seguridad** (días de cobertura): cuántos días de venta querés tener siempre. Un producto es crítico si dura menos que eso y está en alerta si dura menos que el doble. De entrada, 14 días.
- **Stock muerto** (días sin ventas): a partir de cuántos días sin vender un producto se considera muerto. De entrada, 90 días.

## Cómo leerlo

- **Sin datos** no es un problema: el producto no se vendió en el período elegido. Probá con un período más largo.
- Un producto **Muerto** con mucho capital inmovilizado es candidato a promoción o a no volver a comprarlo.
- El análisis usa las ventas cargadas en el sistema. Si empezaste hace poco, los números mejoran con el tiempo.

## Ver también

- [Reportes: valorización de stock](../reportes/#valorizacion-de-stock)
- [Recibir mercadería](../compras/recepcion-de-mercaderia)
