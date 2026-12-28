// Checklist de generadores: replica el "Registro de parámetros de los equipos".
// Guarda siempre en local; la sincronización con Supabase ocurre en segundo plano.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, EstadoItem, Respuesta } from '../../db/local'
import { enviarPendientes } from '../../sync/sync'
import type { Perfil } from '../../auth/useSession'

const ESTADOS: { v: EstadoItem; t: string }[] = [
  { v: 'ok', t: 'OK' },
  { v: 'arreglado', t: 'Corregido' },
  { v: 'pendiente', t: 'Requiere reparación' }
]

export default function Checklist({ perfil }: { perfil: Perfil }) {
  const equipos = useLiveQuery(() => db.equipos.toArray(), [], [])
  const items = useLiveQuery(() => db.items.orderBy('id').toArray(), [], [])
  const [equipoId, setEquipoId] = useState('')
  const [horas, setHoras] = useState('')
  const [obs, setObs] = useState('')
  const [resp, setResp] = useState<Record<number, Respuesta>>({})
  const [aviso, setAviso] = useState('')

  const poner = (id: number, cambio: Respuesta) => setResp(r => ({ ...r, [id]: { ...r[id], ...cambio } }))
  const fallas = items.filter(i => resp[i.id]?.estado === 'pendiente').length

  async function guardar() {
    if (!equipoId) return setAviso('Selecciona el equipo.')
    const sinResponder = items.filter(i => i.lleva_estado && !resp[i.id]?.estado)
    if (sinResponder.length) return setAviso(`Faltan ${sinResponder.length} ítems por marcar.`)
    await db.inspecciones.add({
      id: crypto.randomUUID(), equipo_id: equipoId, usuario_id: perfil.id, nombre_usuario: perfil.nombre,
      fecha_hora_registro: new Date().toISOString(), horas_servicio: horas ? Number(horas) : null,
      respuestas: resp, observaciones: obs, estado_sync: 'pendiente'
    })
    setResp({}); setObs(''); setHoras(''); setAviso('Inspección guardada.')
    enviarPendientes().catch(() => {})
  }

  if (!equipos.length) return <p className="vacio">Sin equipos en el dispositivo. Conéctate una vez a internet para descargarlos.</p>

  return (
    <section>
      <h2>Inspección de planta eléctrica</h2>
      <div className="fila">
        <label>Equipo
          <select value={equipoId} onChange={e => setEquipoId(e.target.value)}>
            <option value="">Seleccionar…</option>
            {equipos.map(e => <option key={e.id} value={e.id}>{e.nombre} · {e.ubicacion}</option>)}
          </select>
        </label>
        <label>Horas de servicio
          <input inputMode="decimal" value={horas} onChange={e => setHoras(e.target.value)} />
        </label>
      </div>

      <ul className="items">
        {items.map(i => {
          const r = resp[i.id] ?? {}
          return (
            <li key={i.id} className={r.estado === 'pendiente' ? 'falla' : r.estado === 'arreglado' ? 'corregido' : ''}>
              <div className="texto"><b>{i.id}</b> {i.texto}</div>
              {i.lleva_estado && (
                <div className="estados">
                  {ESTADOS.map(s => (
                    <button key={s.v} type="button" className={r.estado === s.v ? `on ${s.v}` : ''}
                      onClick={() => poner(i.id, { estado: s.v })}>{s.t}</button>
                  ))}
                </div>
              )}
              {i.lleva_valor && (
                <input className="valor" placeholder={i.unidad ?? ''} value={r.valor ?? ''}
                  onChange={e => poner(i.id, { valor: e.target.value })} />
              )}
              {(r.estado === 'pendiente' || r.estado === 'arreglado') && (
                <input className="nota" placeholder="Observación del técnico" value={r.obs ?? ''}
                  onChange={e => poner(i.id, { obs: e.target.value })} />
              )}
            </li>
          )
        })}
      </ul>

      <label>Observaciones generales
        <textarea rows={3} value={obs} onChange={e => setObs(e.target.value)} />
      </label>
      <div className="barra">
        <span>{fallas ? `${fallas} ítem(s) requieren reparación` : 'Sin ítems pendientes'}</span>
        <button className="primario" onClick={guardar}>Guardar inspección</button>
      </div>
      {aviso && <p className="aviso">{aviso}</p>}
    </section>
  )
}
