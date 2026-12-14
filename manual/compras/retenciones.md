# Retenciones a proveedores y SICORE

::: info Requiere
Módulo **Compras** · rol administrador o compras (el reporte, administrador o finanzas).
:::

Si la empresa es **agente de retención**, al pagarle a un proveedor le retenés una parte (Ganancias, IVA, Ingresos Brutos, SUSS) y la depositás vos al fisco. El sistema calcula la retención en la orden de pago, emite el certificado y arma el archivo para SICORE.

## Configurar las retenciones del proveedor

Se hace una vez por proveedor:

1. Abrí el proveedor en **Compras → Proveedores** y andá a la pestaña **Retenciones**.
2. Hacé clic en **Agregar** y completá:
   - **Régimen**: **IIBB**, **Ganancias**, **IVA**, **SUSS** u **Otro**.
   - **Jurisdicción (opcional)**: para IIBB, la provincia.
   - **Base de cálculo**: **Neto (sin IVA)** para Ganancias, IIBB y SUSS; **IVA facturado** para la retención de IVA; **Bruto (total)** para IIBB en jurisdicciones que retienen sobre el total.
   - **Alícuota (%)**.
   - **Códigos ARCA (SICORE)**: **Código de impuesto** (217 Ganancias, 767 IVA) y **Código de régimen** (el de la actividad, por ejemplo 078). Tu contador te los indica. Sin ellos, la retención no se puede exportar a SICORE.
3. Guardá.

![Retención de Ganancias configurada para Distribuidora del Centro](/capturas/compras/proveedor-retenciones.png)

Un proveedor puede tener varias retenciones. Con el ícono de encendido, una se desactiva sin borrarla.

## Retener al pagar

Al hacer la orden de pago del proveedor (ver [Pagar a un proveedor](./orden-de-pago)), sus retenciones aparecen solas en **Retenciones**, calculadas sobre la parte de cada factura que estás pagando. Podés corregir el importe base o agregar otra con **Agregar retención**.

El pago muestra el **Neto a pagar**: el total menos lo retenido. Ese neto es lo que sale de la caja o del banco.

::: tip La deuda se cancela por el total
Aunque le pagues menos, la factura del proveedor queda **pagada por el total**: lo retenido es un impuesto que depositás vos a su nombre.
:::

## Reimprimir un certificado

Cada retención tiene un certificado con número `RET-AAAA-NNNN` para entregarle al proveedor. Para reimprimirlo, andá a **Compras → Retenciones**, buscala y hacé clic en **Reimprimir**.

## Liquidar el mes y exportar a SICORE

1. Andá a **Reportes → Retenciones practicadas**.
2. Elegí el período con **Desde** y **Hasta**, y si querés filtrá por **Proveedor** o **Régimen**. Hacé clic en **Generar**.
3. Revisá los totales: **Retenciones**, **Base total**, **Retenido** y el total por régimen.
4. Hacé clic en **Archivo SICORE** para bajar el TXT e importarlo en el aplicativo de ARCA. **Exportar Excel** baja el detalle para tu contador.

![Retenciones practicadas en diciembre](/capturas/reportes/retenciones.png)

::: warning IIBB no va a SICORE
Ingresos Brutos es provincial: se declara en SIRCAR, ARBA o AGIP, cada una con su propio formato. El archivo SICORE incluye solo las retenciones nacionales (Ganancias, IVA, SUSS).
:::

## Errores comunes

**«N retenciones sin datos para SICORE…»**
: A esas retenciones les falta el código de impuesto o de régimen. Completalos en la pestaña **Retenciones** del proveedor y volvé a generar el reporte: se toman también para lo ya retenido.

**«No hay retenciones nacionales en el período…»**
: En el período solo hay retenciones de IIBB, que no van a SICORE.

**«Las retenciones no pueden superar el total a pagar»**
: En la orden de pago, revisá la base o la alícuota.

**«Ingresá una alícuota mayor a 0»**
: Completá el porcentaje de la retención.

## Ver también

- [Pagar a un proveedor](./orden-de-pago)
- [Proveedores y su cuenta corriente](./proveedores)
- [Reportes](../reportes/)
