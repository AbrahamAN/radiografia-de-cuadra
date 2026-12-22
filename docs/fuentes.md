# Fuentes de datos (etapa 1)

Verificado el 2026-12-08 contra el catálogo de BA Data (API CKAN) y descargando los archivos.
Estado: **v4, cerrada**: pasó dos rondas de verificación sin errores de cifras pendientes (ver "Registro del ciclo").

Convención: **[V]** verificado (medido o citado de la fuente), **[I]** inferido, **[?]** sin verificar.

## Tabla fuente / licencia / fecha / sirve

| Fuente | Licencia (según catálogo) | Datos más recientes | ¿Sirve? |
|---|---|---|---|
| Delitos (Mapa del Delito) | CC-BY | 2025 completo (2025-01-01 a 2025-12-31). No hay 2026. | Sí, sin prometer precisión de cuadra y sin presentar 2025 vs 2024 como tendencia |
| Reclamos por ruido (SUACI / BA Colaborativa) | CC-BY-2.5-AR | 2026 hasta 2026-11-17 (día parcial) | Sí, con trabajo de normalización |
| Inundaciones (Sitios pasibles de anegamiento) | CC-BY-2.5-AR | Versión 2019 | Sí, pero solo como "zona crítica en 2019" |
| Subte (estaciones) | CC-BY-2.5-AR | Archivo de 2022-11, 90 estaciones | Sí |
| Subte (bocas) | CC-BY-2.5-AR | Archivo de 2019-09 | Opcional, con advertencia de fecha |
| USIG (normalizador de direcciones) | No específica; solo CC BY 2.5 AR genérica del portal | API viva | Sí, con caché y atribución |

## Delitos
- Dataset: https://data.buenosaires.gob.ar/dataset/delitos
- **[V]** CSV 2025: 133.203 filas, cada una es un hecho (`cantidad` vale 1 en el 100%). Campos: `fecha`, `franja`, `tipo`, `subtipo`, `uso_arma`, `uso_moto`, `barrio`, `comuna`, `latitud`, `longitud`.
- **[V]** Tipos: Homicidios, Robo, Hurto, Lesiones, Amenazas, Vialidad. La descripción oficial del dataset menciona solo homicidios, hurtos, lesiones y robos, pero el CSV trae también Amenazas y Vialidad (21.871 filas, 16% del total).
- **[V]** Coordenadas inválidas: 2.517 filas en `0,0` y 265 `NULL` = 2.782 (2,1%). Los `0,0` son de Lesiones (1.410), Amenazas (693) y Vialidad (414); los `NULL` son de Hurto (134) y Robo (131). Hay que filtrarlas.
- **[V]** 86.540 puntos distintos sobre 130.421 filas válidas. 15.400 puntos se repiten y concentran 59.281 filas (45,5% de las válidas). El más repetido tiene 141 hechos.
- **[V]** La cantidad de decimales varía por tipo (Vialidad: 86% con 8 o más decimales; Robo: 50%).
- **[V]** El informe complementario 2023-2024 declara que se ubicó "al 99,87% de los registros" de robos 2024 por coordenadas, y que en propiedad se cuentan hechos "georeferenciados con precisión". No habla de anonimización.
- **[V]** Nota oficial del recurso 2025: el informe ejecutivo "se encuentra en revisión luego de una detección de errores".
- **[I]** Muchos hechos parecen geocodificados a una dirección o esquina, no a la posición exacta. No hay fuente que lo confirme.
- **[V]** Robo cae de 68.392 (2024) a 50.069 (2025), -26,8%, y Hurto de 62.771 a 49.641 (-20,9%). Lesiones (+22,5%), Amenazas (+33%) y Vialidad (+11%) suben; Homicidios queda en 78. Total: 158.838 a 133.203 (-16%).
  - El CSV 2024 coincide con el informe complementario (68.392 robos). El resumen ejecutivo 2025 publica la misma baja ("disminución del 27%") y dice que todos los meses de 2025 están por debajo.
  - 2025 está completo: hay datos hasta el 2025-12-31 y robos los 365 días. Robo mensual tiene tendencia descendente con altibajos, de 4.802 (enero) a 3.759 (diciembre).
  - El informe 2023-24 declara que excluye lo calificado preliminarmente como tentativa o frustrado; que en delitos contra la propiedad (robo y hurto) solo cuenta hechos con denuncia formalizada dentro de los 30 días y georreferenciados con precisión; y que las recalificaciones entran en la próxima actualización. El resumen 2025 no repite esos criterios ni dice que cambiaron.
  - La nota oficial del recurso 2025 dice que su informe ejecutivo está "en revisión luego de una detección de errores". El PDF ejecutivo sigue publicado y coincide con el CSV, pero eso no los valida entre sí: ambos vienen del mismo organismo y el PDF puede ser la versión con errores.
  - **[I]** Que caigan juntos Robo y Hurto mientras suben los otros tipos apunta a un cambio de registro o a un rezago en el último año, más que a una caída real. No se pudo separar cuánto es cada cosa.
  - **Advertencia para el informe:** los datos 2025 son preliminares; no presentar la comparación con años anteriores como tendencia real.
