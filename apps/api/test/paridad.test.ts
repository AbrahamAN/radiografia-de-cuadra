import { probarParidad } from './ayudas/paridad';
import { crearBaseDePrueba } from './ayudas/pglite';

probarParidad('paridad entre PostGIS (PGlite) y la implementación en memoria', crearBaseDePrueba);
