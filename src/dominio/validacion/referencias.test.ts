import { describe, expect, it } from 'vitest'
import type { CatalogosEnCopia } from '../modelo/catalogos'
import type { DocumentoPartida } from '../modelo/documento'
import type { Movimiento } from '../modelo/movimientos'
import { validarReferencias } from './referencias'

/** Los catálogos mínimos que acompañan a una copia: una categoría y el recurso protegido «Víveres». */
function catalogosMinimos(): CatalogosEnCopia {
  return {
    opciones: [{ id: 'cat.otros', nombre: 'Otros', propia: false, lista: 'categorias', grupo: 'otros' }],
    recursos: [
      { id: 'recurso.viveres', nombre: 'Víveres', unidadSingular: 'saco', unidadPlural: 'sacos', propia: false },
    ],
  }
}

/** Un documento válido y mínimo: el personaje, un asentamiento y lo que la validación exige de cada asentamiento. */
function documentoMinimo(): DocumentoPartida {
  return {
    partida: {
      id: 'p.sombra-del-este',
      nombre: 'La Sombra del Este',
      edad: 'tercera',
      equivalencias: { mmEnMo: 100, moEnMp: 10, mpEnMb: 10, mbEnMc: 10, mcEnMe: 10, meEnMh: 10 },
      kgPorSaco: 30,
      diasPorSaco: 30,
      fechaInicial: { anio: 1640, mes: 3, dia: 31 },
      fechaActual: { anio: 1640, mes: 4, dia: 12 },
      creada: '2026-09-17T08:00:00.000Z',
      actualizada: '2026-09-17T09:00:00.000Z',
      versionFormato: 2,
      cambiosDesdeUltimoAvance: 0,
    },
    dominios: [
      { id: 'dom.tharan', tipo: 'personaje', nombre: 'Tharan' },
      {
        id: 'dom.bree',
        tipo: 'asentamiento',
        nombre: 'Bree',
        categoria: 'pueblo',
        alta: { anio: 1640, mes: 3, dia: 31 },
      },
    ],
    cajas: [
      { dominioId: 'dom.tharan', saldoInicial: { base: 4091800 } },
      { dominioId: 'dom.bree', saldoInicial: { base: 34000000 } },
    ],
    movimientos: [],
    transferencias: [],
    deudas: [],
    recurrentes: [],
    objetos: [],
    ventas: [],
    inversiones: [],
    hechizos: [],
    intentos: [],
    pergaminos: [],
    poblaciones: [{ dominioId: 'dom.bree', habitantesIniciales: 1214, cambios: [], consumos: [] }],
    existencias: [{ dominioId: 'dom.bree', recursoId: 'recurso.viveres', cantidad: 890 }],
    ajustesExistencias: [],
    entradasAlmacen: [],
    edificios: [],
    produccionesRealizadas: [],
    trabajadores: [],
    obras: [],
    impuestosRentas: [],
    tiposLocal: [],
    localesComerciales: [],
    mercados: [{ id: 'mer.bree', nombre: 'Bree', localDe: 'dom.bree', precios: [] }],
    rutas: [],
    caravanas: [],
    tratos: [],
    unidadesGuarnicion: [],
    defensas: [],
    animales: [],
    armeria: [],
    eventos: [],
    ubicaciones: [],
    personas: [],
    avances: [
      {
        id: 'av.1',
        desde: { anio: 1640, mes: 3, dia: 31 },
        hasta: { anio: 1640, mes: 4, dia: 12 },
        aplicadoEl: '2026-09-17T09:00:00.000Z',
        cambios: [],
        avisos: [],
      },
    ],
  }
}

/** Un movimiento suelto, para colgarle lo que cada prueba necesite. */
function movimientoBase(id: string, dominioId: string): Movimiento {
  return {
    id,
    dominioId,
    fecha: { anio: 1640, mes: 4, dia: 12 },
    tipo: 'ingreso',
    importe: { base: 60000 },
    categoriaId: 'cat.otros',
    concepto: 'Peaje del puente',
    origen: 'manual',
    programado: false,
  }
}

