// Base de datos local (IndexedDB). Guarda catálogos descargados y las inspecciones hechas en campo.
import Dexie, { Table } from 'dexie'

export type EstadoItem = 'ok' | 'arreglado' | 'pendiente'
export type EstadoSync = 'pendiente' | 'sincronizado' | 'error'

export interface Equipo { id: string; nombre: string; ubicacion: string; kva: number | null }
export interface Item {
  id: number; texto: string; lleva_estado: boolean; lleva_valor: boolean
  unidad: string | null; criticidad: 'baja' | 'media' | 'alta'
}
export interface Respuesta { estado?: EstadoItem; valor?: string; obs?: string }
export interface Inspeccion {
  id: string; equipo_id: string; usuario_id: string; nombre_usuario: string
  fecha_hora_registro: string; horas_servicio: number | null
  respuestas: Record<number, Respuesta>; observaciones: string
  estado_sync: EstadoSync; error?: string
}

export interface Medicion {
  id: string; tanque: string; combustible: 'diesel' | 'glp'
  diametro_m: number; longitud_m: number; nivel_m: number
  litros: number; capacidad_litros: number
  usuario_id: string; nombre_usuario: string; fecha_hora_registro: string
  observaciones: string; estado_sync: EstadoSync; error?: string
}

class LocalDB extends Dexie {
  equipos!: Table<Equipo, string>
  items!: Table<Item, number>
  inspecciones!: Table<Inspeccion, string>
  mediciones!: Table<Medicion, string>
  constructor() {
    super('mtto-avicola')
    this.version(1).stores({
      equipos: 'id',
      items: 'id',
      inspecciones: 'id, estado_sync, fecha_hora_registro'
    })
    this.version(2).stores({ mediciones: 'id, estado_sync, fecha_hora_registro' })
  }
}
export const db = new LocalDB()
