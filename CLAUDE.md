# CRM Magenta

CRM gratuito para pymes y emprendedores (Entre Ríos, Argentina), desarrollado por Estudio Magenta (Marcos Agustín Martínez). Producto pensado para gente no técnica que gestiona su negocio desde el celular.

- **Sitio en vivo:** https://crm.estudiomagenta.com.ar/ (GitHub Pages + dominio NIC.ar delegado en Cloudflare)
- **Repo:** https://github.com/estudiomagentadmc-blip/CRM-Magenta (branch `main`, deploy automático de Pages)
- **Estrategia de producto:** el gancho es el "loop de cobro" — ver quién te debe → recordatorio por WhatsApp en 1 toque → registrar el cobro. Las cobranzas son el analgésico; el resto (métricas, reportes) es secundario. Priorizar siempre mobile y baja fricción.

## Arquitectura

- **App single-file:** todo vive en `index.html` (~1.300 líneas): CSS, HTML y JS sin framework ni build.
- **Datos:** objeto global `DB` (`clientes, ventas, leads, cobranzas, presupuestos, gastos, productos, cuentaCorriente`) persistido en `localStorage` (clave en `STORE_KEY`) y opcionalmente sincronizado a Google Drive (`appDataFolder`, OAuth verificado por Google — NO tocar el scope ni las URLs de privacidad/términos sin revisar la verificación).
- **PWA:** `manifest.json` + `service-worker.js` (cache `crm-magenta-v1`, red-primero para navegación). Si se cambian assets estáticos cacheados, subir la versión del cache. Banner "Instalar app" propio (`beforeinstallprompt`; en iOS muestra instrucciones).
- **Libs por CDN:** Chart.js, xlsx, jsPDF. `privacidad.html` y `terminos.html` deben seguir en este dominio (requisito de la verificación OAuth de Google).

## Trampas conocidas (costaron tiempo real)

1. **El bloque `// INIT` (`loadLocal();setStatus('off');renderAll();`) debe ser LO ÚLTIMO del script.** Si queda antes de las `const` (`C`, `FORMS`, `overlay`, `mContent`), el TDZ tira ReferenceError silencioso y TODOS los botones quedan muertos.
2. **GitHub Pages se cuelga seguido en este repo.** Después de cada push, verificar el sitio en vivo con `curl ... | grep "<string nuevo>"`; si a los ~3 min no salió, destrabar con `git commit --allow-empty && git push`. Nunca reportar "subido" sin esta verificación (skill `/crm-deploy`).
3. **Si el push rechaza con "fetch first":** el usuario tocó Settings > Pages y GitHub auto-commiteó el CNAME → `git pull --rebase origin main`.
4. **Índices en tablas:** los botones Ver/editar deben usar `DB.xxx.indexOf(item)`, no el índice de la lista filtrada (bug histórico: con búsqueda activa editaba/borraba el registro equivocado).
5. **Líneas larguísimas:** hay 3 líneas de >10k chars (logos base64). Leer el archivo por rangos o con grep; leerlo entero rompe el límite de lectura.

## Convenciones

