# Dominio: qué se calcula alrededor de una dirección (etapa 2a)

Estado: **v2** (corregida tras la verificación: 9 cambios obligatorios aplicados) e **implementada en `packages/dominio`** (84 tests, más 2 de aceptación contra los CSV reales).
Se apoya en `docs/fuentes.md` (cada límite de datos que aparece acá viene de ahí).

## Objetivo

Dada una dirección de CABA, devolver un informe con cuatro indicadores calculados sobre un
radio, cada uno con su fuente, su fecha y sus límites. Todo número que se muestre tiene que
poder rastrearse a una fuente verificada.

## Parámetros

| Parámetro | Valor | Nota |
|---|---|---|
| `radioMetros` | 300 por defecto; múltiplos de 50 entre 150 y 500 (150, 200 … 500) | Cualquier otro valor: error `RADIO_INVALIDO`. Son 8 radios porque la grilla del percentil se precalcula por radio. |
| Ventana temporal | Año calendario 2025 (2025-01-01 a 2025-12-31) | Delitos y ruido usan la misma ventana. 2026 no se usa porque está incompleto. |
| Distancia | Haversine sobre WGS84, en metros, sin redondear | Un hecho cuenta si `distancia <= radioMetros` (el borde cuenta como dentro) |

## Resolución de la dirección (puerto `Geocodificador`)

- Entrada: texto libre. Se le agrega `, CABA` antes de consultar.
- Adaptador USIG: se queda con el primer resultado cuyo `cod_partido` sea `caba` y parsea `coordenadas.x/y` (vienen como string; x = longitud, y = latitud).
- Respuesta vacía o con `errorMessage` (USIG responde HTTP 200 en esos casos): error `DIRECCION_NO_ENCONTRADA`, con el mensaje original.
- Sin resultado de CABA: error `DIRECCION_FUERA_DE_CABA`.
- El adaptador cachea por dirección normalizada y no hace llamadas en paralelo ni en ráfaga (ver `fuentes.md`, sección USIG).
- Tiene que poder reemplazarse por otro adaptador sin tocar el dominio.

## Indicadores

### 1. Delitos
- Universo: filas de `delitos_2025.csv` con `tipo` en {Homicidios, Robo, Hurto, Lesiones}. Amenazas y Vialidad quedan fuera por defecto (la descripción oficial del dataset solo menciona los cuatro primeros) y se pueden pedir con `incluirTipos`.
- Se descartan antes de contar: `latitud`/`longitud` nulas, en `0,0` o fuera de CABA. "Fuera de CABA" es fuera del límite de la Ciudad: hasta tener el polígono se usa el rectángulo lat -34,7055 a -34,5265 y lon -58,5315 a -58,3335 (medido en 2025: 0 filas descartadas por este criterio; el test lo exige).
- Cifras por universo (2025), que el informe debe citar con su universo:

| Universo | Filas | Descartadas | Válidas | En puntos repetidos |
|---|---|---|---|---|
| 4 tipos por defecto (Homicidios, Robo, Hurto, Lesiones) | 111.332 | 1.675 | 109.657 | 45,9% |
| 6 tipos (con `incluirTipos`) | 133.203 | 2.782 | 130.421 | 45,5% |
- Cada fila cuenta 1 (`cantidad` vale 1 en todas).
- Resultado: conteo por tipo y total dentro del radio, más el percentil contra la ciudad.
- Reglas de honestidad:
  - Siempre rotular "ubicación aproximada" y mostrar la cifra de puntos repetidos del universo usado (hasta 141 hechos en un mismo punto).
  - Decir "hechos registrados en el Mapa del Delito", con "datos 2025 preliminares" en el mismo párrafo. El Mapa no incluye todo (en 2023-24 excluía lo calificado preliminarmente como tentativa; no está confirmado para 2025).
  - No comparar con 2024 ni mostrar tendencia (Robo -27% y Hurto -21% sin explicación confirmada; el recurso 2025 está "en revisión por errores").
  - No redactar en términos de seguridad o peligrosidad ni usar calificativos ("tranquila", "segura", "peligrosa"); solo conteos y comparación.

### 2. Ruido
- Universo: reclamos de SUACI con `fecha_ingreso` entre 2025-01-01 y 2025-12-31 cuya prestación se normaliza a una de estas categorías (la comparación ignora mayúsculas y acentos y es por fragmentos, porque el archivo trae el encoding roto):
  - `fuentes_fijas_comerciales`: "Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas".
  - `fuentes_fijas_no_comerciales_y_moviles`: "Ruidos Molestos y Vibraciones proveniente de fuentes fijas de establecimientos que NO ejerzan actividades económicas y fuentes móviles" (texto real de 2025; en 2026 el texto cambia).
  - `vibraciones`: prestación "Vibraciones". Existe solo desde 2026: con la ventana 2025 vale siempre 0 y no se muestra.
  - `ruido_general_historico`: "(INACTIVA) Ruidos molestos y vibraciones" (2022-2024). No aparece en 2025; existe para que la serie histórica no se pierda.
