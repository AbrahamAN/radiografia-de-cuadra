import { CODIGOS_ADVERTENCIA, type Informe } from '@radiografia/dominio/contrato';
import { useState, type ReactNode } from 'react';
import ejemploCorrientes from '@docs/ejemplos/informe-corrientes-1234.json';
import ejemploMendoza from '@docs/ejemplos/informe-av-don-pedro-de-mendoza-1500.json';
import { ErrorDeApi, type CodigoErrorWeb } from '../api/cliente';
import { Advertencia } from '../componentes/Advertencia';
import { BarraComparacion } from '../componentes/BarraComparacion';
import { Boton } from '../componentes/Boton';
import { CampoDireccion } from '../componentes/CampoDireccion';
import { ChipsDeCategorias } from '../componentes/ChipsDeCategorias';
import { EstadoCargando } from '../componentes/EstadoCargando';
import { EstadoError } from '../componentes/EstadoError';
import { IconoCategoria } from '../componentes/Iconos';
import { NumeroPrincipal } from '../componentes/NumeroPrincipal';
import { QueHayAlrededor } from '../componentes/QueHayAlrededor';
import { SelectorRadio } from '../componentes/SelectorRadio';
import { TarjetaIndicador } from '../componentes/TarjetaIndicador';
import { CATEGORIAS, CATEGORIAS_POR_DEFECTO, type IdCategoria } from '../lib/categorias';
import { relacionDeContraste } from '../lib/contraste';
import type { Lugar } from '../lib/lugares';
import { usePantalla } from '../lib/use-pantalla';
import { MINIMO, PARES, TOKENS, type NombreDeToken } from '../estilos/tokens';

const corrientes = ejemploCorrientes as unknown as Informe;
const mendoza = ejemploMendoza as unknown as Informe;

/** Cada ejemplo se muestra en los dos temas a la vez: cualquier elemento con data-tema pinta sus propias variables. */
function EnAmbosTemas({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(['claro', 'oscuro'] as const).map((tema) => (
        <div key={tema} data-tema={tema} className="flex min-w-0 flex-col gap-4 rounded-tarjeta border border-borde p-4">
          <p className="m-0 text-xs font-semibold uppercase tracking-wide text-atenuado">Tema {tema}</p>
          {children}
        </div>
      ))}
    </div>
  );
}

function Seccion({ id, titulo, descripcion, children }: { id: string; titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="m-0 text-2xl font-semibold text-tinta">
        {titulo}
      </h2>
      {descripcion && <p className="m-0 max-w-3xl text-base text-atenuado">{descripcion}</p>}
      {children}
    </section>
  );
}

const LUGARES_DE_EJEMPLO: Lugar[] = [
  { id: 'a', categoria: 'farmacias', nombre: 'Farmacia de ejemplo', punto: { lat: -34.6, lon: -58.38 }, distanciaMetros: 40 },
  { id: 'b', categoria: 'farmacias', nombre: null, punto: { lat: -34.6, lon: -58.38 }, distanciaMetros: 190 },
  { id: 'c', categoria: 'carnicerias', nombre: 'Carnicería de ejemplo', punto: { lat: -34.6, lon: -58.38 }, distanciaMetros: 120 },
  { id: 'd', categoria: 'subte', nombre: 'Estación de ejemplo', punto: { lat: -34.6, lon: -58.38 }, distanciaMetros: 262 },
];

/** Los chips y la lista del mapa, con estado propio para poder probarlos en el catálogo. */
function ComerciosDeEjemplo() {
  const [activas, setActivas] = useState<IdCategoria[]>([...CATEGORIAS_POR_DEFECTO]);
  const [abierta, setAbierta] = useState<IdCategoria | null>('farmacias');
  const [enfocado, setEnfocado] = useState<Lugar | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <ChipsDeCategorias
        activas={activas}
        onAlternar={(id) => setActivas((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]))}
        cuenta={{ farmacias: 2, carnicerias: 1, subte: 1 }}
      />
      <QueHayAlrededor lugares={LUGARES_DE_EJEMPLO} radioMetros={300} abierta={abierta} onAbrir={setAbierta} enfocado={enfocado} onEnfocar={setEnfocado} />
    </div>
  );
}

const NOMBRES_DE_COLOR: NombreDeToken[] = ['papel', 'superficie', 'hundido', 'tinta', 'atenuado', 'borde', 'borde-ui', 'acento', 'sobre-acento', 'acento-suave', 'acento-medio'];

