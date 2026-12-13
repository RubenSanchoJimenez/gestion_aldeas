import { dominioDe } from '../avisos/dinero'
import type { Trato } from '../modelo/comercio'
import type { Id } from '../modelo/comunes'
import type { EstadoPartida } from '../modelo/documento'
import { asegurarFila } from './existencias'
import { diasDeViaje } from './mercados'
import { buscarPorId, quitarPorId, reemplazarPorId, type Creado, type Sello } from './registros'

/** Lo que pide el formulario «Trato» (D-131): todo el trato menos el id. */
export type DatosTrato = Omit<Trato, 'id' | 'editadoEl'>

/**
 * Las reglas del trato (D-131): cantidad mayor que 0; sin compras en el mercado local, como las caravanas; y, si lo
 * llevo yo a otro mercado, la ruta con sus días de viaje. Lanza con el mensaje para el formulario.
 */
function comprobar(estado: EstadoPartida, datos: DatosTrato): void {
  if (!(datos.carga.cantidad > 0)) {
    throw new Error('La cantidad tiene que ser mayor que 0')
  }
  const mercado = buscarPorId(estado.mercados, datos.mercadoId)
  const local = mercado.localDe === datos.dominioId
  if (datos.operacion === 'compra' && local) {
    throw new Error('Las compras en el mercado local se anotan con «Añadir existencias»')
  }
  if (datos.transporte === 'propio' && !local && diasDeViaje(estado, datos.dominioId, { tipo: 'mercado', id: mercado.id }) === null) {
    throw new Error(`Faltan los días de viaje de ${dominioDe(estado, datos.dominioId).nombre} a ${mercado.nombre}`)
  }
}

/** Sin las claves opcionales vacías: así no llegan a IndexedDB ni a la copia. */
function limpio(trato: Trato): Trato {
  const { notas, ...resto } = trato
  return notas === undefined || notas.trim() === '' ? resto : { ...resto, notas }
}

/** Alta de un trato; asegura la fila del almacén, que necesitan sus caravanas en ruta (D-131). */
export function crearTrato<E extends EstadoPartida>(estado: E, datos: DatosTrato, sello: Sello): Creado<E> {
  comprobar(estado, datos)
  const id = sello.nuevoId()
  const conFila = asegurarFila(estado, datos.dominioId, datos.carga.recursoId)
  return { estado: { ...conFila, tratos: [...conFila.tratos, limpio({ id, ...datos })] }, id }
}

/** Cambia el trato entero; las caravanas que ya creó no cambian (D-131). */
export function editarTrato<E extends EstadoPartida>(estado: E, id: Id, datos: DatosTrato, sello: Sello): E {
  buscarPorId(estado.tratos, id)
  comprobar(estado, datos)
  const conFila = asegurarFila(estado, datos.dominioId, datos.carga.recursoId)
  const tratos = reemplazarPorId(conFila.tratos, limpio({ id, ...datos }), sello.ahora)
  return tratos === conFila.tratos ? conFila : { ...conFila, tratos }
}

/** Borra el trato; sus caravanas siguen, ya sin el enlace al trato (D-131). */
export function eliminarTrato<E extends EstadoPartida>(estado: E, id: Id): E {
  buscarPorId(estado.tratos, id)
  return {
    ...estado,
    tratos: quitarPorId(estado.tratos, id),
    caravanas: estado.caravanas.map((c) => {
      if (c.tratoId !== id) {
        return c
      }
      const { tratoId: _tratoId, ...resto } = c
      return resto
    }),
  }
}
