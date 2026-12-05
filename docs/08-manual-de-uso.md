# Manual de uso — La Principal 2050

App: https://laprincipal.vercel.app. En el celular: abrir la dirección en Chrome o Safari y elegir "Agregar a pantalla de inicio".

Cada persona entra con su correo y contraseña. El PIN de 4 dígitos sirve para cambiar de vendedor rápido en el mostrador y para autorizar descuentos grandes.

---

## Todos los días

**Al abrir el local (administrador)**
1. La tasa en bolívares es la del BCV y la app la trae sola cada madrugada. Solo hay que revisar la tasa en pesos: Configuración → Tasas → escribir cuántos pesos vale 1 dólar hoy. Sin tasa la app no deja vender.
2. Caja → Abrir caja: contar el efectivo inicial en dólares y en pesos y escribirlo.

**Al cerrar (administrador)**
1. Caja → Cerrar caja: contar el efectivo y escribir lo contado por moneda.
2. "Registrar conteo": recién ahí aparecen el esperado y la diferencia. Si te equivocaste, "Volver a contar" borra el conteo y empiezas de nuevo; el cierre deja anotado que se contó más de una vez.
3. Revisar las referencias de Pago Móvil, punto de venta, Zelle y Binance.
4. Si hay diferencia, escribir el motivo. "Cerrar caja" e imprimir el cierre.
5. Si se vende algo después de registrar el conteo, la app pide contar otra vez.
6. Al cerrar aparece el "Resumen del día para los dueños". "Enviar por WhatsApp" abre WhatsApp con el mensaje ya escrito: elige a quién mandarlo (una persona o el grupo de los dueños) y toca enviar. También se puede mandar por correo o copiar. Trae las ventas, lo cobrado por método, el efectivo contado con lo que falta o sobra, los retiros, los gastos, lo que hay que comprar y lo que pidieron y no había. Se puede volver a enviar después desde Caja → Historial → ese cierre.

---

## Vendedor

El vendedor solo vende: al entrar ve la pantalla Vender y puede consultar Productos (precios, existencia, fotos). Caja, ventas anteriores, devoluciones, cotizaciones y clientes son del administrador. Si la caja está cerrada, la app le pide que avise al administrador.

**Vender**
1. Vender → escribir el nombre o número de parte, o pasar el escáner. Tocar el producto para agregarlo.
2. Ajustar cantidades. Si el cliente es técnico, elegirlo en "Cliente" para que salga su precio.
3. Cobrar → elegir el método (Efectivo USD, Efectivo COP, Zelle, Binance, Punto de venta, Pago Móvil), escribir el monto y la referencia si la pide. Se pueden combinar varios pagos; la app muestra cuánto falta en cada moneda y el cambio en dólares o pesos.
4. Confirmar. Aparece la pantalla "Venta registrada" con el cambio a entregar: imprimir el ticket, enviarlo por WhatsApp o "Nueva venta". El vendedor solo puede volver a abrir sus ventas del día.

**Atender a dos clientes a la vez:** "Poner en espera" guarda la venta con un nombre; se recupera desde "Ventas en espera".

**Cliente:** en el carrito, "Consumidor final" → buscar o crear el cliente. Si es técnico, sale su precio.

**Si piden algo que no hay:** toca "No lo tenemos" (en Vender y en Consultar precio), escribe qué pidieron y "Anotar". Si lo buscaste y no salió nada, "Anotar que lo pidieron" ya trae lo que escribiste. Si el producto existe pero está agotado, toca "Lo pidieron" a su lado. Son dos toques y no vende ni reserva nada: queda en una lista para que el administrador decida qué comprar. Necesita conexión.

**Descuentos:** hasta el porcentaje permitido a tu rol. Si es mayor, la app pide el PIN de un administrador.

**Devolución (administrador):** Ventas → abrir la venta → Devolver → marcar las líneas, el motivo, si vuelve al inventario y cómo se reembolsa.

**Cotización (administrador):** desde Vender, "Cotizar". Tiene fecha de vencimiento, se envía en PDF y se convierte en venta con un botón.

---

## Almacén

**Registrar un producto (desde el celular)**
1. Productos → Nuevo producto → tomar la foto. La app la recorta y deja el fondo blanco; se puede aceptar, conservar la original o repetir.
2. Nombre, número de parte, categoría, marca. En "Compatible con" anotar los modelos de aparato donde sirve; en "Equivalencias", otros códigos del mismo repuesto.
3. Precio público en dólares; el precio técnico se sugiere solo. Costo si se conoce.
4. Stock inicial y ubicación en el estante. Guardar, o "Guardar y crear otro".

**Productos sin precio:** si aún no tienes el precio de venta, deja vacío el precio público (el costo sí es obligatorio si cargas existencia). El producto queda en gris con "Falta precio" y no se puede vender. Productos → "Poner precios" muestra todos los que faltan con un precio sugerido según el margen; escribe el precio, Enter y pasa al siguiente. El precio técnico se calcula solo si lo dejas vacío.

