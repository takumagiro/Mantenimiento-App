// Cálculo de volumen para tanques cilíndricos horizontales con fondos toriesféricos.
// Medidas en metros; resultados en litros. L es la longitud del cilindro (sin fondos).
// Cada fondo toriesférico contiene 0,0847·D³; su llenado parcial se aproxima con un casquete esférico.
// Verificado contra la herramienta de referencia: D=1,84 · L=3,74 · H=0,99 → 11.000,1 L y 6.041,5 L (±0,01 %).

export interface ResultadoTanque { capacidad: number; liquido: number; libre: number; porcentaje: number }

export function volumenTanque(D: number, L: number, H: number): ResultadoTanque | null {
  if (!(D > 0 && L > 0 && H >= 0)) return null
  const R = D / 2
  const h = Math.min(H, D)                          // nivel limitado al diámetro
  const areaSegmento = R * R * Math.acos((R - h) / R) - (R - h) * Math.sqrt(Math.max(2 * R * h - h * h, 0))
  const fondo = 0.0847 * D ** 3                      // volumen de un fondo
  const fraccionFondo = (h * h * (3 * R - h)) / (4 * R ** 3)
  const capacidad = (Math.PI * R * R * L + 2 * fondo) * 1000
  const liquido = (areaSegmento * L + 2 * fondo * fraccionFondo) * 1000
  return { capacidad, liquido, libre: capacidad - liquido, porcentaje: (liquido / capacidad) * 100 }
}