describe('validarReferencias', () => {
  it('el documento mínimo no da ningún problema', () => {
    expect(validarReferencias(documentoMinimo(), catalogosMinimos())).toEqual([])
  })

  it('un categoriaId que no está en el catálogo da el problema literal del contrato', () => {
    const documento = documentoMinimo()
    documento.movimientos = [{ ...movimientoBase('mov.1', 'dom.bree'), categoriaId: 'cat.posadas' }]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'movimientos[0].categoriaId', mensaje: 'No existe la categoría «cat.posadas»' },
    ])
  })

  it('no son error las referencias históricas que la decisión 14 admite', () => {
    const documento = documentoMinimo()
    documento.movimientos = [
      {
        ...movimientoBase('mov.1', 'dom.bree'),
        origen: 'avance',
        avanceId: 'av.borrado',
        regla: { tipo: 'locales', id: 'dom.bree' },
        detalleLocales: [
          {
            nombre: 'Herrería de Bree',
            mes: { anio: 1640, mes: 3 },
            produccion: { base: 100000 },
            anotada: true,
            impuesto: { base: 60000 },
          },
        ],
      },
      { ...movimientoBase('mov.venta', 'dom.tharan'), vinculo: { tipo: 'venta', id: 'venta.1' } },
    ]
    documento.ventas = [
      {
        id: 'venta.1',
        nombre: 'Daga élfica',
        valorAnotado: { base: 50000 },
        cantidad: 1,
        precioUnitario: { base: 60000 },
        movimientoId: 'mov.venta',
      },
    ]
    documento.hechizos = [{ id: 'hec.luz', dominioId: 'dom.tharan', nombre: 'Luz', estado: 'enEstudio' }]
    documento.intentos = [
      {
        id: 'int.1',
        hechizoId: 'hec.luz',
        fecha: { anio: 1640, mes: 4, dia: 10 },
        resultado: 'malo',
        pergaminoConsumido: false,
        pergaminoEliminado: true,
      },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([])
  })

  it('un vínculo que no apunta a su registro da el mensaje de su tipo', () => {
    const documento = documentoMinimo()
    documento.movimientos = [
      { ...movimientoBase('mov.1', 'dom.tharan'), vinculo: { tipo: 'venta', id: 'venta.borrada' } },
      { ...movimientoBase('mov.2', 'dom.tharan'), vinculo: { tipo: 'pagoDeuda', id: 'pago.borrado' } },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'movimientos[0].vinculo.id', mensaje: 'No existe la venta «venta.borrada»' },
      { ruta: 'movimientos[1].vinculo.id', mensaje: 'No existe el pago de deuda «pago.borrado»' },
    ])
  })

  it('un registro del personaje que apunta a un asentamiento lo dice', () => {
    const documento = documentoMinimo()
    documento.hechizos = [{ id: 'hec.luz', dominioId: 'dom.bree', nombre: 'Luz', estado: 'enEstudio' }]
    expect(validarReferencias(documento, catalogosMinimos())).toContainEqual({
      ruta: 'hechizos[0].dominioId',
      mensaje: 'Este registro es del personaje y apunta a otro dominio',
    })
  })

  it('el consumo de víveres no se anota: sale de la ración', () => {
    const documento = documentoMinimo()
    documento.poblaciones[0].consumos = [
      { id: 'cons.1', nombre: 'Víveres', recursoId: 'recurso.viveres', porHabitante: 1 },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      {
        ruta: 'poblaciones[0].consumos[0].recursoId',
        mensaje: 'El consumo de víveres sale de la ración y no se anota',
      },
    ])
  })

  it('cada dominio tiene una caja, y cada asentamiento su población, sus víveres y su mercado local', () => {
    const documento = documentoMinimo()
    documento.cajas = [
      { dominioId: 'dom.tharan', saldoInicial: { base: 0 } },
      { dominioId: 'dom.tharan', saldoInicial: { base: 0 } },
    ]
    documento.poblaciones = []
    documento.existencias = []
    documento.mercados = []
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'cajas', mensaje: 'Hay dos cajas de «dom.tharan»' },
      { ruta: 'cajas', mensaje: 'Falta la caja de «dom.bree»' },
      { ruta: 'poblaciones', mensaje: 'Falta la población de «dom.bree»' },
      { ruta: 'existencias', mensaje: 'Falta la fila de víveres del almacén de «dom.bree»' },
      { ruta: 'mercados', mensaje: 'Falta el mercado local de «dom.bree»' },
    ])
  })

  it('un edificio de otro asentamiento no vale ni para un trabajador ni para un impuesto', () => {
    const documento = documentoMinimo()
    documento.dominios.push({
      id: 'dom.archet',
      tipo: 'asentamiento',
      nombre: 'Archet',
      categoria: 'aldea',
      alta: { anio: 1640, mes: 3, dia: 31 },
    })
    documento.cajas.push({ dominioId: 'dom.archet', saldoInicial: { base: 0 } })
    documento.poblaciones.push({ dominioId: 'dom.archet', habitantesIniciales: 26, cambios: [], consumos: [] })
    documento.existencias.push({ dominioId: 'dom.archet', recursoId: 'recurso.viveres', cantidad: 10 })
    documento.mercados.push({ id: 'mer.archet', nombre: 'Archet', localDe: 'dom.archet', precios: [] })
    documento.edificios = [
      {
        id: 'ed.molino',
        dominioId: 'dom.bree',
        tipoId: 'edificio.molino',
        nombre: 'Molino',
        estado: 'activo',
        trabajadoresNecesarios: 1,
        producciones: [],
      },
    ]
    documento.trabajadores = [
      {
        id: 'tra.1',
        dominioId: 'dom.archet',
        oficioId: 'oficio.molinero',
        numero: 1,
        salario: { base: 30000 },
        recurrencia: { tipo: 'semanal', diaSemana: 4 },
        edificioId: 'ed.molino',
      },
    ]
    const catalogos = catalogosMinimos()
    catalogos.opciones.push(
      { id: 'edificio.molino', nombre: 'Molino', propia: false, lista: 'tiposEdificio', grupo: 'alimentos' },
      {
        id: 'oficio.molinero',
        nombre: 'Molinero',
        plural: 'Molineros',
        propia: false,
        lista: 'oficios',
        grupo: 'oficios',
      },
    )
    expect(validarReferencias(documento, catalogos)).toEqual([
      { ruta: 'trabajadores[0].edificioId', mensaje: 'No existe el edificio «ed.molino» en este asentamiento' },
    ])
  })

  it('el efecto de una obra no puede mejorar un edificio de otro asentamiento', () => {
    const documento = documentoMinimo()
    documento.dominios.push({
      id: 'dom.archet',
      tipo: 'asentamiento',
      nombre: 'Archet',
      categoria: 'aldea',
      alta: { anio: 1640, mes: 3, dia: 31 },
    })
    documento.cajas.push({ dominioId: 'dom.archet', saldoInicial: { base: 0 } })
    documento.poblaciones.push({ dominioId: 'dom.archet', habitantesIniciales: 26, cambios: [], consumos: [] })
    documento.existencias.push({ dominioId: 'dom.archet', recursoId: 'recurso.viveres', cantidad: 10 })
    documento.mercados.push({ id: 'mer.archet', nombre: 'Archet', localDe: 'dom.archet', precios: [] })
    documento.edificios = [
      {
        id: 'ed.molino',
        dominioId: 'dom.bree',
        tipoId: 'edificio.molino',
        nombre: 'Molino',
        estado: 'activo',
        trabajadoresNecesarios: 1,
        producciones: [],
      },
    ]
    documento.obras = [
      {
        id: 'obra.molino',
        dominioId: 'dom.archet',
        nombre: 'Mejora del molino',
        estado: 'programada',
        coste: { base: 1000000 },
        materiales: { 'recurso.viveres': 10 },
        inicio: { anio: 1640, mes: 4, dia: 20 },
        diasTotales: 30,
        efecto: { tipo: 'mejorarEdificio', objetivoId: 'ed.molino' },
      },
    ]
    const catalogos = catalogosMinimos()
    catalogos.opciones.push({
      id: 'edificio.molino',
      nombre: 'Molino',
      propia: false,
      lista: 'tiposEdificio',
      grupo: 'alimentos',
    })
    expect(validarReferencias(documento, catalogos)).toEqual([
      { ruta: 'obras[0].efecto.objetivoId', mensaje: 'No existe el edificio «ed.molino» en este asentamiento' },
    ])
  })

  it('una producción realizada solo exige que exista el recurso (D-055, T20): el edificio y la producción pueden estar borrados', () => {
    const documento = documentoMinimo()
    documento.produccionesRealizadas = [
      {
        id: 'pr.1',
        fecha: { anio: 1640, mes: 4, dia: 1 },
        edificioId: 'ed.borrado',
        produccionId: 'prod.borrada',
        recursoId: 'recurso.viveres',
        cantidad: 12,
        perdida: 0,
        avanceId: 'av.1',
      },
      {
        id: 'pr.2',
        fecha: { anio: 1640, mes: 4, dia: 1 },
        edificioId: 'ed.borrado',
        produccionId: 'prod.borrada',
        recursoId: 'recurso.borrado',
        cantidad: 12,
        perdida: 0,
        avanceId: 'av.1',
      },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'produccionesRealizadas[1].recursoId', mensaje: 'No existe el recurso «recurso.borrado»' },
    ])
  })
})