- **[?]** La metodología (`MDD2022_00_metodologia.pdf`) son imágenes sin texto y no se pudo leer. Sigue pendiente.
- **Consecuencia:** no prometer precisión de sub-cuadra; agrupar por radio y decir que la ubicación es aproximada.

## Reclamos por ruido (SUACI)
- Dataset: https://data.buenosaires.gob.ar/dataset/sistema-unico-atencion-ciudadana
- **[V]** Filas de ruido (filtro `ruido`/`vibraci`, incluye RAC y chapa metálica): 2022 4.994, 2023 5.221, 2024 2.803, 2025 4.492, 2026 5.014. Cobertura de coordenadas: 99,86% (2022), 99,77% (2023), 99,18% (2024), 99,64% (2025), 99,60% (2026); mínimo 99,2%.
- **[V]** Cuatro formatos distintos:
  - 2022-2023: separador `;`, coma decimal. `lat`/`long` traen x,y planos (no son grados; `long`=x, `lat`=y). Los grados están en `lat_wgs84`/`long_wgs84`. Fechas ISO, hora de 24 h.
  - 2024: igual, pero con fechas `d/m/Y`.
  - 2025: separador coma. `lat`/`long` también son x,y planos (valores de 93.954 a 109.892; ninguna fila en grados) y **no existen** las columnas `*_wgs84`. Hora en AM/PM.
  - 2026: columnas renombradas `x`/`y`, mismo sistema plano, sin columnas en grados. Hora en AM/PM.
  - Conclusión: de 2022 a 2026 el sistema plano es el mismo; solo cambian los nombres de columna.
- **[V]** x,y es Gauss-Krüger CABA (POSGAR 2007) con falso este y norte de 100000. Proyección que mejor ajustó: `+proj=tmerc +lat_0=-34.6292666666667 +lon_0=-58.4633083333333 +k=1 +x_0=100000 +y_0=100000 +ellps=WGS84`. Validada contra las columnas oficiales `lat_wgs84`/`long_wgs84` de 12.976 filas (2022-2024): error mediano 0,75 m, máximo 1,1 m. Contra USIG (40 direcciones de 2025 y 2026): mediana de 3,5 a 4,5 m, con cola larga por interpolación de altura (máximos de 16,9 m y 121 m).
- **[V]** El offset de 100000 salió del ajuste con los datos y quedó validado con el error de arriba. Ninguna fuente oficial lo declara: las aclaraciones metodológicas solo dicen "Coordenada de geo posicionamiento".
- **[V]** Los nombres de la prestación cambian por año y hay que normalizarlos (por ejemplo "(INACTIVA) Ruidos molestos y vibraciones" en 2022-2024; "Ruidos molestos provenientes de fuentes fijas…" en 2025-2026; "Vibraciones" aparece en 2026).
- **[I]** "Consulta técnica… RAC" es administrativa y "chapa metálica" es un reclamo de obra en calle: probablemente no son ruido ambiental y conviene excluirlas.
- **[V]** 2024 es atípico: 2.803 filas (enero 379, febrero 98), contra 4.500 a 5.200 en los demás años. **[I]** Probable cambio de catálogo de prestaciones; la causa no está confirmada. Evitar comparar 2024 con otros años.
- **[V]** El archivo 2026 termina el 2026-11-17 con 667 filas ese día (lo típico en días hábiles previos es de 4.100 a 5.100, con excepciones desde 1.803). Frecuencia de actualización declarada: semestral. **[I]** Tratar noviembre como parcial o cortar en octubre.
- **[V]** Tamaño: el total de reclamos de un año pesa entre 125 y 277 MB y tiene muchas filas sin coordenada fuera de ruido; hay que filtrar al cargar.

