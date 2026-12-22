# Radiografía de la cuadra (nombre provisorio)

Documento de traspaso. Escrito el 2026-12-08. Todavía no hay código ni repo git.

## Idea elegida

Antes de alquilar o comprar en CABA, ponés una dirección y ves inundaciones, delitos,
reclamos por ruido y subte cercano, en un solo informe.

En una búsqueda no apareció nada que junte todo. Hay informes parciales, por ejemplo
Urbicota (normativa del lote): https://urbicota.com.ar/guias/smp-como-encontrar-tu-parcela

## Contexto y preferencias

- Soy desarrollador full-stack en Buenos Aires (React, TypeScript, Node/NestJS, PostgreSQL, AWS).
- Hablame en español rioplatense (voseo), claro y corto.
- Es un mini proyecto para mi GitHub: que se pruebe desde un link y muestre las tecnologías.
- Proyecto anterior: "¿Cierra el número?" (https://cierra-el-numero.vercel.app): monorepo con
  dominio compartido, API NestJS con puertos y adaptadores, web con Tailwind, PostgreSQL Neon,
  CI y Vercel Services.
- No usar código ni datos de mis empleadores.
- La carpeta AbrahamNav es mi portfolio y no se toca para esto.

## Plan por etapas (provisorio)

1. **Datos.** Comprobar que cada fuente de la Ciudad se pueda descargar, tenga ubicación,
   esté actualizada y permita el uso. Fuentes a revisar: inundaciones, delitos,
   reclamos por ruido, subte, y el normalizador de direcciones (USIG).
   Termina con una tabla fuente / licencia / fecha / sirve o no. NADA DE ESTO ESTÁ VERIFICADO.
2. **Dominio.** Qué se calcula alrededor de una dirección (radio, conteos, comparación con
   el resto de la ciudad), con tests.
3. **API.** NestJS y PostgreSQL con PostGIS, carga de datos repetible.
4. **Web.** Buscador de dirección, mapa e informe, con direcciones de ejemplo.
5. **Publicación.** CI, deploy y README con fuentes, fechas y límites.

## Requisito transversal: design system

Tanto el front como el backend tienen que tener su propio design system, o al menos sus
partes más importantes y llamativas, y mostrarse en el README o en otra parte visible del
proyecto.

- **Front:** tokens (color, tipografía, espaciado), componentes clave (buscador, tarjeta de
  indicador, mapa, informe) y una página de catálogo publicada.
- **Backend:** convenciones de la API como "design system" del contrato: formato de errores,
  nombres y unidades de los indicadores, versionado, ejemplos de respuesta y diagrama de
  puertos y adaptadores.
- Cada etapa 2 a 5 debe dejar su parte documentada para mostrarla en el README.

## Método de investigación

Cada hallazgo de fuentes pasa por el ciclo investigador > redactor > verificador > resultado.
Si el verificador encuentra algo, vuelve al investigador. Registro en `docs/fuentes.md`.

## Estado (2026-12-08)

| Etapa | Estado | Dónde |
|---|---|---|
| 1. Datos | Hecha, verificada en dos rondas | `docs/fuentes.md` |
| 2. Dominio | Hecha: 130 tests y control contra los CSV reales | `docs/dominio.md`, `packages/dominio` |
| 3. API | Hecha: carga repetible con PostGIS, paridad con la referencia en memoria, revisión independiente | `docs/api.md`, `docs/api-diseno.md`, `apps/api` |
| 4. Web | Hecha: 347 tests unitarios y 68 e2e, accesibilidad con axe, revisión independiente. Rediseño del 2026-12-22: el mapa de la Ciudad es la pantalla principal, con paneles flotantes los comercios de alrededor como pines (OpenStreetMap) y botones que llevan a las búsquedas de alquiler del barrio | `docs/web.md`, `apps/web` |
| 5. Publicación | **Hecha**: https://radiografia-de-cuadra.vercel.app (Vercel + Neon), CI en GitHub, prueba de humo contra producción | `docs/despliegue.md` |

Método: cada etapa se investiga, se redacta y la verifica alguien que no la escribió; si el verificador
encuentra algo, se vuelve a investigar. Estado de las revisiones independientes:

- Etapa 1 (fuentes): dos rondas de verificación, ambas cerradas.
- Etapas 2 y 3 (dominio y API): spec verificada y revisión independiente del código (el dominio entró en la revisión de la etapa 3).
- Etapa 4 (web): spec verificada y revisión independiente del código (3 defectos altos y 7 medios corregidos, con test).

Próximo paso: no hay uno obligatorio. Pendientes menores en `docs/despliegue.md` (variables sobrantes de la integración de Neon, aviso de `pg`).
