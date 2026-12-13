import { compararFechas } from '../calendario/fecha'
import { EsquemaTipoAviso, type AvisoAvance } from '../modelo/avance'
import type { CatalogosEnCopia } from '../modelo/catalogos'
import type { EstadoPartida } from '../modelo/documento'
import type { Dominio } from '../modelo/dominios'
import type { AvisoConFecha, FlujoAlmacen } from '../motor/tipos'
import { avisosDeAlmacen } from './almacen'
import { avisosDeDeudas } from './deudas'
import { avisosDeImpago, avisosDeSaldoNegativo } from './dinero'
import { avisosDePagoNoCubierto } from './pagoNoCubierto'
import { avisosDeTratos } from './tratos'
import { avisosDeEdificios, avisosDeObrasYCaravanas } from './pendientes'

/**
 * Todos los avisos vigentes en la fecha actual, ya ordenados (§9, tabla de avisos); con `ocurrido`, también los
 * de lo que pasó en el avance (TC13).
 */
export function avisosEn(estado: EstadoPartida, catalogo: CatalogosEnCopia, ocurrido?: readonly FlujoAlmacen[]): AvisoConFecha[] {
  return ordenarAvisos(
    [
      ...avisosDeSaldoNegativo(estado),
      ...avisosDeImpago(estado),
      ...avisosDeDeudas(estado),
      ...avisosDePagoNoCubierto(estado, catalogo),
      ...avisosDeAlmacen(estado, catalogo, ocurrido),
      ...avisosDeObrasYCaravanas(estado, catalogo),
      ...avisosDeTratos(estado, catalogo),
      ...avisosDeEdificios(estado),
    ],
    estado.dominios,
  )
}

/** Rojos primero; después por fecha, por tipo en el orden de EsquemaTipoAviso y por dominio (T11). */
export function ordenarAvisos(avisos: readonly AvisoConFecha[], dominios: readonly Dominio[]): AvisoConFecha[] {
  const tipos: readonly string[] = EsquemaTipoAviso.options
  const posiciones = new Map(dominios.map((d, i) => [d.id, i]))
  const posicion = (a: AvisoConFecha): number =>
    a.dominioId === undefined ? dominios.length : (posiciones.get(a.dominioId) ?? dominios.length)
  const color = (a: AvisoConFecha): number => (a.color === 'rojo' ? 0 : 1)
  return [...avisos].sort(
    (a, b) =>
      color(a) - color(b) ||
      compararFechas(a.fecha, b.fecha) ||
      tipos.indexOf(a.tipo) - tipos.indexOf(b.tipo) ||
      posicion(a) - posicion(b),
  )
}

/** El aviso tal como se guarda en el avance: sin la fecha (formato 1). */
export function sinFecha(aviso: AvisoConFecha): AvisoAvance {
  return aviso.dominioId === undefined
    ? { tipo: aviso.tipo, color: aviso.color, texto: aviso.texto }
    : { tipo: aviso.tipo, color: aviso.color, dominioId: aviso.dominioId, texto: aviso.texto }
}
