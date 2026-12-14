# Rubros, marcas, categorías y campos personalizados

::: info Requiere
Módulo **Catálogo** · rol administrador o vendedor. Campos personalizados: solo administrador.
:::

Sirven para ordenar el catálogo: filtrar listados y reportes, y armar actualizaciones de precio por grupo. Todos son opcionales.

| Para… | Usá | Ejemplo |
|---|---|---|
| Agrupar productos en niveles (rubro y subrubro) | **Rubros** | Almacén › Infusiones |
| Saber de qué marca es cada producto | **Marcas** | La Serena, Don Abel |
| Una línea de productos, con o sin variantes | **Categorías** | Lácteos, Bebidas |
| Guardar un dato propio de tu negocio | **Campos personalizados** | «Origen», «Garantía» |

Una vez creados, se eligen en la ficha de cada producto, en **Clasificación**.

## Rubros y subrubros

1. Andá a **Catálogo → Rubros**, hacé clic en **Nuevo rubro**, escribí el nombre (por ejemplo, «Almacén») y hacé clic en **Crear**.
2. Hacé clic en el rubro para ver sus subrubros y agregá los que necesites con **Nueva** (por ejemplo, «Infusiones», «Aceites»).

Al filtrar por un rubro, en la lista de precios o al actualizar precios, se incluyen sus subrubros.

## Marcas

Andá a **Catálogo → Marcas**, hacé clic en **Nueva marca**, escribí el **Nombre** y guardá.

## Categorías

Andá a **Catálogo → Categorías** y hacé clic en **Nueva categoría**. Además del **Nombre** y una **Descripción (opcional)**, podés activar **Admite variantes** si los productos de esa categoría vienen en talles, colores o presentaciones.

![Categorías del supermercado](/capturas/catalogo/categorias.png)

## Campos personalizados

Para guardar en cada producto un dato que el sistema no trae:

1. Andá a **Catálogo → Campos personalizados** y hacé clic en **Nuevo campo**.
2. Escribí el **Nombre** que se ve en pantalla (por ejemplo, «Origen») y la **Clave técnica** (en minúsculas, por ejemplo, `origen`).
3. Elegí el **Tipo de dato**: **Texto**, **Número**, **Fecha**, **Sí / No** o **Lista de opciones**. Para una lista, escribí las **Opciones** separadas por coma.
4. Si todos los productos tienen que tenerlo, activá **Requerido al crear producto**.
5. Hacé clic en **Crear campo**.

El campo aparece en la ficha de cada producto. Con las flechas **Subir** y **Bajar** cambiás el orden en que se muestran.

## Desactivar o eliminar

Si una marca, categoría o rubro ya no se usa, desactivalo: deja de ofrecerse, pero los productos lo conservan. Solo se puede eliminar si no tiene productos asociados. Al eliminar un subrubro, sus productos quedan sin rubro.

## Errores comunes

**«Error al eliminar marca. Verificá que no tenga productos asociados.»**
: Hay productos con esa marca. Cambiales la marca o desactivala en lugar de eliminarla. Lo mismo vale para categorías y rubros.

**«Solo minúsculas, números y guion bajo, comenzando con letra»**
: La clave técnica de un campo personalizado no puede tener espacios, mayúsculas ni acentos. Por ejemplo, `fecha_cosecha`.

**«Ingresá al menos 2 opciones separadas por coma»**
: Un campo de tipo lista necesita por lo menos dos opciones.

## Ver también

- [Dar de alta un producto](./alta-de-producto)
- [Importar productos desde Excel](./importar-productos)
