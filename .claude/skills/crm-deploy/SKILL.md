---
name: crm-deploy
description: Subir cambios del CRM Magenta a producción (GitHub Pages) y verificar en vivo que salieron. Usar cada vez que haya que publicar un cambio en index.html u otros archivos del sitio.
---

# Deploy del CRM Magenta

Nunca reportar "subido" sin la verificación en vivo del paso 6.

1. **Antes de subir:** correr `/crm-test` (o como mínimo `node .claude/skills/crm-test/smoke.js`). Si falla, no se sube.
2. **Si se tocaron assets cacheados** (íconos, manifest, logos): subir la versión del cache en `service-worker.js` (`crm-magenta-vN`).
3. **Novedades:** si el cambio se nota en pantalla, sumar una entrada al principio de `NOVEDADES` en `index.html` (id nuevo, renglones cortos en voseo explicando qué cambió y dónde). El aviso aparece cada vez que se abre el CRM hasta la próxima actualización.
4. **Elegir un string testigo:** un texto nuevo y único del cambio (ej. un label o nombre de función) para buscarlo en el sitio en vivo.
5. **Commit y push a `main`** (mensaje en español rioplatense):
   ```bash
   git add -A && git commit -m "..." && git push origin main
   ```
   Si rechaza con "fetch first" (GitHub auto-commiteó el CNAME): `git pull --rebase origin main` y volver a pushear.
6. **Verificar en vivo** (cada 30 s, hasta ~3 min):
   ```bash
   curl -s "https://crm.estudiomagenta.com.ar/?nc=$(date +%s)" | grep -c "STRING_TESTIGO"
   ```
   También se puede mirar el build: `gh api repos/estudiomagentadmc-blip/CRM-Magenta/pages/builds/latest --jq .status`.
7. **Destrabar si no salió a los ~3 min** (Pages se cuelga seguido en este repo):
   ```bash
   git commit --allow-empty -m "Destrabar deploy de Pages" && git push origin main
   ```
   y volver al paso 6.
8. **Reportar** al usuario en lenguaje simple: qué cambió y que ya está en vivo (recordar que el celular puede tardar en tomar la versión nueva por la PWA: cerrar y abrir la app).

Requiere que la sesión tenga acceso de red a `crm.estudiomagenta.com.ar` (entorno "CRM-Magenta").