## Inundaciones
- Dataset: https://data.buenosaires.gob.ar/dataset/sitios-posibles-anegamiento
- **[V]** Versión 2019: 129 polígonos. `Clasif`: "Sector Crítico" 114 y "Sector a monitorear" 15 (los 15 en la Comuna 10). `Id` solo tiene 3 valores, no sirve de identificador.
- **[V]** Son manchas (MULTIPOLYGON), no calles ni cuencas: mediana de 0,077 km² y máximo de 2,16 km² (área geodésica; suman 24,5 km²).
- **[V]** La descripción oficial solo dice "calles posibles de anegamientos por precipitación" y no define `Clasif`.
- **[I]** "Crítico" y "a monitorear" parecen una clasificación operativa de Defensa Civil.
- **[V]** Versiones previas: 2003 (157 filas, otro esquema), 2014 (126), 2018 (127).
- **[V]** Complemento: dataset "Operativos de Defensa Civil" (https://data.buenosaires.gob.ar/dataset/operativos-defensa-civil), CC-BY-2.5-AR, puntos con fecha y dirección, 2022 solo en SHP. No hay 2023 en adelante. El CSV 2021 tiene 6.457 filas, 197 con suceso "INUNDACION" y 22 "DESAGOTE".
- **[V]** El mismo dataset trae el recurso "Sectores susceptibles de anegamiento por precipitaciones (SHP)" (2022-06-28): un RAR con extensión `.zip`, 127 polígonos con los mismos campos. **[I]** Parece la versión 2018 reempaquetada, no una capa nueva.
- **[V]** De 2005 a 2021 hay un CSV por año salvo 2012, que solo está en SHP.
- **[?]** La red hidrométrica de la Ciudad existe, pero no se confirmó que sus datos sean un dataset abierto ni su licencia. No se buscaron SMN, ACUMAR ni APrA.
- **Consecuencia:** el informe debe decir "zona identificada como crítica en 2019", nunca "riesgo de inundación".

## Subte
- Dataset: https://data.buenosaires.gob.ar/dataset/subte-estaciones
- **[V]** GeoJSON de puntos con 90 estaciones: A 18, B 17, C 9, D 16, E 18, H 12. 88 nombres únicos ("Retiro" en C y E, "Pueyrredon" en B y D son estaciones distintas).
- **[?]** Que no falten estaciones posteriores a 2022-11 no está verificado: Wikipedia no sostiene claramente esas cantidades y no se contrastó con SBASE ni con noticias de 2025-2026.
- **[V]** Algunos nombres vienen con caracteres rotos por encoding; hay que normalizarlos.
- **[V]** Dataset de bocas (https://data.buenosaires.gob.ar/dataset/bocas-subte): 379 puntos con calle, altura, línea y accesibilidad; el CSV es de 2019-09-13 y las otras versiones se subieron en 2023-03 sin fecha de contenido. **[I]** Pueden faltar bocas posteriores.

## USIG
- **[V]** `https://servicios.usig.buenosaires.gob.ar/normalizar/?direccion=...&geocodificar=true` responde 200 en unos 0,22 s, sin API key, con `Access-Control-Allow-Origin: *` y `Cache-Control: max-age=300`. Se puede llamar desde el navegador.
- **[V]** Errores: devuelve HTTP 200 con `errorMessage` y lista vacía ("La calle CORRIENTES no existe a la altura 99999"; con una calle inexistente el mensaje es "Calle inexistente: …"). No sirve mirar el status.
- **[V]** Ambigüedad: "Santa Fe 1234" sin "CABA" devuelve 10 resultados de varios partidos (CABA primero). Hay que agregar ", CABA" o filtrar `cod_partido == "caba"`. En CABA `coordenadas.x/y` vienen como string.
- **[V]** Términos: la única licencia escrita es "Los contenidos de buenosaires.gob.ar están licenciados bajo Creative Commons Reconocimiento 2.5 Argentina". No menciona límites, key ni caché. La guía de la API de BA Data pide citar fuente y licencia, evitar peticiones masivas o en paralelo y guardar localmente los recursos estáticos.
- **[I]** Esa licencia habla de "contenidos" y no dice que cubra el servicio. Cachear y citar a "Gobierno de la Ciudad de Buenos Aires - USIG" es lo prudente.
- **[?]** No se pudo abrir el manual PDF de USIG (error de certificado) ni probar límite de ráfagas.
- **[V]** Georef (https://apis.datos.gob.ar/georef/api/direcciones) devolvió HTTP 521: no sirve como respaldo hoy.

## Riesgos para la etapa 2
1. Precisión de coordenadas de delitos (ver arriba); decir "aproximada" en el informe.
2. Inundaciones con datos de 2019.
3. USIG sin términos claros ni SLA y sin respaldo: cachear y atribuir.
4. Cuatro formatos distintos de SUACI y prestaciones que cambian de nombre: la carga necesita un normalizador con tests.
5. El catálogo devolvió 503 varias veces: la carga tiene que reintentar.
6. Atribución obligatoria CC-BY en el README y en el informe.

## Registro del ciclo
- Ronda 1: investigadores (delitos, USIG, SUACI, inundaciones y subte) > redactor (v2) > verificador: 9 correcciones.
  - Errores corregidos en v3: 2025 de SUACI no viene en grados; cobertura mínima 99,2%; tamaños de polígonos; peso de archivos; mensaje de error de USIG; CSV de 2012; fecha de bocas; Wikipedia no sostiene el subte; conclusión sobre 2024.
  - Caída de Robo 2025 investigada y documentada arriba (sin explicación confirmada).
- Ronda 2: verificador sobre lo cambiado (delitos, SUACI, anegamiento, coherencia): 0 errores de cifras, 5 retoques de redacción, ya aplicados en v4. No quedó nada para volver al investigador.
- Siguen sin verificar ([?]): metodología de delitos (PDF de imágenes), manual de USIG (error de certificado), red hidrométrica, contraste del subte con SBASE. Consulta posible: datosabiertos@buenosaires.gob.ar.

## Anexo (2026-12-22): comercios y servicios alrededor (OpenStreetMap vía OpenFreeMap)

No es una fuente de BA Data y no pasó por el ciclo de verificación de las cinco anteriores: se agregó con el rediseño de la web (ver `docs/web.md`, v6). Etiquetas: **[V]** verificado con una consulta real el 2026-12-22, **[I]** inferido, **[?]** sin verificar.

| Dato | Estado | Detalle |
|---|---|---|
| La capa `poi` de los mapas de OpenFreeMap trae comercios y servicios de Buenos Aires | **[V]** | Se leyó con `querySourceFeatures` en un navegador real: 3.783 puntos en una zona de ~900 m del Obelisco (con duplicados entre teselas). |
| Las claves `clase/subclase` usadas existen | **[V]** | Por ejemplo `butcher/butcher` (6), `grocery/supermarket` (51), `grocery/greengrocer` (14), `bakery/bakery` (38), `pharmacy/pharmacy` (71), `bar/bar` (54), `bar/nightclub` (9), `railway/subway` (21 repetidos). La lista completa está en `apps/web/src/lib/categorias.ts` y un test falla si una categoría no aparece en la muestra real. |
| Licencia | **[V]** | OpenStreetMap, ODbL; OpenFreeMap © OpenMapTiles. La atribución se muestra en el mapa y en la lista. |
| Las teselas de zoom bajo traen menos comercios | **[V]** | Por eso la lista solo se arma con el mapa acercado a 14 niveles o más. |
| Los datos son completos | **No** | Es un mapa colaborativo: en el microcentro hay solo 6 carnicerías cargadas, y muchos comercios no tienen nombre. La web lo dice. |
| Los comercios de OpenStreetMap coinciden con el dataset de subte de BA Data | **No siempre** | Av. Corrientes 1234: BA Data da 275 m (Tribunales); OpenStreetMap tiene una estación de la línea B a 262 m. No se resolvió: se muestran las dos, cada una con su fuente. |
| Cuándo se actualizan las teselas | **[?]** | No se verificó con qué frecuencia OpenFreeMap regenera las teselas. |

## Anexo (2026-12-22): barrios y enlaces a los portales de alquiler

Se agregó con los botones «Alquileres en {barrio}» (ver `docs/web.md`, v7). **No usamos ninguna API de los portales ni mostramos sus avisos**: son enlaces. Etiquetas: **[V]** verificado el 2026-12-22 contra la página real, **[I]** inferido por el patrón, **[?]** sin verificar.

| Dato | Estado | Detalle |
|---|---|---|
| Barrios de la Ciudad (BA Data, «Barrios») | **[V]** | 48 polígonos (`Polygon`, campo `nombre`, `comuna`), GeoJSON de 740 kB. Licencia **CC-BY-2.5-AR**. El dataset se actualiza cada trimestre. Se simplifica a ~9 m (36 kB) con `apps/api/scripts/barrios.ts`: solo sirve para elegir a qué búsqueda de alquileres mandar, no para calcular el informe. |
| Ninguno de los portales ofrece una API abierta para leer avisos | **[V]** | ZonaProp y Argenprop tienen APIs para que las inmobiliarias *publiquen* (con credenciales que dan ellos); Airbnb solo da acceso a socios y hoy no acepta solicitudes; Mercado Libre tiene una API de inmuebles pero la búsqueda pide una app registrada y un token. Por eso son enlaces. |
| ZonaProp: `/departamentos-alquiler-{barrio}.html` | **[V]** para 13 barrios, **[I]** para el resto | Verificados con la página real o con las páginas que su buscador tiene indexadas: Agronomía, Almagro, Palermo, La Boca, Pompeya, Villa Santa Rita, Núñez, Monserrat, Villa del Parque y Villa General Mitre, entre otros. ZonaProp (Cloudflare) bloquea el pedido automático sostenido, así que no se pudieron verificar los 48 de a uno. Excepciones: `nueva-pompeya` es `pompeya` y `villa-gral-mitre` es `villa-general-mitre`. |
| Argenprop: `/departamentos/alquiler/{barrio}` | **[V]** los 48 | Con un navegador real. Excepciones: `la-boca` es `boca` (con el nombre de BA Data manda a un listado de todo el país), `nueva-pompeya` es `pompeya` (manda a Santa Fe), `villa-santa-rita` es `barrio-santa-rita` (manda a Córdoba) y `villa-gral-mitre` es `villa-general-mitre`. |
| Mercado Libre: `/departamentos/alquiler/capital-federal/{barrio}/` | **[V]** los 48 | Con un navegador real. Un nombre que no conoce **no da error**: redirige a una búsqueda de texto con 200. Excepción: `villa-santa-rita` es `santa-rita`. («Villa Gral. Mitre» sí es `villa-gral-mitre`.) |
| Qué pasa si un portal cambia su formato | **[?]** | No se monitorea. Un enlace roto en ZonaProp/Argenprop mandaría a un listado genérico o a un error del portal; en Mercado Libre, a una búsqueda de texto. Un test comprueba que cada uno de los 48 barrios tenga un enlace bien formado y que cada excepción corresponda a un barrio real, pero **no consulta los portales**. |
| Qué sale de nuestra web al tocar un botón | **[V]** | Solo la URL del portal con el nombre del barrio. No se manda la ubicación exacta ni las coordenadas. El enlace abre en otra pestaña con `noopener noreferrer`. |

