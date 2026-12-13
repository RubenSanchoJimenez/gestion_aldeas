import { vueltaDeCaravana } from '../../almacen/progreso'
import { ocurreEl } from '../../calendario/recurrencia'
import { CATEGORIA } from '../../catalogo/inicial'
import { redondearMitadArriba } from '../../dinero/importe'
import type { Caravana, Trato } from '../../modelo/comercio'
import { sacarDelAlmacen } from '../almacen'
import { pagarEntero } from '../caja'
import { anadirMovimiento, type Contexto, type Dia } from '../contexto'
import { conceptoCompraCaravana, nombreDeRecurso } from '../textos'

/**
 * Días de ida del trato: 0 si vienen ellos o si es el mercado local; si lo llevo yo, los de la ruta, o null si
 * falta (D-131).
 */
function diasDeIda(ctx: Contexto, trato: Trato): number | null {
  const mercado = ctx.estado.mercados.find((m) => m.id === trato.mercadoId)
  if (trato.transporte === 'ajeno' || mercado?.localDe === trato.dominioId) {
    return 0
  }
  const ruta = ctx.estado.rutas.find(
    (r) => r.origenId === trato.dominioId && r.destino.tipo === 'mercado' && r.destino.id === trato.mercadoId,
  )
  return ruta?.diasViaje ?? null
}

/**
 * Paso 3, tras las caravanas programadas: cada trato activo que toca hoy crea su caravana ya en ruta (D-131). La
 * venta saca la carga y la compra paga al salir; si no hay carga, dinero o ruta, ese día no se hace (no se
 * reintenta) y queda un suceso «tratoNoSale» para el aviso. Con 0 días de ida, el paso 7 la cierra el mismo día.
 */
export function lanzarTratos(ctx: Contexto, dia: Dia): void {
  for (const trato of ctx.estado.tratos) {
    if (!trato.activo || !ocurreEl(trato.recurrencia, dia.fecha)) {
      continue
    }
    const noSale = (motivo: 'existencias' | 'dinero' | 'ruta'): void => {
      ctx.sucesos.push({ tipo: 'tratoNoSale', dominioId: trato.dominioId, fecha: dia.fecha, tratoId: trato.id, motivo })
    }
    const dias = diasDeIda(ctx, trato)
    if (dias === null) {
      noSale('ruta')
      continue
    }
    const importe = redondearMitadArriba(trato.precioUnidad.base * trato.carga.cantidad)
    const id = ctx.opciones.nuevoId()
    let movimientoSalidaId: string | undefined
    if (trato.operacion === 'venta') {
      if (!sacarDelAlmacen(ctx, dia, trato.dominioId, trato.carga.recursoId, trato.carga.cantidad)) {
        noSale('existencias')
        continue
      }
    } else {
      if (!pagarEntero(ctx, trato.dominioId, importe)) {
        noSale('dinero')
        continue
      }
      const mercado = ctx.estado.mercados.find((m) => m.id === trato.mercadoId)
      movimientoSalidaId = anadirMovimiento(ctx, {
        dominioId: trato.dominioId,
        fecha: dia.fecha,
        tipo: 'gasto',
        importe: { base: -importe },
        categoriaId: CATEGORIA.comercio,
        concepto: conceptoCompraCaravana(nombreDeRecurso(ctx.opciones.catalogo, trato.carga.recursoId), mercado?.nombre ?? ''),
        vinculo: { tipo: 'caravana', id },
      })
    }
    const caravana: Caravana = {
      id,
      dominioId: trato.dominioId,
      operacion: trato.operacion,
      mercadoId: trato.mercadoId,
      carga: { ...trato.carga },
      precioUnidad: { ...trato.precioUnidad },
      importe: { base: importe },
      salida: dia.fecha,
      vuelta: vueltaDeCaravana(dia.fecha, dias, trato.operacion),
      estado: 'enRuta',
      ...(movimientoSalidaId === undefined ? {} : { movimientoSalidaId }),
      tratoId: trato.id,
    }
    ctx.caravanas.push(caravana)
  }
}