- Se excluyen: consultas RAC (trámite administrativo) y "chapa metálica / ajuste por ruidos molestos" (reclamo de obra en calle).
- Coordenadas: en 2025, `lat`/`long` son x,y planos y se convierten a grados (ver "Conversión de coordenadas"). Se descartan filas sin coordenada (16 de 4.492 en 2025, 15 dentro del universo).
- Resultado: conteo por categoría y total dentro del radio, más el percentil.
- Control de aceptación: el total de la ciudad en 2025 con estas reglas es **3.915** antes de descartar filas sin coordenada (2.729 + 1.186; 4.492 menos 424 de chapa y 153 de RAC) y **3.900** con coordenada (15 sin ubicación).
- Reglas: un reclamo no es un hecho confirmado. El informe dice "reclamos" y agrega "refleja cuánto se reclama, no cuánto ruido hay".

### 3. Inundaciones
- Universo: 129 polígonos de "Sitios pasibles de anegamiento" versión 2019 (114 `Sector Crítico`, 15 `Sector a monitorear`).
- Resultado:
  - `dentroDeSector`: verdadero si el punto cae en un polígono, con su `Clasif`.
  - `distanciaASectorMetros`: distancia al borde del polígono más cercano (0 si está adentro).
- Reglas: fuera de un polígono el informe dice "no figura en el relevamiento 2019", nunca "sin riesgo"; la distancia no es un riesgo gradual. La frase del informe es siempre "zona identificada como crítica en el relevamiento 2019"; nunca "riesgo de inundación". Los polígonos son manchas chicas (mediana 0,077 km²), no calles.

### 4. Subte
- Universo: 90 estaciones del GeoJSON (88 nombres únicos; "Retiro" y "Pueyrredon" aparecen en dos líneas con puntos distintos).
- Resultado: estación más cercana (nombre, línea) y distancia en línea recta en metros, "según archivo de 2022-11", sin implicar tiempo ni acceso. Opcional: las 3 más cercanas.
- Se normaliza el encoding roto de los nombres al cargar.
- Fuera de alcance de la v1: bocas (el dataset es de 2019 y puede estar desactualizado) y tiempo caminando.

## Comparación con el resto de la ciudad (percentil)

- Se genera una grilla regular de puntos (separación 250 m) dentro del límite de CABA. Entran solo los puntos cuyo círculo de radio `radioMetros` queda completo dentro del límite, para que la comparación sea justa. El mismo indicador se calcula con el mismo radio en cada punto.
- Resultados por indicador:
  - `percentilMenor`: % de puntos de la grilla con conteo **estrictamente menor** al de la dirección.
  - `percentilIgual`: % con conteo igual.
  - `medianaCiudad` y `puntosGrilla` (N), que siempre se muestran.
- Banda sin colores de alarma, calculada sobre `percentilMenor`: `bajo` hasta 33, `medio` hasta 66, `alto` por encima. Nunca se muestra la palabra "alto" aislada: el texto es "el X% de la ciudad tiene menos reclamos (o hechos) que esta zona; el Q% tiene lo mismo".
- Si el conteo de la dirección es **0**, no hay banda: el texto dice "0 reclamos (o hechos); el Q% de la ciudad también tiene 0 en este radio". Medido para ruido 2025, el Q% con conteo cero es 69,6% a 150 m, 40,3% a 300 m y 21,9% a 500 m, aproximando la ciudad con puntos a menos de 400 m de algún delito (sin polígono real).
- Si el círculo de la dirección no queda completo dentro de CABA, se devuelve `RADIO_CORTADO_POR_LIMITE` y el texto dice "parte del radio queda fuera de la Ciudad; el conteo puede ser menor". El conteo no se ajusta.
- La grilla se precalcula en la carga de datos (etapa 3); el dominio solo recibe los conteos por punto.
- **Pendiente:** hace falta una fuente verificada del límite de CABA (por ejemplo el dataset de comunas o barrios de BA Data) para el descarte "fuera de CABA", la grilla y la advertencia de borde.

## Conversión de coordenadas (SUACI)

Función pura de x,y planos a lon,lat, con la proyección Gauss-Krüger de CABA:
`+proj=tmerc +lat_0=-34.6292666666667 +lon_0=-58.4633083333333 +k=1 +x_0=100000 +y_0=100000 +ellps=WGS84`.
Validada contra las columnas oficiales en grados de 2022-2024: error mediano 0,75 m, máximo 1,1 m.
Casos de prueba: x,y devueltos por USIG con `srid=97433` (el mismo sistema plano de SUACI) y lon,lat de USIG en WGS84. Tolerancia: 5 m.

