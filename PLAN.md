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

Próximo paso: etapa 1. Si los datos no alcanzan, decirlo antes de programar.
