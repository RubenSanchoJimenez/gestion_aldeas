import { describe, expect, it } from 'vitest'
import type { Fecha } from '../../calendario/fecha'
import { CATEGORIA, RECURSO } from '../../catalogo/inicial'
import { DOM } from '../../ejemplo/ids'
import { catalogosDeEjemplo, documentoDeEjemplo } from '../../ejemplo/sombraDelEste'
import type { Trato } from '../../modelo/comercio'
import type { EstadoPartida } from '../../modelo/documento'
import { avisosDeTratos } from '../../avisos/tratos'
import { marcasDelCalendario } from '../../calendario/marcas'
import { recorrerDias } from '../bucle'
import { simular } from '../simular'
import { idsEnSerie } from '../ids'
import { conAsentamiento, conFila, congelar, estadoMinimo } from '../pruebas/constructores'

/** El 12 de abril de 1640 es la fecha actual de estadoMinimo. */
function abril(dia: number): Fecha {
  return { anio: 1640, mes: 4, dia }
}

const ALDEA = 'dom.aldea'
const ENANOS = 'mercado.enanos'

/** Una aldea con 1.000 mh, 100 haces de madera, el mercado de los enanos a 3 días y un trato. */
function partida(trato: Partial<Trato> = {}, cambios: { madera?: number; caja?: number } = {}): EstadoPartida {
  let estado = conAsentamiento(estadoMinimo(), { id: ALDEA, nombre: 'Aldea', caja: cambios.caja ?? 1000 })
  estado = conFila(estado, { dominioId: ALDEA, recursoId: RECURSO.madera, cantidad: cambios.madera ?? 100 })
  return {
    ...estado,
    mercados: [...estado.mercados, { id: ENANOS, nombre: 'Los enanos', precios: [] }],
    rutas: [{ origenId: ALDEA, destino: { tipo: 'mercado', id: ENANOS }, diasViaje: 3 }],
    tratos: [
      {
        id: 'trato.madera',
        dominioId: ALDEA,
        operacion: 'venta',
        mercadoId: ENANOS,
        carga: { recursoId: RECURSO.madera, cantidad: 40 },
        precioUnidad: { base: 10 },
        transporte: 'propio',
        recurrencia: { tipo: 'mensual', diaMes: 15 },
        activo: true,
        ...trato,
      },
    ],
  }
}

function recorrer(estado: EstadoPartida, hasta: Fecha) {
  return recorrerDias(congelar(estado), hasta, {
    avanceId: 'av.prueba',
    nuevoId: idsEnSerie('sim'),
    catalogo: catalogosDeEjemplo(),
  })
}

function madera(estado: EstadoPartida): number {
  return estado.existencias.find((e) => e.dominioId === ALDEA && e.recursoId === RECURSO.madera)!.cantidad
}

describe('tratos recurrentes en el avance (D-131)', () => {
  it('una venta que llevo yo saca la madera el día 15 y cobra a la vuelta, 6 días después', () => {
    const r = recorrer(partida(), abril(20))
    expect(madera(r.estadoNuevo)).toBe(60)
    const caravana = r.estadoNuevo.caravanas.find((c) => c.tratoId === 'trato.madera')!
    expect(caravana).toMatchObject({ operacion: 'venta', estado: 'enRuta', salida: abril(15), vuelta: abril(21) })
    expect(caravana.importe).toEqual({ base: 400 })

    const despues = recorrer(partida(), abril(21))
    const cobro = despues.estadoNuevo.movimientos.find((m) => m.vinculo?.tipo === 'caravana' && m.tipo === 'ingreso')!
    expect(cobro).toMatchObject({ fecha: abril(21), importe: { base: 400 }, categoriaId: CATEGORIA.comercio })
  })

  it('si vienen ellos, el intercambio es el mismo día y la caravana queda terminada', () => {
    const r = recorrer(partida({ transporte: 'ajeno' }), abril(15))
    const caravana = r.estadoNuevo.caravanas.find((c) => c.tratoId === 'trato.madera')!
    expect(caravana).toMatchObject({ estado: 'terminada', salida: abril(15), vuelta: abril(15) })
    expect(madera(r.estadoNuevo)).toBe(60)
  })

  it('sin madera bastante, ese mes no sale nada y queda un suceso para el aviso', () => {
    const r = recorrer(partida({}, { madera: 30 }), abril(20))
    expect(madera(r.estadoNuevo)).toBe(30)
    expect(r.estadoNuevo.caravanas).toEqual([])
    expect(r.sucesos).toContainEqual({ tipo: 'tratoNoSale', dominioId: ALDEA, fecha: abril(15), tratoId: 'trato.madera', motivo: 'existencias' })
  })

  it('una compra paga al salir con un gasto de Comercio y la mercancía llega a la vuelta', () => {
    const compra = partida({ operacion: 'compra', carga: { recursoId: RECURSO.madera, cantidad: 20 } })
    const r = recorrer(compra, abril(21))
    const gasto = r.estadoNuevo.movimientos.find((m) => m.vinculo?.tipo === 'caravana')!
    expect(gasto).toMatchObject({ fecha: abril(15), tipo: 'gasto', importe: { base: -200 }, categoriaId: CATEGORIA.comercio })
    expect(r.saldosDespues[ALDEA]).toBe(800)
    expect(madera(r.estadoNuevo)).toBe(120)
    expect(r.estadoNuevo.caravanas[0]).toMatchObject({ estado: 'terminada', movimientoSalidaId: gasto.id })
  })

  it('una compra sin dinero bastante no se hace ese mes', () => {
    const compra = partida({ operacion: 'compra' }, { caja: 100 })
    const r = recorrer(compra, abril(20))
    expect(r.estadoNuevo.caravanas).toEqual([])
    expect(r.saldosDespues[ALDEA]).toBe(100)
    expect(r.sucesos).toContainEqual(expect.objectContaining({ tipo: 'tratoNoSale', motivo: 'dinero' }))
  })

  it('un trato pausado no hace nada, y otro mes vuelve a tocar', () => {
    expect(recorrer(partida({ activo: false }), abril(20)).estadoNuevo.caravanas).toEqual([])
    const dosMeses = recorrer(partida({ transporte: 'ajeno' }), { anio: 1640, mes: 5, dia: 20 })
    expect(dosMeses.estadoNuevo.caravanas).toHaveLength(2)
    expect(madera(dosMeses.estadoNuevo)).toBe(20)
  })

  it('si llevo yo la carga y falta la ruta, no sale y el suceso lo dice', () => {
    const r = recorrer({ ...partida(), rutas: [] }, abril(20))
    expect(r.estadoNuevo.caravanas).toEqual([])
    expect(r.sucesos).toContainEqual(expect.objectContaining({ tipo: 'tratoNoSale', motivo: 'ruta' }))
  })
})

