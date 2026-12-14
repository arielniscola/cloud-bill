# Configuración inicial: empresa, ARCA y usuarios

::: info Requiere
Rol **Administrador** (o **Dueño**). Algunas partes las hace tu proveedor del sistema, como se indica en cada paso.
:::

Antes de la primera factura hay que dejar listas algunas cosas: los datos fiscales y el certificado de ARCA, los puntos de venta, quién usa el sistema y desde dónde se cobra y se vende. Esta página las recorre en el orden en que conviene hacerlas.

## Qué hace tu proveedor y qué hacés vos

| Lo hace tu proveedor del sistema | Lo hacés vos (administrador) |
|---|---|
| Dar de alta la empresa (nombre, CUIT, condición frente al IVA, logo) | Cargar los datos fiscales y el certificado de ARCA |
| Crear los usuarios, asignarles un rol y cambiarles la contraseña | Crear los puntos de venta y asignarles usuarios |
| Activar módulos y plan | Elegir la condición fiscal, el tipo de factura y la caja por defecto |
| | Crear las cajas y los almacenes |

Si necesitás un usuario nuevo, cambiar el rol de alguien o resetear una contraseña, pedíselo a tu proveedor: desde tu cuenta los usuarios se ven, pero no se pueden crear ni modificar.

## Dónde está la configuración

Abrí **Sistema → General** en el menú lateral. Si usás el menú superior, está en el menú de tu usuario, arriba a la derecha → **Configuración**.

La pantalla tiene pestañas: **General** (apariencia), **Empresa** (ARCA y puntos de venta), **Operaciones** (cobros, precios, impresión), **Correo** y **Usuarios**, entre otras. Algunas solo aparecen si tu plan o tus módulos las incluyen.

## 1. Datos fiscales y certificado de ARCA

Sin esto se puede trabajar (cargar productos, hacer presupuestos, facturas en borrador), pero no se puede pedir CAE.

1. En **Configuración**, abrí la pestaña **Empresa**.
2. En **Configuración ARCA (AFIP)** completá **Razón Social**, **Domicilio Comercial**, **Condición frente al IVA**, **Inicio de Actividades**, **CUIT (sin guiones)**, **Ingresos Brutos** y **Defensa del Consumidor (teléfono)**. Estos datos son los que salen impresos en las facturas.
3. Pegá el contenido completo del **Certificado (.crt)** y de la **Clave Privada (.key)**, incluidas las líneas `-----BEGIN…-----` y `-----END…-----`.
4. Dejá **Usar entorno de producción** sin tildar mientras hacés pruebas (homologación). Tildalo cuando el certificado sea el de producción y quieras facturar de verdad.
5. Hacé clic en **Guardar configuración** y después en **Test conexión ARCA**. Tiene que responder «Conexión y autenticación con ARCA exitosas».

![Pestaña Empresa: configuración de ARCA y puntos de venta](/capturas/config/empresa.png)

::: tip El certificado se genera en ARCA
El certificado y la clave se tramitan en la web de ARCA (administración de certificados digitales), asociados al servicio de factura electrónica. Si no sabés cómo hacerlo, pedíselo a tu contador: es un trámite único. Una vez guardados, los campos aparecen vacíos con la leyenda «Certificado guardado»; dejalos vacíos para mantener los actuales.
:::

## 2. Puntos de venta

Cada factura sale con el número de punto de venta (PdV) **del usuario que la emite**. Por eso, además de crear los puntos de venta, hay que asignarle uno a cada persona que factura.

1. En la misma pestaña **Empresa**, en **Terminales / Puntos de Venta**, hacé clic en **Nuevo PdV**.
2. Escribí el **Número AFIP (1–9999)**, que tiene que coincidir con un punto de venta habilitado para factura electrónica en ARCA, y un **Nombre descriptivo** (por ejemplo, «Mostrador»). Hacé clic en **Crear**.
3. En la tarjeta del punto de venta, hacé clic en **Asignar usuario**, elegí la persona y hacé clic en **Asignar**. Cada usuario asignado funciona como una terminal de ese punto de venta.

En el ejemplo, Laura y Martín facturan por el PdV 0001 «Mostrador»; el PdV 0002 todavía no tiene a nadie asignado.

El número de un punto de venta no se puede cambiar después de creado (solo el nombre). Si un punto de venta deja de usarse, desactivalo en lugar de borrarlo.

