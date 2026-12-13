import { equivalenteMensualLocales } from '../locales/impuesto'
import type { Id } from '../modelo/comunes'
import type { EstadoPartida } from '../modelo/documento'
import { habitantesDe } from '../poblacion/habitantes'
import { redondearMitadArriba } from './importe'
import { sumarAlMes, type PartidaMensual } from './prorrateo'

/** Las cifras al mes de un asentamiento, en mh (§7 l.1057-1062). */
export interface BalanceMensual {
  /** Impuestos y rentas de ingreso + locales + ventas de los tratos + ingresos recurrentes; Bree 4.395.714. */
  entran: number
  /** Salarios + soldadas + tributos + compras de los tratos + gastos recurrentes; Bree 5.542.857 («55,4 mo»). */
  salen: number
  /** Solo los tributos; Bree 2.500.000 («−25 mo al mes», A3). */
  tributos: number
  /** Solo lo fiscal de entran: impuestos y rentas de ingreso + locales, sin los tratos; Bree 4.395.714. */
  impuestos: number
  /** entran − salen; Bree −1.147.143 («−11,5 mo»). */
  balance: number
  /** impuestos − tributos, sin tratos ni recurrentes; Bree 1.895.714 («+19 mo»). */
  resultadoFiscal: number
}

/**
 * Balance y resultado fiscal con los habitantes de la fecha actual, sin eventos (§7 l.1057-1062; D-027; técnica 2).
 * Cada total (entran, salen y tributos) es una suma exacta de fracciones con un solo redondeo al mh; balance y resultado se restan con esos totales ya redondeados, como hace §7 l.1057.
 * Los locales entran con su equivalente mensual: la producción habitual y el estado del último tramo (D-028).
 * Los tratos activos cuentan lo pactado, con su equivalente al mes: la venta entra y la compra sale (D-133). Los
 * gastos e ingresos recurrentes activos de su caja, igual (D-134). Ni unos ni otros cambian el resultado fiscal.
 */
export function balanceMensual(estado: EstadoPartida, dominioId: Id): BalanceMensual {
  const habitantes = habitantesDe(estado, dominioId, estado.partida.fechaActual)
  const ingresos: PartidaMensual[] = []
  const tributos: PartidaMensual[] = []
  for (const regla of estado.impuestosRentas) {
    if (regla.dominioId !== dominioId) {
      continue
    }
    const base = regla.base === 'porHabitante' ? regla.importe.base * habitantes : regla.importe.base
    const partida: PartidaMensual = { base, recurrencia: regla.recurrencia }
    if (regla.sentido === 'ingreso') {
      ingresos.push(partida)
    } else {
      tributos.push(partida)
    }
  }
  const ventas: PartidaMensual[] = []
  const compras: PartidaMensual[] = []
  for (const regla of estado.recurrentes) {
    if (regla.cuentaId !== dominioId || !regla.activo) {
      continue
    }
    const partida: PartidaMensual = { base: regla.importe.base, recurrencia: regla.recurrencia }
    if (regla.tipo === 'ingreso') {
      ventas.push(partida)
    } else {
      compras.push(partida)
    }
  }
  for (const trato of estado.tratos) {
    if (trato.dominioId !== dominioId || !trato.activo) {
      continue
    }
    const partida: PartidaMensual = {
      base: redondearMitadArriba(trato.precioUnidad.base * trato.carga.cantidad),
      recurrencia: trato.recurrencia,
    }
    if (trato.operacion === 'venta') {
      ventas.push(partida)
    } else {
      compras.push(partida)
    }
  }
  const pagos: PartidaMensual[] = [
    ...estado.trabajadores
      .filter((t) => t.dominioId === dominioId)
      .map((t) => ({ base: t.numero * t.salario.base, recurrencia: t.recurrencia })),
    ...estado.unidadesGuarnicion
      .filter((u) => u.dominioId === dominioId)
      .map((u) => ({ base: u.numero * u.soldada.base, recurrencia: u.recurrencia })),
    ...tributos,
    ...compras,
  ]
  const impuestos = sumarAlMes(ingresos) + equivalenteMensualLocales(estado, dominioId)
  const entran = ventas.length === 0 ? impuestos : sumarAlMes([...ingresos, ...ventas]) + equivalenteMensualLocales(estado, dominioId)
  const salen = sumarAlMes(pagos)
  const deTributos = sumarAlMes(tributos)
  return {
    entran,
    impuestos,
    salen,
    tributos: deTributos,
    balance: entran - salen,
    resultadoFiscal: impuestos - deTributos,
  }
}