| Dirección | x | y | lon | lat |
|---|---|---|---|---|
| Artigas 5139 | 96542,9988 | 105493,7152 | -58,500976 | -34,579742 |
| Bulnes 1309 | 104255,3732 | 103632,7562 | -58,416914 | -34,596514 |
| Olavarría 1574 | 108300,2379 | 98860,4170 | -58,372776 | -34,639508 |
| Rivadavia 4894 | 102710,8920 | 101340,3936 | -58,433742 | -34,617183 |

(Una versión anterior de esta tabla tenía mal el x,y de Rivadavia 4894; la corrigió el verificador.)

## Contrato de salida (reglas que luego hereda la API)

- Distancias en metros (enteros), conteos enteros, fechas ISO 8601, porcentajes en 0-100 con un decimal.
- Cada indicador trae `fuente` (nombre, URL, licencia, fecha del dato más reciente) y `advertencias` (lista de códigos).
- Códigos de advertencia previstos: `UBICACION_APROXIMADA`, `DATO_2019`, `DATOS_2025_EN_REVISION`, `SIN_COMPARACION_ANUAL`, `RADIO_CORTADO_POR_LIMITE`.
- Errores con forma `{ codigo, mensaje }`. Códigos: `DIRECCION_NO_ENCONTRADA`, `DIRECCION_FUERA_DE_CABA`, `RADIO_INVALIDO`, `GEOCODIFICADOR_NO_DISPONIBLE`.
- Atribución CC-BY obligatoria en cada respuesta e informe: "Gobierno de la Ciudad de Buenos Aires, BA Data" más la licencia.

## Plan de tests (2b)

1. Conversión de coordenadas: las cuatro filas con tolerancia de 5 m.
2. Distancia Haversine contra pares conocidos, y borde: un punto a exactamente `radioMetros` cuenta como dentro.
3. Normalizador de ruido: los nombres de 2022 a 2026 caen en su categoría o en exclusión; mayúsculas, acentos y encoding roto no cambian el resultado.
4. Descarte de delitos: `0,0`, `NULL` y fuera del rectángulo no se cuentan. Totales de 2025: 6 tipos 130.421 válidas, 4 tipos 109.657.
5. Control de ruido 2025: 3.915 antes de descartar sin coordenada y 3.900 después.
6. Conteo por radio: puntos justo dentro, justo fuera y sobre el borde.
7. Inundación: punto dentro, afuera cerca y afuera lejos de un polígono de prueba.
8. Subte: caso con estaciones homónimas (Retiro).
9. Percentil: empates, conteo cero (sin banda), mínimo, máximo y círculo cortado por el límite.
10. Geocodificador: respuestas simuladas de USIG (válida, vacía con `errorMessage`, ambigua con varios partidos, sin CABA).
11. Frases del informe: ninguna contiene "tendencia", "aumentó", "bajó", "peligrosa", "segura", "tranquila", "riesgo de inundación" ni la palabra "alto" aislada, y los textos de ruido incluyen "refleja cuánto se reclama".

## Fuera de alcance de la etapa 2

Base de datos, API, carga de archivos, mapa y web. Series temporales y tendencias. Cualquier puntaje único de "calidad de la cuadra".

## Decisiones abiertas

1. Fuente del límite de CABA para la grilla, el descarte y el borde (etapa 3).

Decididas: proyección con `proj4`; grilla de 250 m; `incluirTipos` entra en la v1.

## Cómo se corre el control de aceptación

`npm test` corre los 84 tests unitarios. Los dos de aceptación contra los CSV reales se saltean salvo que `DATOS_DIR` apunte a una carpeta con `delitos_2025.csv` y `sistema-unico-de-atencion-ciudadana-2025.csv`. Resultado verificado el 2026-12-08: delitos 4 tipos 111.332 / 1.675 / 109.657 (45,9% en puntos repetidos); 6 tipos 133.203 / 2.782 / 130.421 (45,5%); ruido 3.915 / 15 sin ubicación / 3.900.

## Qué quedó para la etapa 3 (API)

- Adaptador HTTP de USIG (el dominio ya trae el puerto, la interpretación de la respuesta y la consulta con ", CABA"), con caché y sin llamadas en paralelo.
- Carga repetible de los CSV (decodificar bien el encoding; el dominio ya tolera el roto), límite de CABA y grilla de 250 m precalculada.
- Consultas espaciales con PostGIS en lugar de recorrer todos los hechos.