- **Idioma:** UI y commits en español rioplatense (voseo: "Cargá", "Tenés"). Mensajes al usuario final simples, sin jerga técnica.
- **Iconografía:** un solo sistema — SVG de línea estilo Feather, `stroke="currentColor"`, clases `.ic`/`.ic-lg`. Nada de emojis en la UI (la única excepción: el logo oficial de Google en el botón de sign-in, exigido por Google).
- **Colores:** variables CSS en `:root` (`--accent: #2D5F3F` verde marca, `--danger`, `--warn`...). Usar siempre las variables.
- **Estilo JS:** compacto, sin punto y coma faltantes, funciones globales llamadas desde `onclick` inline. Los formularios viven en el objeto `FORMS`, el guardado centralizado en `saveForm()` con ramas por tipo (`cli/ven/lead/cob/pre/gas/prod`).
- **Patrón "crear al vuelo":** los selects de cliente y producto tienen opción `__nuevo__` que despliega campos inline y crea la entidad al guardar (`resolverCliente()`/`resolverProducto()`, dedup case-insensitive por nombre). Mantener este patrón para nuevas entidades.
- **Ventas recurrentes:** `procesarRecurrentes()` corre al inicio de `renderAll()`; genera ventas+cobranzas vencidas y agenda `proxima`. Guard de 36 iteraciones.
- **Cuenta corriente:** los movimientos se sincronizan vía `syncCC(...)` con dedup por `refId` — nunca insertar movimientos a mano sin `refId`.
- **Datos del comercio:** viven en `DB.config` (`nombre` de fantasía, `razon`, `cuit`, `condIva`, `inicioAct`, `direccion`, `telefono`, `contacto`, `logo`), se editan en "Mi negocio" y alimentan el encabezado del PDF A4 (`pdfEncabezado`) y del ticket (`ticketCabecera`). Nunca hardcodear datos de un cliente: cada comercio carga los suyos en su instalación. "Borrar todo" preserva `DB.config`.
- **Numeración de comprobantes:** `item.nro` correlativo y fijo por tipo (`DB.config.seqVen` / `seqPre`), asignado por `asegurarNumeracion()` dentro de `renderAll()`. No usar el índice del array como número (las ventas nuevas se insertan arriba y el número cambiaba).
- **Ventas con cantidad:** `cantidad` × `precioUnit` = `montoLista`; `monto` es el total con descuento. Ventas viejas sin `cantidad` se leen como 1 × `montoLista`.
- **Stock:** `moverStockVenta(prev, nueva)` descuenta al realizar la venta y guarda `stockMov` en la venta para revertirlo al editar/borrar. Solo afecta productos tipo Producto con stock cargado. Una venta que ya estaba Realizada antes del control de stock no descuenta al editarla.
- **Ventas con varios productos:** `venta.items=[{prodId,producto,cantidad,precioUnit}]`. Se mantienen también `producto` (nombres unidos), `cantidad`, `precioUnit`, `montoLista` y `monto` para Excel, listados y ventas viejas. Leer siempre los renglones con `itemsDeVenta(v)`, que arma uno solo si la venta es vieja. El formulario usa `ventaItems` y `guardarVentaDesdeForm(obj)`. El lector de código de barras escribe el código + Enter en `#f-scan` (`buscarYAgregar`).
- **Consumidor final:** venta sin cliente → `cliente=CF`; tiene que quedar cobrada y `syncCC` la ignora.
- **PEPS:** cada producto con stock tiene `lotes=[{id,fecha,cant,resto,costo,origen,proveedor}]`; `p.stock` sigue siendo el total. `lotesDe(p)` concilia lotes con stock (ajustes a mano), `descontarStock`/`devolverStock` consumen y reponen; `stockMov` ahora es un array con el consumo por lote (`peps`) y se acepta el formato viejo `{prod,qty}`. Ingreso de mercadería: `openIngreso()`/`guardarIngreso()`. Valuación: `valorStockPEPS(p)`.
- **Novedades:** al publicar un cambio que el usuario va a notar, poner una entrada AL PRINCIPIO de `NOVEDADES` (id nuevo, título y renglones [título, explicación] en voseo, sin jerga). Se muestra solo la primera, cada vez que se abre el CRM (`mostrarNovedades()` en el INIT), hasta que se publique la siguiente. No guardar "ya visto" en localStorage: es por navegador, no por cuenta, y a varios usuarios no les aparecía.
- **Punto de repedido:** es `stockMin` (lo usa `stockBajo`). `sugerirRepedido(p,demora)` = ventas por día de los últimos 30 días × `p.demora` + reserva.
- **Ticket 80 mm (impresora térmica):** HTML impreso desde un iframe oculto (`imprimirTicketDoc`). El `@page` se recalcula con el alto real del contenido (`80mm × alto`, margen 0) para no gastar rollo. Todo en negro, fuente ≥10 pt, una sola columna. Leyenda obligatoria "NO VÁLIDO COMO FACTURA" (el sistema no factura ante ARCA). No mostrar estado de pago en el ticket.

## Verificación antes de subir

Correr la batería del skill `/crm-test`: `node .claude/skills/crm-test/smoke.js` (Playwright headless, server local en :8731; si la red bloquea el CDN sirve Chart.js/xlsx/jsPDF desde npm). Cubre: carga sin errores de consola, `cargarDatosEjemplo()`, abrir los 7 modales, y el flujo venta completa (cliente nuevo + producto nuevo + descuento → cobranza con fecha pactada). Subir con `/crm-deploy`.

Los skills viven en el repo (`.claude/skills/`) para no perderse entre sesiones. Las sesiones en la nube usan el entorno "CRM-Magenta", que permite `crm.estudiomagenta.com.ar` para verificar el deploy en vivo.
