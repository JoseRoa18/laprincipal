# La Principal 2050 — Pantallas y navegación (Fase 1)

Fecha: 2026-09-08. Principio rector: cada pantalla se entiende sin manual. Lo avanzado se esconde detrás de "Más opciones".

---

## 1. Navegación

**Escritorio:** barra lateral colapsable con Inicio, Vender, Ventas, Productos, Inventario, Compras, Clientes, Caja, Gastos, Reportes, Configuración. Arriba: buscador global (Ctrl+K), tasa del día, vendedor activo, estado de caja.

**Celular y tablet:** barra inferior con Inicio, Vender, Productos, Inventario y Más. "Vender" abre el POS a pantalla completa. El registro de productos con cámara está pensado para el celular.

**Subpáginas:** toda pantalla dentro de una sección (por ejemplo Configuración → Motivos, Inventario → Conteos → Nuevo) muestra arriba del título el enlace "← Volver a …" hacia su pantalla padre (`back` de `PageHeader`, componente `BackLink`). No se usan botones "Volver" en la fila de acciones.

**Roles:** Administrador ve todo. Vendedor solo vende: ve Vender y Productos (solo consulta, sin costos, proveedores ni movimientos); entra directo a Vender; tras cobrar ve `/vender/venta/[id]` y puede reimprimir o reenviar solo las ventas que hizo hoy. Almacén ve Inicio, Productos, Inventario y Compras.

---

## 2. Inventario de pantallas

