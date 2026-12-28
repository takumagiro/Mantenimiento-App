// Control de combustible: medición de diésel por nivel en tanque horizontal.
// Guarda en local y sincroniza en segundo plano; muestra la variación frente a la medición anterior.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/local'
import { enviarPendientes } from '../../sync/sync'
import type { Perfil } from '../../auth/useSession'
import { volumenTanque } from './tanque'

const NIVEL_BAJO = 20 // % de llenado bajo el cual se alerta
const fmt = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1, minimumFractionDigits: 1 })

export default function Combustible({ perfil }: { perfil: Perfil }) {
  const [tanque, setTanque] = useState('Tanque diésel')
  const [d, setD] = useState('1.84')
  const [l, setL] = useState('3.74')
  const [nivel, setNivel] = useState('')
  const [unidad, setUnidad] = useState<'m' | 'cm'>('m')
  const [obs, setObs] = useState('')
  const [aviso, setAviso] = useState('')

  const num = (s: string) => Number(s.replace(',', '.'))
  const nivelM = unidad === 'cm' ? num(nivel) / 100 : num(nivel)
  const r = nivel ? volumenTanque(num(d), num(l), nivelM) : null
  const sobrepasa = nivel !== '' && nivelM > num(d)

  const historial = useLiveQuery(
    () => db.mediciones.orderBy('fecha_hora_registro').reverse().limit(6).toArray(), [], [])

  async function guardar() {
    if (!r || sobrepasa) return setAviso('Revisa las medidas: el nivel no puede superar el diámetro.')
    await db.mediciones.add({
      id: crypto.randomUUID(), tanque, combustible: 'diesel',
      diametro_m: num(d), longitud_m: num(l), nivel_m: nivelM,
      litros: Math.round(r.liquido * 10) / 10, capacidad_litros: Math.round(r.capacidad * 10) / 10,
      usuario_id: perfil.id, nombre_usuario: perfil.nombre, fecha_hora_registro: new Date().toISOString(),
      observaciones: obs, estado_sync: 'pendiente'
    })
    setNivel(''); setObs(''); setAviso('Medición guardada.')
    enviarPendientes().catch(() => {})
  }

  return (
    <section>
      <h2>Medición de diésel</h2>
      <p className="ayuda">Tanque horizontal con fondos toriesféricos. D y L se miden en metros.</p>
      <label>Tanque<input value={tanque} onChange={e => setTanque(e.target.value)} /></label>
      <div className="fila3">
        <label>Diámetro D (m)<input inputMode="decimal" value={d} onChange={e => setD(e.target.value)} /></label>
        <label>Longitud L (m)<input inputMode="decimal" value={l} onChange={e => setL(e.target.value)} /></label>
        <label>Nivel H
          <span className="unido">
            <input inputMode="decimal" value={nivel} onChange={e => setNivel(e.target.value)} />
            <select value={unidad} onChange={e => setUnidad(e.target.value as 'm' | 'cm')}><option>m</option><option>cm</option></select>
          </span>
        </label>
      </div>

      {r && !sobrepasa && (
        <div className="resultado">
          <div className="nivel"><div style={{ width: `${r.porcentaje}%` }} className={r.porcentaje < NIVEL_BAJO ? 'bajo' : ''} /></div>
          <table>
            <tbody>
              <tr><td>Volumen de líquido</td><td><b>{fmt(r.liquido)} L</b> ({fmt(r.porcentaje)} %)</td></tr>
              <tr><td>Volumen libre</td><td>{fmt(r.libre)} L</td></tr>
              <tr><td>Capacidad del tanque</td><td>{fmt(r.capacidad)} L</td></tr>
            </tbody>
          </table>
          {r.porcentaje < NIVEL_BAJO && <p className="alerta">Nivel bajo: menos del {NIVEL_BAJO} % de la capacidad.</p>}
        </div>
      )}
      {sobrepasa && <p className="aviso">El nivel supera el diámetro del tanque.</p>}

      <label>Observaciones<textarea rows={2} value={obs} onChange={e => setObs(e.target.value)} /></label>
      <div className="barra"><span />
        <button className="primario" onClick={guardar} disabled={!r || sobrepasa}>Guardar medición</button>
      </div>
      {aviso && <p className="aviso">{aviso}</p>}

      <h3>Últimas mediciones</h3>
      {historial.length === 0 && <p className="ayuda">Todavía no hay mediciones en este dispositivo.</p>}
      <ul className="hist">
        {historial.map((m, i) => {
          const previa = historial.slice(i + 1).find(x => x.tanque === m.tanque)
          const dif = previa ? m.litros - previa.litros : null
          return (
            <li key={m.id}>
              <span>{new Date(m.fecha_hora_registro).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })} · {m.tanque}</span>
              <b>{fmt(m.litros)} L</b>
              {dif !== null && <em className={dif < 0 ? 'baja' : 'sube'}>{dif > 0 ? '+' : ''}{fmt(dif)} L</em>}
              <small className={`est ${m.estado_sync}`}>{m.estado_sync}</small>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