describe('las deudas de impago de la fase 3 (técnica 5)', () => {
  /** Una deuda de impago de la caja de Bree con un cargo de 1,2 mo del 13 de abril. */
  function deudaDeImpago(
    id: string,
    origenImpago: NonNullable<DocumentoPartida['deudas'][number]['origenImpago']>,
  ): DocumentoPartida['deudas'][number] {
    return {
      id,
      dominioId: 'dom.bree',
      sentido: 'debo',
      contraparteId: 'persona.trabajadores-de-bree',
      fecha: { anio: 1640, mes: 4, dia: 13 },
      principal: { base: 120000 },
      interesPct: 0,
      estado: 'abierta',
      impago: true,
      origenImpago,
      cargos: [{ fecha: { anio: 1640, mes: 4, dia: 13 }, importe: { base: 120000 }, avanceId: 'av.1' }],
      pagos: [],
      devengos: [],
    }
  }

  it('admite una deuda de impago cuyo tributo, gasto recurrente o pago programado ya se borró: el origen solo agrupa', () => {
    const documento = documentoMinimo()
    documento.personas = [{ id: 'persona.trabajadores-de-bree', nombre: 'Trabajadores de Bree' }]
    documento.deudas = [
      deudaDeImpago('deuda.tributo', { tipo: 'tributo', id: 'imp.tributo-borrado' }),
      deudaDeImpago('deuda.recurrente', { tipo: 'recurrente', id: 'rec.posada-borrada' }),
      deudaDeImpago('deuda.programado', { tipo: 'programado', id: 'mov.pago-borrado' }),
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([])
  })

  it('sigue exigiendo el dominio y la contraparte de una deuda de impago', () => {
    const documento = documentoMinimo()
    documento.deudas = [
      { ...deudaDeImpago('deuda.salarios', { tipo: 'salarios', id: 'dom.bree' }), dominioId: 'dom.borrado' },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'deudas[0].dominioId', mensaje: 'No existe el dominio «dom.borrado»' },
      {
        ruta: 'deudas[0].contraparteId',
        mensaje: 'No existe la persona o entidad «persona.trabajadores-de-bree»',
      },
    ])
  })
})

