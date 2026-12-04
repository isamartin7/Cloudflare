# Herramientas de ingeniería

Sitio bilingüe de electrónica y radiofrecuencia. Incluye un conversor de potencia, un presupuesto de enlace RF, un calculador de filtros RC y un divisor de tensión con series E. El navegador realiza los cálculos mediante módulos ES. Cloudflare Workers sirve los archivos estáticos del plan gratuito.

## Decisiones

- Consultas objetivo: «convertir dBm a vatios», «calculadora dBm a mW», «conversor dBm dBW» y «dBm to watts calculator».
- RapidTables separa conversiones directas e inversas en páginas de referencia, pide pulsar Convertir y declara cookies para análisis y publicidad. SahaHesap agrupa potencia, tensión, impedancia y cadenas de ganancias. [RapidTables](https://www.rapidtables.org/convert/power/dBm_to_Watt.html) · [SahaHesap](https://sahahesap.com/es/calculadora/calculadora-de-conversion-db-dbm-vatios/)
- Se eligió potencia absoluta y relaciones de potencia con dos modos, cálculo inmediato y enlaces compartibles. Las referencias de 1 W y 1 mW permiten verificar casos como 30 dBm = 1 W a mano. [UIT-R V.574-5, anexo 1](https://www.itu.int/rec/R-REC-V.574-5-201508-I/en) · [Prefijos del SI, NIST](https://www.nist.gov/pml/owm/metric-si-prefixes)
- El presupuesto de enlace usa la aproximación de espacio libre con la constante 32,44 solicitada. La distancia máxima es ideal. [UIT-R P.525-5](https://www.itu.int/rec/R-REC-P.525-5-202411-I/en)
- El filtro RC modela un polo ideal, con impedancia de fuente nula y salida sin carga. [Analog Devices, Basic Linear Design, cap. 8](https://www.analog.com/media/en/training-seminars/design-handbooks/basic-linear-design/chapter8.pdf)
- El diseño del divisor evalúa pares de la serie IEC elegida entre 0,1 Ω y menos de 10 MΩ por resistencia. Ordena por error nominal y muestra la tolerancia por separado. [IEC 60063:2015](https://webstore.iec.ch/en/publication/22011) · [Tabla de valores Vishay 28372](https://www.vishay.com/docs/28372/e-series.pdf)
- El estado se comparte mediante parámetros en el fragmento de la URL. Un fragmento no viaja en la petición HTTP. La entrada admite coma y punto decimal, signo y notación científica. Las cifras significativas afectan a la presentación.
- El sitemap enumera todas las páginas indexables y sus variantes. Las páginas de error llevan `noindex` y las rutas inexistentes devuelven 404. Los archivos de verificación de buscadores se conservan y quedan fuera del sitemap.
- La auditoría acepta el identificador de vocabulario de Schema.org en JSON-LD. El navegador lee ese bloque como datos y no consulta la dirección. Las páginas nuevas y el conversor actualizado comparten formato numérico y controles de copia. Los archivos de la versión anterior del conversor se conservan para las páginas ya cacheadas.
- Wrangler 4.164.0 se publicó el 17 de noviembre de 2026. Se fijó esa versión y se mantuvo el nombre y la fecha de compatibilidad del andamiaje. El bloqueo de dependencias fija `ws` 8.23.1 dentro de Miniflare por el aviso GHSA-37g9-w4hg-h9qr. [Metadatos de npm](https://registry.npmjs.org/wrangler/4.164.0) · [Aviso de seguridad](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)

## Ejecutar y probar

Usa Node.js 22 o superior y npm. Desde la raíz:

```sh
npm ci
npm run check
npm audit --audit-level=high
npx wrangler dev
```

Wrangler muestra la URL local. `npm run check` ejecuta las pruebas con `node:test` y verifica metadatos, recursos, enlaces, sitemap, presupuesto gzip y patrones de secretos. Los archivos publicados salen de `public/` directamente.

## Cómo añadir una herramienta

1. Fija un slug por idioma. Añade `public/herramientas/<slug-es>/index.html` y `public/en/tools/<slug-en>/index.html`. Conserva las rutas publicadas.
2. Implementa el cálculo en un módulo ES puro con fórmulas citadas y al menos 15 pruebas `node:test` de referencia, validación y límites. Usa el módulo común de números para parsear y formatear.
3. Añade etiquetas, unidades, ayuda y mensajes de error accesibles. Para las calculadoras de múltiples entradas, usa el montaje compartido en `tool-ui.js` y sus controles de copia, enlace y resultados.
4. Redacta en cada idioma contenido propio con fórmulas, fuentes, supuestos, descargo, dos ejemplos resueltos y cinco preguntas frecuentes. Incluye metadatos, JSON-LD y hreflang recíproco.
5. Enlaza la herramienta desde las portadas y los índices de ambos idiomas. Añade dos herramientas relacionadas por página y actualiza `public/sitemap.xml` con las dos rutas y sus alternativas.
6. Ejecuta `node scripts/set-base-url.mjs` con el origen configurado y `npm run check`. Verifica por teclado, en móvil y en ambos temas. Comprueba cabeceras, carga local y peso comprimido antes de abrir el PR.

Las [candidatas para próximas herramientas](docs/backlog.md) se mantienen en el backlog.

## Desplegar y cambiar el dominio

Producción usa Workers Builds con la rama `main` y el Worker `herramientas-ingenieria`. Revisa el titular, correo y URL base del encargo antes de publicar. Deben estar cumplimentados y sin corchetes. Con las pruebas en verde, fusiona la rama en `main`. Si ya hay credenciales de Cloudflare configuradas en el entorno y se necesita un despliegue manual, usa `npx wrangler deploy`.

`wrangler.jsonc` usa `assets.not_found_handling: "404-page"` para devolver el 404 más próximo. `public/_headers` define las cabeceras de seguridad y un caché de cinco minutos. Para sustituir un recurso con caché inmutable, crea una nueva ruta de versión, actualiza sus referencias y añade su regla a `_headers`. [Rutas estáticas](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/) · [Cabeceras](https://developers.cloudflare.com/workers/static-assets/headers/)

El origen actual se guarda en `public/config/site.json`. Para cambiarlo, añade el dominio únicamente cuando tengas autorización y Cloudflare lo sirva por HTTPS. Luego ejecuta estos comandos con el origen real:

```sh
node scripts/set-base-url.mjs https://herramientas.example
npm run check
```

El script actualiza los metadatos, JSON-LD, sitemap, robots y configuración. Repetirlo con el mismo origen conserva los archivos. Mantén las rutas publicadas y conserva el origen anterior utilizable durante una migración.

## Afiliación

`public/config/site.json` mantiene desactivadas la afiliación y la promoción Pro. Para habilitar la afiliación en el futuro, cada elemento de `affiliates.resources` admite `url` HTTPS, `title` con claves `es` y `en` y una `description` opcional con las mismas claves. El bloque solo aparece cuando `affiliates.enabled` vale `true` y hay un recurso válido en el idioma actual. Antes de añadir un enlace, revisa el aviso de afiliación visible y el destino. `proUpsell.enabled` queda reservado para una futura oferta.

## Qué debe comprobar la persona

1. Confirma los datos de publicación sin corchetes, ejecuta `npm run check` y comprueba que Workers Builds use el plan gratuito y la rama `main`.
2. Tras desplegar, verifica HTTP 200 en las portadas, los índices `/herramientas/` y `/en/tools/`, las cuatro calculadoras y las páginas legales en ambos idiomas, `/sitemap.xml` y `/robots.txt`.
3. Abre una ruta inexistente, también bajo `/en/`. Ambas deben responder 404 y enlazar al conversor en el idioma correspondiente.
4. Inspecciona la respuesta con `curl -I`. Comprueba Content-Security-Policy, X-Content-Type-Options, Referrer-Policy y Permissions-Policy. HTML debe tener caché corta y los recursos con ruta versionada, caché inmutable.
5. Usa el conversor por teclado y en móvil. Comprueba 30 dBm = 1 W, copia el resultado y reabre un enlace compartido. En Red, comprueba que las peticiones del sitio sean del mismo origen.
6. Ejecuta Lighthouse móvil sobre la portada y el conversor publicados. El objetivo es 95 o más en rendimiento, accesibilidad, buenas prácticas y SEO.
