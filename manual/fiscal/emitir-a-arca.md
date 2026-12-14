# Emitir facturas ante ARCA

::: info Requiere
Módulo **Ventas** · configuración de ARCA cargada · modo formal · conexión a internet.
:::

Una factura electrónica es válida cuando ARCA le da el **CAE**. Lo normal es pedirlo al crear la factura, con **Crear y facturar en ARCA**. Pero puede quedar una factura **Sin CAE**: si se cortó internet, si ARCA no respondía o si se creó con **Crear y emitir**. Esta página explica cómo pedir el CAE después.

## Una factura

1. Abrí la factura. En la columna **Emisión** del listado figura como **Sin CAE**.
2. En el menú **⋯**, elegí **Emitir a ARCA** y confirmá.
3. Si ARCA la aprueba, la factura queda **Autorizada**, con su CAE y vencimiento impresos.

## Varias facturas juntas

1. Andá a **Ventas → Facturas** y hacé clic en **Pendientes de ARCA**. El número indica cuántas facturas formales esperan CAE.
2. Tildá las facturas que querés emitir, o usá **Seleccionar todas**.
3. Hacé clic en **Emitir ante ARCA**.

   ![Facturas pendientes de ARCA](/capturas/fiscal/pendientes-arca.png)

4. Revisá el resumen y confirmá. Si hay facturas de días anteriores, tildá **Pasar a la fecha de hoy las de días anteriores**: el vencimiento se corre igual, y si alguna falla vuelve a su fecha.

   ![Confirmar la emisión en lote](/capturas/fiscal/lote-arca.png)

5. Esperá sin cerrar la ventana: el sistema las manda **una por vez y en orden de fecha**. Al terminar ves el resultado de cada una:
   - **Autorizada**: tiene CAE.
   - **Error**: ARCA la rechazó. El **Detalle** dice por qué.
   - **Salteada**: no correspondía emitirla (ya autorizada, informal o con fecha muy vieja).
   - **Sin procesar**: ARCA dejó de responder y el lote se cortó. Quedan pendientes para más tarde.

::: tip ARCA acepta hasta 5 días hacia atrás
Una factura con fecha de más de 5 días atrás solo se puede autorizar pasándola a la fecha de hoy.
:::

## Errores comunes

**«ARCA no está disponible en este momento; la factura quedó sin CAE. Reintentá más tarde.»**
: El servicio de ARCA no respondió. La factura queda emitida **Sin CAE** y aparece en **Pendientes de ARCA**. Volvé a intentarlo más tarde.

**«Un cliente … no puede recibir un comprobante clase …»**
: El tipo de factura no corresponde a la condición de IVA del cliente. Por ejemplo, a un consumidor final no se le hace Factura A. Corregí el tipo o la condición del cliente.

**«El CUIT del cliente (…) no es válido: el dígito verificador no coincide.»**
: El CUIT está mal cargado. Corregilo en la ficha del cliente; con **Buscar en ARCA** te asegurás de que exista.

**«Fecha …: ARCA acepta hasta 5 días hacia atrás. Emitila pasándola a la fecha de hoy.»**
: Volvé a emitirla en lote, con **Pasar a la fecha de hoy las de días anteriores** tildado.

**«Emitir a ARCA» aparece deshabilitado**
: No hay conexión a internet.

## Ver también

- [Facturar una venta](/ventas/facturar-una-venta)
- [Modo formal e informal](./modo-fiscal)
- [Configuración inicial: ARCA y puntos de venta](/primeros-pasos/configuracion-inicial)