describe('la historia puede nombrar lo borrado (D-055, TC15, T20)', () => {
  it('una obra terminada puede nombrar en su efecto un edificio o una defensa borrados; una pendiente sigue exigiéndolos', () => {
    const documento = documentoMinimo()
    documento.obras = [
      {
        id: 'obra.mejora',
        dominioId: 'dom.bree',
        nombre: 'Mejora del molino',
        estado: 'terminada',
        coste: { base: 1000000 },
        materiales: {},
        inicio: { anio: 1640, mes: 3, dia: 1 },
        diasTotales: 10,
        efecto: { tipo: 'mejorarEdificio', objetivoId: 'ed.borrado' },
      },
      {
        id: 'obra.reparo',
        dominioId: 'dom.bree',
        nombre: 'Reparación de la torre',
        estado: 'terminada',
        coste: { base: 500000 },
        materiales: {},
        inicio: { anio: 1640, mes: 3, dia: 1 },
        diasTotales: 5,
        efecto: { tipo: 'repararDefensa', objetivoId: 'def.borrada' },
      },
      {
        id: 'obra.pendiente',
        dominioId: 'dom.bree',
        nombre: 'Otra mejora',
        estado: 'programada',
        coste: { base: 1000000 },
        materiales: {},
        inicio: { anio: 1640, mes: 4, dia: 20 },
        diasTotales: 10,
        efecto: { tipo: 'mejorarEdificio', objetivoId: 'ed.borrado' },
      },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      {
        ruta: 'obras[2].efecto.objetivoId',
        mensaje: 'No existe el edificio «ed.borrado» en este asentamiento',
      },
    ])
  })

  it('una caravana terminada puede nombrar un mercado y una fila de origen borrados; una en ruta sigue exigiéndolos', () => {
    const documento = documentoMinimo()
    documento.caravanas = [
      {
        id: 'car.terminada',
        dominioId: 'dom.bree',
        operacion: 'compra',
        mercadoId: 'mer.borrado',
        carga: { recursoId: 'recurso.borrado', cantidad: 10 },
        precioUnidad: { base: 30000 },
        importe: { base: 300000 },
        salida: { anio: 1640, mes: 3, dia: 1 },
        vuelta: { anio: 1640, mes: 3, dia: 20 },
        estado: 'terminada',
      },
      {
        id: 'car.enRuta',
        dominioId: 'dom.bree',
        operacion: 'compra',
        mercadoId: 'mer.borrado',
        carga: { recursoId: 'recurso.viveres', cantidad: 10 },
        precioUnidad: { base: 30000 },
        importe: { base: 300000 },
        salida: { anio: 1640, mes: 4, dia: 10 },
        vuelta: { anio: 1640, mes: 4, dia: 20 },
        estado: 'enRuta',
      },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'caravanas[0].carga.recursoId', mensaje: 'No existe el recurso «recurso.borrado»' },
      { ruta: 'caravanas[1].mercadoId', mensaje: 'No existe el mercado «mer.borrado»' },
    ])
  })

  it('una entrada aplicada puede nombrar un mercado y una fila borrados; una sin aplicar sigue exigiéndolos', () => {
    const documento = documentoMinimo()
    documento.entradasAlmacen = [
      {
        id: 'ent.aplicada',
        dominioId: 'dom.bree',
        recursoId: 'recurso.viveres',
        cantidad: 20,
        operacion: 'compra',
        mercadoId: 'mer.borrado',
        precioUnidad: { base: 40000 },
        fecha: { anio: 1640, mes: 4, dia: 1 },
        aplicada: true,
      },
      {
        id: 'ent.sinAplicar',
        dominioId: 'dom.bree',
        recursoId: 'recurso.viveres',
        cantidad: 20,
        operacion: 'compra',
        mercadoId: 'mer.borrado',
        precioUnidad: { base: 40000 },
        fecha: { anio: 1640, mes: 4, dia: 20 },
        aplicada: false,
      },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'entradasAlmacen[1].mercadoId', mensaje: 'No existe el mercado «mer.borrado»' },
    ])
  })

  it('un ajuste de existencias puede nombrar una fila que ya no está', () => {
    const documento = documentoMinimo()
    documento.ajustesExistencias = [
      {
        id: 'aj.1',
        dominioId: 'dom.bree',
        recursoId: 'recurso.borrado',
        fecha: { anio: 1640, mes: 4, dia: 2 },
        delta: -5,
        motivo: 'Haces podridos',
      },
    ]
    expect(validarReferencias(documento, catalogosMinimos())).toEqual([
      { ruta: 'ajustesExistencias[0].recursoId', mensaje: 'No existe el recurso «recurso.borrado»' },
    ])
  })

  it('el aviso pendiente de un edificio puede nombrar una obra borrada; si la obra existe, tiene que estar terminada', () => {
    const documento = documentoMinimo()
    documento.edificios = [
      {
        id: 'ed.a',
        dominioId: 'dom.bree',
        tipoId: 'edificio.x',
        nombre: 'A',
        estado: 'activo',
        trabajadoresNecesarios: 0,
        producciones: [],
        avisoPendiente: { tipo: 'terminadoSinProduccion', obraId: 'obra.borrada' },
      },
      {
        id: 'ed.b',
        dominioId: 'dom.bree',
        tipoId: 'edificio.x',
        nombre: 'B',
        estado: 'activo',
        trabajadoresNecesarios: 0,
        producciones: [],
        avisoPendiente: { tipo: 'mejoraTerminada', obraId: 'obra.sinTerminar' },
      },
    ]
    documento.obras = [
      {
        id: 'obra.sinTerminar',
        dominioId: 'dom.bree',
        nombre: 'Mejora de B',
        estado: 'enCurso',
        coste: { base: 0 },
        materiales: {},
        inicio: { anio: 1640, mes: 4, dia: 1 },
        diasTotales: 30,
        efecto: { tipo: 'mejorarEdificio', objetivoId: 'ed.b' },
      },
    ]
    const catalogos = catalogosMinimos()
    catalogos.opciones.push({ id: 'edificio.x', nombre: 'X', propia: false, lista: 'tiposEdificio', grupo: 'alimentos' })
    expect(validarReferencias(documento, catalogos)).toEqual([
      {
        ruta: 'edificios[1].avisoPendiente.obraId',
        mensaje: 'No existe la obra «obra.sinTerminar»',
      },
    ])
  })
})
