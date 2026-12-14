# Dar de alta un cliente

::: info Requiere
Módulo **Ventas** · rol administrador o vendedor.
:::

Cargá al cliente una sola vez y después elegilo al facturar: el sistema propone el tipo de factura y sabe si la venta va a su cuenta corriente.

## Antes de empezar

- Tené a mano el **CUIT** del cliente. Con él, el sistema trae del padrón de ARCA el nombre, la condición de IVA y el domicilio.
- No hace falta cargar al **Consumidor Final**: si facturás sin elegir cliente, la venta queda a nombre de «CONSUMIDOR FINAL».

## Pasos

1. Andá a **Ventas → Clientes** y hacé clic en **Nuevo cliente**.
2. En **CUIT / CUIL**, escribí el número y hacé clic en **Buscar en ARCA**. Se completan el nombre, la condición de IVA y el domicilio. Revisalos.
3. Si no tiene CUIT, escribí el **Nombre / Razón Social** a mano.
4. Elegí la **Condición frente al IVA**: **Resp. Inscripto**, **Monotributista**, **Exento** o **Cons. Final**. A la derecha, **Qué implica** muestra el tipo de factura que le corresponde.
5. Elegí la **Condición de cobro**:
   - **Contado**: cada venta se cobra en el momento.
   - **Cuenta Corriente**: cada factura emitida suma a su saldo y se cancela con recibos.
6. Si querés, completá el **N° de Ingresos Brutos** (se imprime en la factura y el remito), el contacto y las **Notas internas**.
7. Hacé clic en **Crear cliente**.

![Formulario de alta de cliente](/capturas/clientes/cliente-formulario.png)

El nombre se guarda siempre en mayúsculas.

## La ficha del cliente

En **Ventas → Clientes**, hacé clic en un cliente para ver su ficha:

- Arriba, sus datos fiscales y de contacto.
- **Cuenta corriente**: el saldo, cuánto está vencido y hace cuánto, en tramos de días. **Ver movimientos** abre la [cuenta corriente](./cuenta-corriente) completa.
- **Compras de los últimos 12 meses**: total comprado, ticket promedio y un gráfico por mes.
- Abajo, pestañas con sus **Facturas**, **Recibos**, **Presupuestos**, **Órdenes de Pedido**, **Remitos** y **Qué compra** (los productos que más lleva).

![Ficha del Kiosco La Parada](/capturas/clientes/cliente-ficha.png)

Para cambiar algo, hacé clic en **Editar**. Si un cliente dejó de comprar, desactivá **Cliente activo**: deja de aparecer al facturar, pero su historia queda.

## Importar muchos clientes juntos

Si ya tenés la lista en una planilla:

1. En **Ventas → Clientes**, hacé clic en **Importar CSV**.
2. Descargá la plantilla y completala. Solo **nombre** es obligatorio. En **condicioniva** va RI, Monotributista, Exento o CF (si queda vacía, CF). En **condicionventa** va CONTADO o CC (si queda vacía, CONTADO).
3. Subí el archivo, en CSV o Excel.

Si el CUIT de una fila ya existe, se **actualiza** ese cliente en lugar de crear otro.

## Errores comunes

**«Responsable Inscripto requiere un CUIT de 11 dígitos»**
: Responsables inscriptos y monotributistas necesitan CUIT. Escribilo completo o cambiá la condición de IVA.

**«Ya existe un cliente con este CUIT en tu empresa»**
: Ese cliente ya está cargado. Buscalo en la lista por el CUIT.

**«No se pudo consultar el padrón de ARCA»**
: ARCA no respondió o la empresa no tiene configurada la conexión. Cargá los datos a mano y probá más tarde.

**El cliente no aparece al facturar**
: Está inactivo. Abrí la ficha, hacé clic en **Editar** y activá **Cliente activo**.

## Ver también

- [Facturar una venta](./facturar-una-venta)
- [Cuenta corriente de un cliente](./cuenta-corriente)
- [Proveedores y su cuenta corriente](../compras/proveedores)