export default function SistemaDeDiseno() {
  usePantalla('Sistema de diseño');
  const codigosDeError: CodigoErrorWeb[] = ['DIRECCION_NO_ENCONTRADA', 'LIMITE_DE_USO_EXCEDIDO', 'SIN_CONEXION', 'GEOCODIFICADOR_NO_DISPONIBLE'];
  return (
    <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col gap-12 px-4 py-10 focus:outline-none">
      <header className="flex flex-col gap-3">
        <h1 className="m-0 text-4xl font-semibold tracking-tight text-tinta">Sistema de diseño</h1>
        <p className="m-0 max-w-3xl text-lg text-atenuado">
          Los tokens y componentes de la web, con todos sus estados y en los dos temas. Cada par de colores se mide con la fórmula
          de contraste de WCAG y un test falla si alguno deja de cumplir.
        </p>
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-base text-tinta">
          <li>Cada número tiene su fuente, su licencia y su fecha.</li>
          <li>Los límites de los datos se dicen en lenguaje claro, no en códigos.</li>
          <li>Nada se califica con color: sin rojos ni verdes de alarma; las cifras están escritas.</li>
          <li>La web no escribe afirmaciones propias sobre los datos: muestra las frases del dominio.</li>
        </ul>
      </header>

      <Seccion
        id="colores"
        titulo="Color"
        descripcion="Neutros cálidos de papel y un solo acento azul petróleo. El borde decorativo separa secciones y no se usa en controles; el borde de interfaz sí cumple 3:1."
      >
        <EnAmbosTemas>
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3">
            {NOMBRES_DE_COLOR.map((nombre) => (
              <li key={nombre} className="flex flex-col gap-1 text-xs">
                <span className="block h-10 rounded-control border border-borde-ui" style={{ background: `var(--${nombre})` }} />
                <span className="font-semibold text-tinta">{nombre}</span>
              </li>
            ))}
          </ul>
        </EnAmbosTemas>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="mb-2 text-left font-semibold text-tinta">Contraste medido (mínimo: 4,5:1 texto, 3:1 interfaz)</caption>
            <thead>
              <tr className="border-b border-borde-ui">
                <th scope="col" className="py-2 pr-3">Uso</th>
                <th scope="col" className="py-2 pr-3">Mínimo</th>
                <th scope="col" className="py-2 pr-3">Claro</th>
                <th scope="col" className="py-2">Oscuro</th>
              </tr>
            </thead>
            <tbody>
              {PARES.map((p) => (
                <tr key={`${p.primero}-${p.sobre}`} className="border-b border-borde">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {p.uso} <span className="text-atenuado">({p.primero} sobre {p.sobre})</span>
                  </th>
                  <td className="py-2 pr-3 tabular-nums">{MINIMO[p.tipo]}:1</td>
                  <td className="py-2 pr-3 font-semibold tabular-nums">{relacionDeContraste(TOKENS.claro[p.primero], TOKENS.claro[p.sobre]).toFixed(1)}:1</td>
                  <td className="py-2 font-semibold tabular-nums">{relacionDeContraste(TOKENS.oscuro[p.primero], TOKENS.oscuro[p.sobre]).toFixed(1)}:1</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>

      <Seccion id="tipografia" titulo="Tipografía y espacio" descripcion="Pila de sistema, sin fuentes externas. Las cifras grandes usan números proporcionales; los tabulares quedan para columnas que se alinean.">
        <EnAmbosTemas>
          <p className="m-0 text-5xl font-semibold leading-none tracking-tight text-tinta">744</p>
          <p className="m-0 text-3xl font-semibold text-tinta">Título de pantalla</p>
          <p className="m-0 text-lg font-semibold text-tinta">Título de tarjeta</p>
          <p className="m-0 text-base text-tinta">Texto de lectura: 16 px, interlineado de 1,55.</p>
          <p className="m-0 text-sm text-atenuado">Texto secundario y notas al pie.</p>
        </EnAmbosTemas>
      </Seccion>

      <Seccion id="botones" titulo="Botones y campos" descripcion="Objetivo táctil de 44 px como mínimo, foco visible de 3 px y borde de interfaz de 3:1.">
        <EnAmbosTemas>
          <div className="flex flex-wrap gap-3">
            <Boton>Primario</Boton>
            <Boton variante="secundario">Secundario</Boton>
            <Boton variante="texto">De texto</Boton>
            <Boton disabled>Deshabilitado</Boton>
          </div>
          <CampoDireccion onEnviar={() => undefined} />
          <SelectorRadio valor={300} onCambiar={() => undefined} />
        </EnAmbosTemas>
      </Seccion>

      <Seccion
        id="comparacion"
        titulo="Comparación con la Ciudad"
        descripcion="Una barra fina con un solo tono en tres pasos de claridad: menos, lo mismo y más que esta zona. La marca del 50% es la mediana. Las cifras están escritas debajo, que también es la vista en texto."
      >
        <EnAmbosTemas>
          <BarraComparacion conteo={corrientes.indicadores.delitos.conteo.total} comparacion={corrientes.indicadores.delitos.comparacion} unidad="hechos" />
          <BarraComparacion conteo={corrientes.indicadores.ruido.conteo.total} comparacion={corrientes.indicadores.ruido.comparacion} unidad="reclamos" />
          <BarraComparacion conteo={0} comparacion={{ percentilMenor: 0, percentilIgual: 40.3, medianaCiudad: 1, puntosGrilla: 2927, banda: null }} unidad="reclamos" />
          <BarraComparacion conteo={3} comparacion={null} unidad="hechos" />
        </EnAmbosTemas>
      </Seccion>

      <Seccion id="tarjetas" titulo="Tarjeta de indicador" descripcion="Cifra principal, frases del dominio tal cual, comparación, límites del dato y fuente.">
        <EnAmbosTemas>
          <TarjetaIndicador
            titulo="Delitos registrados"
            destacado={<NumeroPrincipal etiqueta="hechos registrados" valor={corrientes.indicadores.delitos.conteo.total} contexto="dentro de 300 m" />}
            textos={corrientes.indicadores.delitos.texto}
            advertencias={corrientes.indicadores.delitos.advertencias}
            fuente={corrientes.indicadores.delitos.fuente}
          >
            <BarraComparacion conteo={corrientes.indicadores.delitos.conteo.total} comparacion={corrientes.indicadores.delitos.comparacion} unidad="hechos" />
          </TarjetaIndicador>
          <TarjetaIndicador
            titulo="Subte más cercano"
            destacado={<NumeroPrincipal etiqueta="hasta Tribunales (línea D), en línea recta" valor={275} unidad="m" />}
            textos={mendoza.indicadores.subte.texto}
            advertencias={[]}
            fuente={mendoza.indicadores.subte.fuente}
          />
        </EnAmbosTemas>
      </Seccion>

      <Seccion
        id="comercios"
        titulo="Mapa: categorías de comercios"
        descripcion="Lo que hay alrededor del lugar elegido: cada categoría tiene su color y su pictograma (el color solo no alcanza: nunca es lo único que dice qué es). Los datos son de OpenStreetMap, y la sección lo aclara donde los muestra. Cada color se mide contra el pictograma y contra el fondo del mapa (3:1)."
      >
        <EnAmbosTemas>
          <ul aria-label="Pines" className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-2 p-0 sm:grid-cols-3">
            {CATEGORIAS.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm text-tinta">
                <IconoCategoria categoria={c} />
                {c.singular}
              </li>
            ))}
          </ul>
          <ComerciosDeEjemplo />
        </EnAmbosTemas>
      </Seccion>

      <Seccion id="advertencias" titulo="Advertencias" descripcion="Cada código de la API tiene su explicación en lenguaje claro. Un test comprueba que no falte ninguna.">
        <EnAmbosTemas>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {CODIGOS_ADVERTENCIA.map((c) => (
              <Advertencia key={c} codigo={c} />
            ))}
          </ul>
        </EnAmbosTemas>
      </Seccion>

      <Seccion id="estados" titulo="Estados" descripcion="Cada error tiene título, explicación y una acción. Los códigos de la API no se muestran nunca.">
        <EnAmbosTemas>
          <EstadoCargando />
          {codigosDeError.map((codigo) => (
            <EstadoError key={codigo} error={new ErrorDeApi(codigo, '', codigo === 'LIMITE_DE_USO_EXCEDIDO' ? 42 : undefined)} onReintentar={() => undefined} />
          ))}
        </EnAmbosTemas>
      </Seccion>
    </main>
  );
}