describe('el aviso y el resumen de un trato que no se hace (D-131)', () => {
  it('avisa de que la venta del día 15 no se hará por falta de madera', () => {
    const avisos = avisosDeTratos(partida({}, { madera: 30 }), catalogosDeEjemplo())
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatchObject({ tipo: 'tratoQueNoSeHara', color: 'ambar', dominioId: ALDEA, fecha: abril(15) })
    expect(avisos[0].texto).toMatch(/^Trato con Los enanos: la venta de madera del .+ no se hará, no hay existencias bastantes$/)
  })

  it('no avisa si hay carga, ni de un trato pausado', () => {
    expect(avisosDeTratos(partida(), catalogosDeEjemplo())).toEqual([])
    expect(avisosDeTratos(partida({ activo: false }, { madera: 0 }), catalogosDeEjemplo())).toEqual([])
  })

  it('el resumen del avance cuenta la venta que no se hizo', () => {
    const r = simular(partida({}, { madera: 30 }), 8, { avanceId: 'av', nuevoId: idsEnSerie('sim'), catalogo: catalogosDeEjemplo() })
    expect(r.cambios).toContainEqual({
      tipo: 'hecho',
      dominioId: ALDEA,
      texto: expect.stringMatching(/^Trato con Los enanos: la venta de madera no se hizo, no hay existencias bastantes · /),
    })
  })
})

describe('los tratos en el calendario (D-131)', () => {
  it('marca la salida y la vuelta de la caravana del trato, y el envío que no se hará', () => {
    const conMadera = marcasDelCalendario(partida(), catalogosDeEjemplo(), abril(13), abril(30))
    expect(conMadera).toContainEqual(expect.objectContaining({ fecha: abril(15), texto: 'Sale caravana Los enanos' }))
    expect(conMadera).toContainEqual(expect.objectContaining({ fecha: abril(21), texto: 'Vuelve caravana Los enanos' }))
    const sinMadera = marcasDelCalendario(partida({}, { madera: 0 }), catalogosDeEjemplo(), abril(13), abril(30))
    expect(sinMadera).toContainEqual(
      expect.objectContaining({ fecha: abril(15), tipo: 'aviso', texto: 'Trato con Los enanos no se hará', detalle: 'no hay existencias bastantes' }),
    )
  })
})

describe('el dinero de las caravanas en el calendario (D-132)', () => {
  it('el cobro de una venta sale el día que vuelve y el pago de una compra el día que sale', () => {
    const venta = marcasDelCalendario(partida(), catalogosDeEjemplo(), abril(13), abril(30))
    expect(venta).toContainEqual(
      expect.objectContaining({ fecha: abril(21), tipo: 'cobro', dominioId: ALDEA, texto: 'Caravana: venta de madera en Los enanos' }),
    )
    const compra = marcasDelCalendario(partida({ operacion: 'compra' }), catalogosDeEjemplo(), abril(13), abril(30))
    expect(compra).toContainEqual(
      expect.objectContaining({ fecha: abril(15), tipo: 'pago', dominioId: ALDEA, texto: 'Caravana: compra de madera en Los enanos' }),
    )
  })

  it('en el ejemplo, la cerveza de Fornost cobra el 18 de abril', () => {
    const doc = documentoDeEjemplo()
    const marcas = marcasDelCalendario(doc, catalogosDeEjemplo(), abril(13), abril(30))
    expect(marcas).toContainEqual(
      expect.objectContaining({ fecha: abril(18), tipo: 'cobro', dominioId: DOM.bree, detalle: expect.stringMatching(/\+24 mo$/) }),
    )
  })
})