| # | Ruta | Pantalla | Qué hace | Roles |
|---|---|---|---|---|
| 1 | `/login` | Iniciar sesión | Correo y contraseña. Enlace de recuperación. | Todos |
| 2 | (diálogo) | Cambiar vendedor | Elegir usuario y PIN de 4 dígitos. Disponible desde el POS y la barra superior. | Vendedor, Admin |
| 3 | `/inicio` | Inicio | Ventas de hoy y del mes en USD con equivalentes, transacciones, ticket promedio, productos por comprar, alertas, estado de caja, tasa del día editable. | Todos (según rol) |
| 4 | `/vender` | Punto de venta | Primero la cédula o RIF del cliente (o registrarlo ahí mismo); luego buscar o escanear, carrito, cantidades, descuentos, ventas en espera, cobrar. | Vendedor, Admin |
| 4c | `/vender/pendientes` | Ventas por enviar | Ventas y clientes guardados en este equipo sin conexión: estado, reintentar, comprobante provisional, descartar (admin). | Vendedor, Admin |
| 4d | `/sin-conexion` | Sin conexión | Página que muestra el service worker cuando se abre otra pantalla sin internet. | Todos |
| 4b | `/vender/consulta` | Consultar precio | Sin cliente: escanear o buscar y ver precio público y técnico en $, Bs y COP, existencia y estante. No vende. | Vendedor, Admin |
| 4e | (diálogo) | No lo tenemos | Anotar un repuesto que el cliente pidió y no había. Se abre desde el botón "No lo tenemos" de Vender y de Consultar precio, desde una búsqueda sin resultados (trae lo escrito) y desde un producto agotado. Guarda cantidad, nota y el cliente de la venta si hay uno. Sin conexión no está disponible. | Vendedor, Admin |
| 5 | (diálogo) | Cobrar | Total en USD, Bs y COP; agregar pagos por método y moneda; saldo pendiente; cambio en USD o COP; imprimir o compartir. | Vendedor, Admin |
| 5b | `/vender/venta/[id]` | Venta registrada | Cambio a entregar, imprimir ticket, WhatsApp, nueva venta. El vendedor solo abre las suyas del día. | Vendedor, Admin |
| 6 | `/ventas` | Ventas | Lista con filtros por fecha, vendedor, cliente, método y estado. | Admin |
| 7 | `/ventas/[id]` | Detalle de venta | Líneas, pagos, tasas usadas, reimprimir, devolver, anular. | Admin |
| 8 | `/ventas/[id]/devolver` | Devolución | Elegir líneas y cantidades, motivo, reingreso a stock, forma de reembolso. | Admin |
| 9 | `/cotizaciones` y `/cotizaciones/[id]` | Cotizaciones | Crear desde el POS o desde cero, vigencia, PDF por WhatsApp, convertir a venta. | Admin |
| 10 | `/productos` | Productos | Lista con búsqueda por nombre, parte, equivalencia, modelo o código; filtros; estado de stock; acciones masivas. | Todos |
| 11 | `/productos/nuevo` y `/productos/[id]/editar` | Ficha de producto | Formulario en pasos: foto con IA → datos básicos (con el dueño de la mercancía) → compatibilidades y equivalencias → precios y costo → stock y ubicación. Campos avanzados ocultos. Lo escrito queda guardado en el equipo hasta guardar: si la página se recarga, vuelve con todo. | Admin, Almacén |
| 12 | `/productos/[id]` | Detalle de producto | Fotos, stock, precios en tres monedas, kardex, velocidad y semáforo, proveedores, historial de precios. | Todos |
| 13 | `/productos/etiquetas` | Etiquetas | Seleccionar productos y cantidades; imprimir en rollo o A4. | Admin, Almacén |
| 14 | `/productos/importar` | Importar | Descargar plantilla, subir Excel, ver errores por fila, elegir de quién es la mercancía, aplicar, deshacer. | Admin |
| 15 | `/productos/categorias` | Categorías y marcas | Árbol de categorías y lista de marcas. | Admin, Almacén |
| 16 | `/inventario` | Existencias | Stock, disponible, mínimo, máximo, cobertura y semáforo; filtros; valorización total. | Todos |
| 17 | `/inventario/movimientos` | Kardex | Movimientos por producto, tipo, fecha y usuario, con enlace al documento. | Todos |
| 18 | `/inventario/ajustes/nuevo` | Ajuste | Motivo obligatorio, productos y cantidades, aplicar. | Admin, Almacén |
| 19 | `/inventario/conteos` y `/inventario/conteos/[id]` | Conteo físico | Crear conteo por categoría o ubicación; contar desde el celular con cámara; en modo ciego el servidor no envía lo esperado hasta "Terminar y ver diferencias"; recontar; aplicar ajustes. | Admin, Almacén |
| 20 | `/inventario/alertas` | Alertas | Stock bajo, agotado, sin movimiento, exceso; acción "agregar a compra". | Todos |
| 21 | `/compras/proveedores` y `/compras/proveedores/[id]` | Proveedores | Ficha, productos que surte con código y empaque editables, historial de costos. | Admin, Almacén |
| 22 | `/compras/entradas` y `/compras/entradas/nueva` | Entradas por compra | Documento del proveedor, moneda y tasa, productos, costos, gastos adicionales; aplicar. | Admin, Almacén |
| 23 | `/compras/que-comprar` | Qué comprar | Sugerencia agrupada por proveedor con cantidades editables; exportar a Excel. | Admin, Almacén |
| 23b | `/compras/lo-que-piden` | Lo que piden y no hay | Ranking de lo más pedido en el período (veces, unidades, si está en el catálogo y si hay ahora) y lista de anotaciones con cliente y enlace de WhatsApp. Quitar una anotación y exportar: solo Admin. | Admin, Almacén |
| 24 | `/clientes` y `/clientes/[id]` | Clientes | Lista, ficha simple, historial. Alta rápida desde el POS (también para el vendedor). | Admin |
| 25 | `/caja` | Caja | Abrir con fondo USD y COP; sesión actual con totales por método; ingresos y retiros. Un retiro puede marcarse con un tipo de gasto: queda también en Gastos. | Admin |
| 26 | `/caja/cerrar` | Cierre de caja | Conteo ciego por moneda: "Registrar conteo" guarda lo contado en el servidor y solo entonces muestra esperado y diferencia; "Volver a contar" queda anotado. Referencias electrónicas, justificación, reporte imprimible. | Admin |
| 27 | `/caja/historial` y `/caja/historial/[id]` | Historial de cajas | Sesiones anteriores y sus cierres. El cierre (adonde llega la app al cerrar la caja) trae arriba el "Resumen del día para los dueños": ventas, cobrado por método, efectivo contado y diferencias, retiros, gastos, productos por comprar y lo que pidieron y no había, con "Enviar por WhatsApp", "Enviar por correo" y "Copiar". | Admin |
| 27b | `/gastos` | Gastos | Registrar un gasto (tipo, con qué se pagó: efectivo de la caja u otro medio, moneda, monto, fecha, detalle); total del período, por tipo y detalle; eliminar; exportar. | Admin |
| 27c | `/gastos/tipos` | Tipos de gasto | Crear, renombrar, ordenar y desactivar los tipos. | Admin |
| 28 | `/reportes` | Reportes | Ventas, inventario valorizado, velocidad y ABC, margen, sin movimiento, ajustes y mermas (`/reportes/ajustes`), qué comprar; filtros; gráficos; exportar a Excel y PDF. | Admin |
| 28b | `/reportes/resultado` | Ganancia neta | Ingresos sin IVA, costo de lo vendido, margen bruto, gastos por tipo y ganancia o pérdida neta del período. | Admin |
| 28c | `/reportes/duenos` | Cuentas por dueño | Por dueño de la mercancía: vendido, costo y ganancia del período, y lo que le queda hoy en existencia (al costo y a precio de venta); detalle por producto con filtro por dueño. | Admin |
| 29 | `/configuracion` | Configuración | Empresa, tasas de cambio (Bs automática del BCV, COP manual), impuestos, métodos de pago, motivos, unidades, series, impresión, usuarios y PIN, políticas, respaldos. | Admin |
| 30 | `/imprimir/ticket/[id]` | Ticket | Vista de impresión 58/80 mm con montos en USD y Bs. | Admin; Vendedor solo sus ventas del día |

