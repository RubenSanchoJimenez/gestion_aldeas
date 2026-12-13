import { describe, expect, it } from 'vitest'
import { RECURSO } from '../catalogo/inicial'
import { DOM, MERCADO } from '../ejemplo/ids'
import { catalogosDeEjemplo, documentoDeEjemplo } from '../ejemplo/sombraDelEste'
import type { Instante } from '../modelo/comunes'
import type { DocumentoPartida } from '../modelo/documento'
import { idsEnSerie } from '../motor/ids'
import { congelar } from '../motor/pruebas/constructores'
import { validarCopia } from '../validacion/coherencia'
import { eliminarAsentamiento } from './asentamientos'
import { catalogosUsados } from '../copia/sobre'
import { bloqueoAlEliminarFila } from './existencias'
import { bloqueoAlEliminarMercado } from './mercados'
import type { Sello } from './registros'
import { crearTrato, editarTrato, eliminarTrato, type DatosTrato } from './tratos'

const AHORA: Instante = '2026-09-18T10:00:00.000Z'
const catalogo = catalogosDeEjemplo()

function sello(): Sello {
  return { ahora: AHORA, nuevoId: idsEnSerie('nuevo') }
}

function ejemplo(): DocumentoPartida {
  return congelar(documentoDeEjemplo())
}

/** Bree vende 40 haces de madera a Fornost cada día 15, y los lleva ella. */
const MADERA_A_FORNOST: DatosTrato = {
  dominioId: DOM.bree,
  operacion: 'venta',
  mercadoId: MERCADO.fornost,
  carga: { recursoId: RECURSO.madera, cantidad: 40 },
  precioUnidad: { base: 5000 },
  transporte: 'propio',
  recurrencia: { tipo: 'mensual', diaMes: 15 },
  activo: true,
}

describe('crearTrato', () => {
  it('lo añade con su id y deja un documento válido, con la fila de madera de Bree', () => {
    const { estado, id } = crearTrato(ejemplo(), MADERA_A_FORNOST, sello())
    expect(estado.tratos).toEqual([{ id, ...MADERA_A_FORNOST }])
    expect(estado.existencias.some((e) => e.dominioId === DOM.bree && e.recursoId === RECURSO.madera)).toBe(true)
    expect(validarCopia(estado, catalogo)).toEqual([])
  })

  it('si lo llevo yo hace falta la ruta; si vienen ellos, no', () => {
    expect(() => crearTrato(ejemplo(), { ...MADERA_A_FORNOST, dominioId: DOM.archet }, sello())).toThrow(
      'Faltan los días de viaje de Archet a Fornost',
    )
    const { estado } = crearTrato(ejemplo(), { ...MADERA_A_FORNOST, dominioId: DOM.archet, transporte: 'ajeno' }, sello())
    expect(estado.tratos).toHaveLength(1)
  })

  it('no admite compras en el mercado local ni cantidades de 0', () => {
    expect(() =>
      crearTrato(ejemplo(), { ...MADERA_A_FORNOST, operacion: 'compra', mercadoId: MERCADO.bree }, sello()),
    ).toThrow('Las compras en el mercado local se anotan con «Añadir existencias»')
    expect(() => crearTrato(ejemplo(), { ...MADERA_A_FORNOST, carga: { recursoId: RECURSO.madera, cantidad: 0 } }, sello())).toThrow(
      'La cantidad tiene que ser mayor que 0',
    )
  })
})

describe('editarTrato y eliminarTrato', () => {
  it('editar cambia los datos y anota editadoEl; eliminar suelta sus caravanas, que siguen', () => {
    const { estado, id } = crearTrato(ejemplo(), MADERA_A_FORNOST, sello())
    const editado = editarTrato(estado, id, { ...MADERA_A_FORNOST, precioUnidad: { base: 6000 }, activo: false }, sello())
    expect(editado.tratos[0]).toMatchObject({ precioUnidad: { base: 6000 }, activo: false, editadoEl: AHORA })

    const conCaravana = { ...editado, caravanas: editado.caravanas.map((c, i) => (i === 0 ? { ...c, tratoId: id } : c)) }
    const sinTrato = eliminarTrato(conCaravana, id)
    expect(sinTrato.tratos).toEqual([])
    expect(sinTrato.caravanas).toHaveLength(conCaravana.caravanas.length)
    expect(sinTrato.caravanas.some((c) => c.tratoId !== undefined)).toBe(false)
  })

  it('un mercado con tratos no se elimina, y al eliminar el asentamiento se van sus tratos', () => {
    const { estado } = crearTrato(ejemplo(), MADERA_A_FORNOST, sello())
    const sinCaravanas = { ...estado, caravanas: [] }
    expect(bloqueoAlEliminarMercado(sinCaravanas, MERCADO.fornost)).toBe(
      'Fornost tiene 1 trato: elimínalo antes',
    )
    const sinBree = eliminarAsentamiento(estado, DOM.bree, sello(), catalogo)
    expect(sinBree.tratos).toEqual([])
  })
})

describe('los tratos en la validación y en la copia (D-131)', () => {
  it('la fila que usa un trato no se elimina, y el recurso del trato viaja en la copia', () => {
    // La sal: Bree no tiene fila, así que el trato la crea vacía y solo el trato la necesita.
    const sal = 'recurso.sal'
    const { estado } = crearTrato(ejemplo(), { ...MADERA_A_FORNOST, carga: { recursoId: sal, cantidad: 5 } }, sello())
    expect(estado.existencias).toContainEqual({ dominioId: DOM.bree, recursoId: sal, cantidad: 0 })
    expect(bloqueoAlEliminarFila(estado, DOM.bree, sal, catalogo)).toBe('El trato con Fornost necesita esta fila')
    expect(catalogosUsados(estado).recursos).toContain(sal)
  })

  it('un trato con un mercado o un id repetido no pasa la validación', () => {
    const { estado, id } = crearTrato(ejemplo(), MADERA_A_FORNOST, sello())
    const roto = { ...estado, tratos: [...estado.tratos, { ...estado.tratos[0], mercadoId: 'mer.ninguno' }] }
    const rutas = validarCopia(roto, catalogo).map((p) => p.ruta)
    expect(rutas).toContain('tratos[1].mercadoId')
    expect(rutas).toContain('tratos[1].id')
    expect(id).toBeDefined()
  })
})
