import { ANIO_MAXIMO, diasEntre, sumarDias, type Fecha } from '../calendario/fecha'
import { formatearDiaCercano } from '../calendario/formatoFecha'
import { siguienteOcurrencia } from '../calendario/recurrencia'
import type { CatalogosEnCopia } from '../modelo/catalogos'
import type { EstadoPartida } from '../modelo/documento'
import { recorrerDias } from '../motor/bucle'
import { idsEnSerie } from '../motor/ids'
import { avisoTratoQueNoSeHara, nombreDeRecurso } from '../motor/textos'
import type { AvisoConFecha } from '../motor/tipos'

/** Como el pago no cubierto: un año vista como mucho (D-025). */
const HORIZONTE_MAXIMO = 366

/** El último día que la app sabe representar. */
const ULTIMO_DIA: Fecha = { anio: ANIO_MAXIMO, mes: 12, dia: 31 }

/**
 * Un aviso ámbar por trato activo cuya siguiente vez no se hará, por falta de carga, de dinero o de ruta (D-131).
 * Simula hasta la siguiente vez del trato más lejano, con todo lo demás que pase entre medias.
 */
export function avisosDeTratos(estado: EstadoPartida, catalogo: CatalogosEnCopia): AvisoConFecha[] {
  const hoy = estado.partida.fechaActual
  const siguientes = new Map<string, Fecha>()
  for (const trato of estado.tratos) {
    const siguiente = trato.activo ? siguienteOcurrencia(trato.recurrencia, hoy) : null
    if (siguiente !== null) {
      siguientes.set(trato.id, siguiente)
    }
  }
  const masLejano = [...siguientes.values()].reduce((maximo, f) => Math.max(maximo, diasEntre(hoy, f)), 0)
  const horizonte = Math.min(HORIZONTE_MAXIMO, diasEntre(hoy, ULTIMO_DIA), masLejano)
  if (horizonte < 1) {
    return []
  }
  const prevision = recorrerDias(estado, sumarDias(hoy, horizonte), {
    avanceId: 'prev',
    nuevoId: idsEnSerie('prev'),
    catalogo,
  })
  const avisos: AvisoConFecha[] = []
  for (const suceso of prevision.sucesos) {
    if (suceso.tipo !== 'tratoNoSale') {
      continue
    }
    const siguiente = siguientes.get(suceso.tratoId)
    if (siguiente === undefined || diasEntre(siguiente, suceso.fecha) !== 0) {
      continue
    }
    const trato = estado.tratos.find((t) => t.id === suceso.tratoId)!
    const mercado = estado.mercados.find((m) => m.id === trato.mercadoId)?.nombre ?? trato.mercadoId
    avisos.push({
      tipo: 'tratoQueNoSeHara',
      color: 'ambar',
      dominioId: trato.dominioId,
      fecha: suceso.fecha,
      texto: avisoTratoQueNoSeHara(
        mercado,
        trato.operacion,
        nombreDeRecurso(catalogo, trato.carga.recursoId),
        suceso.motivo,
        formatearDiaCercano(suceso.fecha, hoy),
      ),
    })
  }
  return avisos
}
