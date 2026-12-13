import { describe, expect, it } from 'vitest'
import { balanceMensual } from '../dinero/balance'
import { alMes } from '../dinero/prorrateo'
import { DOM, RECURRENTE } from '../ejemplo/ids'
import { catalogosDeEjemplo, documentoDeEjemplo } from '../ejemplo/sombraDelEste'
import type { Instante } from '../modelo/comunes'
import { idsEnSerie } from '../motor/ids'
import { congelar } from '../motor/pruebas/constructores'
import { validarCopia } from '../validacion/coherencia'
import { eliminarAsentamiento } from './asentamientos'
import type { Sello } from './registros'
import { crearRecurrente, editarRecurrente, recurrentesDe, type DatosRecurrente } from './recurrentes'

const AHORA: Instante = '2026-09-18T10:00:00.000Z'
const catalogo = catalogosDeEjemplo()

function sello(): Sello {
  return { ahora: AHORA, nuevoId: idsEnSerie('nuevo') }
}

/** Un gasto de Bree: 2 mo al mes para el puente. */
const PUENTE: DatosRecurrente = {
  dominioId: DOM.bree,
  tipo: 'gasto',
  concepto: 'Mantenimiento del puente',
  importe: { base: 200000 },
  categoriaId: 'cat.gastos-recurrentes',
  cuentaId: DOM.bree,
  recurrencia: { tipo: 'mensual', diaMes: 1 },
  activo: true,
}

describe('los gastos e ingresos recurrentes son de la caja que paga o cobra (D-134)', () => {
  it('al crear o editar, el dueño pasa a ser la cuenta', () => {
    const { estado, id } = crearRecurrente(congelar(documentoDeEjemplo()), { ...PUENTE, dominioId: DOM.tharan }, sello())
    expect(estado.recurrentes.find((r) => r.id === id)?.dominioId).toBe(DOM.bree)
    const editado = editarRecurrente(estado, RECURRENTE.escolta, { ...estado.recurrentes[2], cuentaId: DOM.archet }, sello())
    expect(editado.recurrentes[2]).toMatchObject({ dominioId: DOM.archet, cuentaId: DOM.archet })
    expect(validarCopia(editado, catalogo)).toEqual([])
  })

  it('recurrentesDe da los de esa caja, aunque se crearan desde el personaje', () => {
    const doc = documentoDeEjemplo()
    const viejo = { ...doc.recurrentes[2], cuentaId: DOM.bree }
    const estado = { ...doc, recurrentes: [doc.recurrentes[0], viejo] }
    expect(recurrentesDe(estado, DOM.bree).map((r) => r.id)).toEqual([RECURRENTE.escolta])
    expect(recurrentesDe(estado, DOM.tharan).map((r) => r.id)).toEqual([RECURRENTE.posada])
  })

  it('el balance de Bree cuenta sus recurrentes activos: el gasto sale y un ingreso entra, sin tocar lo fiscal', () => {
    const doc = documentoDeEjemplo()
    const antes = balanceMensual(doc, DOM.bree)
    const conGasto = crearRecurrente(doc, PUENTE, sello()).estado
    const gasto = balanceMensual(conGasto, DOM.bree)
    expect(gasto.salen).toBe(antes.salen + alMes(200000, PUENTE.recurrencia))
    expect(gasto.tributos).toBe(antes.tributos)
    const conIngreso = crearRecurrente(doc, { ...PUENTE, tipo: 'ingreso' }, sello()).estado
    const ingreso = balanceMensual(conIngreso, DOM.bree)
    expect(ingreso.entran).toBe(antes.entran + 200000)
    expect(ingreso.resultadoFiscal).toBe(antes.resultadoFiscal)
    const pausado = crearRecurrente(doc, { ...PUENTE, activo: false }, sello()).estado
    expect(balanceMensual(pausado, DOM.bree)).toEqual(antes)
  })

  it('al eliminar Bree se van sus recurrentes, también los creados desde el personaje', () => {
    const doc = documentoDeEjemplo()
    const estado = { ...doc, recurrentes: [...doc.recurrentes, { ...doc.recurrentes[2], id: 'rec.otro', cuentaId: DOM.bree }] }
    const sinBree = eliminarAsentamiento(estado, DOM.bree, sello(), catalogo)
    expect(sinBree.recurrentes.map((r) => r.id)).toEqual(doc.recurrentes.map((r) => r.id))
  })
})
