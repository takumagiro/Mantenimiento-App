// Sincronización. La tabla local "inspecciones" actúa como cola de salida:
// cada registro con estado_sync = 'pendiente' o 'error' se reenvía con upsert por id (idempotente).
import { supabase } from '../lib/supabase'
import type { Table } from 'dexie'
import { db } from '../db/local'

let enCurso = false

/** Descarga catálogos (equipos e ítems del checklist) para poder trabajar sin conexión. */
export async function descargarCatalogos() {
  const [eq, it] = await Promise.all([
    supabase.from('equipos').select('id,nombre,ubicacion,kva').eq('activo', true).order('nombre'),
    supabase.from('checklist_items').select('*').order('id')
  ])
  if (eq.error || it.error) throw eq.error ?? it.error
  await db.transaction('rw', db.equipos, db.items, async () => {
    await db.equipos.clear(); await db.equipos.bulkPut(eq.data!)
    await db.items.clear(); await db.items.bulkPut(it.data!)
  })
}

/** Reenvía los registros pendientes de una tabla local a su tabla remota. */
async function enviarTabla(local: 'inspecciones' | 'mediciones', remota: string): Promise<number> {
  const tabla = db[local] as Table<any, string>
  const cola = await tabla.where('estado_sync').anyOf('pendiente', 'error').toArray()
  let enviadas = 0
  for (const { estado_sync, error, ...registro } of cola) {
    const { error: e } = await supabase.from(remota).upsert(registro, { onConflict: 'id' })
    if (e) await tabla.update(registro.id, { estado_sync: 'error', error: e.message })
    else { await tabla.update(registro.id, { estado_sync: 'sincronizado', error: undefined }); enviadas++ }
  }
  return enviadas
}

/** Envía todo lo pendiente. Devuelve cuántos registros se sincronizaron. */
export async function enviarPendientes(): Promise<number> {
  if (enCurso || !navigator.onLine) return 0
  enCurso = true
  try {
    return (await enviarTabla('inspecciones', 'inspecciones')) + (await enviarTabla('mediciones', 'combustible_mediciones'))
  } finally { enCurso = false }
}

/** Sincroniza al recuperar la conexión y cada 60 s mientras haya internet. */
export function iniciarSyncAutomatica() {
  const correr = () => enviarPendientes().catch(() => {})
  window.addEventListener('online', correr)
  setInterval(correr, 60_000)
  correr()
}