---

## 3. Flujos clave

**Registrar un producto desde el celular (menos de un minuto):**
1. Productos → botón grande "Nuevo producto".
2. Tomar foto. La app la sube y empieza el recorte en segundo plano.
3. Escribir nombre, tocar el dueño de la mercancía (Teo o José/Juan) y el número de parte; elegir categoría; escanear el código de barras del fabricante o dejar que la app genere uno.
4. Precio Público en USD; el precio Técnico se sugiere con un porcentaje configurable y se puede editar. Costo si se conoce.
5. Stock inicial y ubicación en estante.
6. Vista previa de la foto: aceptar o conservar original. Guardar. Botón "Guardar y crear otro".

**Vender en mostrador (menos de 10 segundos con escáner):**
1. Escribir la cédula o RIF (V por defecto) y Enter. Si el cliente existe, Enter otra vez para seguir; si no, registrarlo ahí: nombre y apellido (razón social si es J o G), teléfono con prefijo y, opcional, la dirección (estado → municipio → parroquia). Sin cliente no se factura; para una pregunta de precio está "Solo consultar precio".
2. Escanear o escribir; la línea entra con precio de la lista del cliente. Ajustar cantidad si hace falta.
3. Cobrar: elegir método y moneda, escribir monto; si falta, agregar otro pago. La app muestra el cambio en USD o COP.
4. Imprimir ticket o compartir nota de entrega por WhatsApp.

**Saber qué comprar:**
1. Compras → Qué comprar. Lista por proveedor con semáforo, cobertura en días y cantidad sugerida.
2. Ajustar cantidades y exportar a Excel para enviar al proveedor.
3. Cuando llega la mercancía: Compras → Nueva entrada, con el documento del proveedor. Stock y costo se actualizan.

**Cerrar el día:**
1. Caja → Cerrar. Contar efectivo USD y COP sin ver el esperado y "Registrar conteo"; entonces aparecen esperado y diferencia.
2. Revisar referencias de Pago Móvil, Punto de venta, Zelle y Binance.
3. Justificar diferencias si las hay. Imprimir cierre.
4. En el cierre, "Enviar por WhatsApp": abre WhatsApp con el resumen del día escrito y deja elegir a quién mandarlo (una persona o el grupo de los dueños).

**Anotar lo que piden y no hay (dos toques):**
1. En Vender o en Consultar precio: "No lo tenemos"; o, si la búsqueda no encontró nada, "Anotar que lo pidieron" (ya trae lo escrito); o "Lo pidieron" al lado de un producto agotado.
2. Cantidad y nota opcionales. "Anotar".
3. Compras → Lo que piden y no hay muestra lo más pedido para decidir qué traer.

**Registrar un gasto:**
1. Gastos → "Registrar gasto": tipo, con qué se pagó, moneda y monto.
2. "Con efectivo de la caja" lo saca de la caja abierta como un retiro de hoy; "Con otro medio" no toca la caja y admite otra fecha.
3. Reportes → Ganancia neta lo resta del margen bruto.

---

## 4. Estados que toda pantalla debe cubrir

Cargando (esqueletos), vacío con guía del siguiente paso, error con reintento, sin resultados de búsqueda, sin conexión con aviso claro.

---

## 5. Diseño visual

- Sistema de diseño con tokens de shadcn/ui; modo claro por defecto y oscuro opcional.
- Tipografía legible a distancia en el POS; botones de al menos 44 px en tablet y celular.
- Montos siempre con moneda visible: `$ 12,50`, `Bs 1.234,56`, `COP 52.000`. Formato es-VE.
- Semáforos de stock con color y texto, nunca solo color.
- Confirmación para acciones destructivas; "deshacer" en importaciones y en quitar líneas del carrito.