## 3. Cobros y facturación

1. En **Configuración**, abrí **Operaciones → Cobros y facturación**.
2. **Facturas**: la caja que aparece elegida cuando registrás un cobro. Si tenés una sola caja, elegila acá y te ahorrás un paso en cada venta.
3. **Registrar pago al crear**: si la casilla «Registrar pago al crear» aparece tildada al hacer una factura o una orden de pedido. Tildala si la mayoría de tus ventas se cobran en el momento.
4. **Condición fiscal de la empresa**: con ella el sistema elige solo el tipo de factura según el cliente (por ejemplo, un responsable inscripto le hace Factura A a otro inscripto y Factura B a un consumidor final). Tiene que ser la misma que cargaste en ARCA.
5. **Tipo de factura por defecto**: dejalo en **Automático (según condición fiscal)**, salvo que siempre emitas el mismo tipo.
6. Hacé clic en **Guardar**.

![Operaciones → Cobros y facturación](/capturas/config/cobros-facturacion.png)

En **Operaciones** también están **Precios**, **Recargo por horario**, **Textos en mayúscula** e **Impresión** (formato de los comprobantes). Se pueden ajustar más adelante.

## 4. Cajas y almacenes

- **Cajas**: andá a **Finanzas → Cajas → Nueva caja**, escribí el **Nombre** (por ejemplo, «Caja 1» o «Efectivo mostrador») y hacé clic en **Crear caja**. Ver [Movimientos y cierre de caja](/finanzas/caja).
- **Almacenes**: andá a **Catálogo → Almacenes → Nuevo almacén**. Marcá uno como **Almacén predeterminado**: es el que se propone en ventas, compras, remitos y movimientos. Si tenés un depósito además del local, creá uno para cada lugar. Ver [Transferir stock entre almacenes](/stock/transferir-stock).

## 5. Revisar los usuarios

En **Configuración → Usuarios** ves quién usa el sistema, con su rol, y abajo qué puede hacer cada rol.

![Usuarios de la empresa y roles disponibles](/capturas/config/usuarios.png)

| Rol | Para quién |
|---|---|
| **Dueño** | Lo mismo que el administrador, y además aprueba las acciones protegidas (anulaciones, devoluciones) que piden los demás. |
| **Administrador** | Quien maneja el sistema: ventas, compras, finanzas y configuración. |
| **Vendedor** | Mostrador y ventas: facturas, presupuestos, clientes, productos y stock. |
| **Finanzas** | Cajas, bancos, IVA, cuentas corrientes y reportes. |
| **Compras** | Proveedores, facturas de compra y órdenes de pago. |
| **Depósito** | Remitos, recepción de mercadería y consulta de stock. |

Si la empresa tiene un usuario **Dueño**, algunas acciones de los demás (anular un comprobante, devolver una nota de crédito) quedan pendientes hasta que el Dueño las aprueba. Ver [Roles, permisos y aprobaciones](/referencia/roles-y-permisos).

## Errores comunes

**«No hay configuración AFIP activa. Configure ARCA en Configuración.»** al emitir una factura
: Falta el paso 1, o la configuración no se guardó. Completala y probá con **Test conexión ARCA**.

**«Este usuario no tiene un Punto de Venta asignado…»**
: El usuario que intenta facturar no está asignado a ningún punto de venta. Asignalo en **Configuración → Empresa → Terminales / Puntos de Venta** (paso 2).

**«El Punto de Venta "…" está inactivo»**
: El punto de venta del usuario está desactivado. Activalo o asignale otro.

**«CUIT, certificado y clave privada son requeridos»**
: La primera vez hay que pegar el certificado y la clave. Después se pueden dejar vacíos para conservar los guardados.

**La factura sale con un tipo que no corresponde**
: Revisá que la **Condición fiscal de la empresa** (paso 3) sea la correcta y que el cliente tenga bien cargada la suya.

**No veo la pestaña Usuarios ni Empresa**
: La configuración es solo para administradores. Pedile acceso a quien administra el sistema.

## Ver también

- [Antes de empezar](/primeros-pasos/): módulos, roles y modo fiscal.
- [Facturar una venta](/ventas/facturar-una-venta)
- [Movimientos y cierre de caja](/finanzas/caja)