**Códigos de barras:** si el repuesto trae código, escanearlo en la ficha. Si no, "Generar código interno" e imprimir la etiqueta en Productos → Etiquetas.

**Muchos productos de una vez:** Productos → Importar → descargar la plantilla de Excel, llenarla y subirla. La app avisa los errores por fila antes de aplicar.

**Cuando llega mercancía:** Compras → Entradas → Nueva entrada: proveedor, número de la factura, moneda, productos, cantidades y costos. "Aplicar entrada" actualiza el stock y el costo promedio. Si se anula, el stock, el costo y el último costo del proveedor vuelven a como estaban.

**Código y empaque del proveedor:** en la ficha del proveedor (o en la del producto, sección Proveedores) el lápiz permite anotar cómo llama el proveedor al repuesto y cuántas unidades trae cada empaque. "Qué comprar" redondea la cantidad sugerida a ese empaque.

**Ajustes:** Inventario → Ajustes → Nuevo, siempre con motivo (merma, daño, error de conteo, uso interno, garantía).

**Conteo físico:** Inventario → Conteos → Nuevo. Contar desde el celular escaneando o buscando. En el conteo ciego (el normal) no se ve cuánto dice el sistema; al terminar, "Terminar y ver diferencias" muestra lo esperado y lo que no cuadra. Se puede recontar lo que no cuadre y luego "Aplicar ajustes" corrige las diferencias.

---

## Administrador

- **Qué comprar:** Compras → Qué comprar. Lista por proveedor con la cantidad sugerida según la velocidad de venta; se exporta a Excel para enviar al proveedor. Los primeros 30 días usa los mínimos manuales de cada producto; después calcula solo.
- **Lo que piden y no hay:** Compras → Lo que piden y no hay. Arriba, lo más pedido (cuántas veces, si es un producto que ya manejas y si hay ahora); abajo, cada anotación con el cliente y su WhatsApp para avisarle cuando llegue. El papelero quita una anotación hecha por error.
- **Gastos:** Gastos → Registrar gasto. Elige el tipo (alquiler, sueldos, servicios, fletes…), con qué se pagó, la moneda y el monto.
  - "Con efectivo de la caja": el dinero sale de la caja abierta como un retiro de hoy, así el cierre cuadra.
  - "Con otro medio" (transferencia, pago móvil, Zelle, dinero que no estaba en la caja): no toca la caja y puedes poner la fecha en que se pagó.
  - Si ya estás en Caja haciendo un retiro, en "¿Es un gasto del negocio?" elige el tipo y queda anotado en Gastos de una vez. No lo registres dos veces.
  - Un depósito al banco o cambio para otra caja no es un gasto: déjalo en "No, solo sale efectivo".
  - La mercancía que compras tampoco va aquí: se registra en Compras → Entradas.
  - Los tipos se cambian en Gastos → Tipos de gasto.
- **Ganancia neta:** Reportes → Ganancia neta. Lo vendido sin IVA, menos lo que costó esa mercancía, menos los gastos del período. Si un producto se vendió sin costo cargado, la ganancia sale más alta de lo real.
- **Cuentas por dueño:** Reportes → Cuentas por dueño. Para cada dueño de mercancía (Teo, José/Juan): lo que se vendió de lo suyo en el período, lo que costó y la ganancia, y cuánto le queda hoy en existencia. Cuenta como dueño el que tiene el producto hoy en su ficha. Los gastos del negocio no se reparten entre dueños.
- **Reportes:** ventas por día, producto, vendedor y método de pago; inventario valorizado; velocidad y clasificación ABC; margen; productos sin movimiento; ajustes y mermas (pérdidas por motivo y por producto). Todo se exporta a Excel y a PDF.
- **Volver:** todas las pantallas internas tienen arriba un enlace "← Volver a …" a la pantalla anterior.
- **Usuarios:** Configuración → Usuarios: crear vendedores y almacenistas con su rol, contraseña y PIN. Desactivar cuando alguien se va.
- **Políticas:** descuento máximo por rol, permitir stock negativo, horas para anular una venta, vigencia de cotizaciones.
- **Respaldos:** Configuración → Respaldos: respaldo manual y exportación a Excel. Además Supabase guarda respaldos diarios.

---

## Si algo falla

- "Sin tasa": en Configuración → Tasas, "Actualizar desde el BCV" para los bolívares, o escribir la de pesos. Si la página del BCV está caída, la tasa en Bs se puede cargar a mano en esa misma pantalla.
- "Caja cerrada": abrir la caja antes de vender.
- "No hay existencia suficiente": revisar el stock del producto; solo el administrador puede forzar la venta si la política lo permite.
- La app no responde desde internet: en la PC del local ejecutar `emergencia-servidor-local.cmd` (doble clic) y usar las direcciones que muestra. Los datos siguen en Supabase.
