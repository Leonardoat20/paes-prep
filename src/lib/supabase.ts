import { createClient } from '@supabase/supabase-js'
import type { Question } from '@/types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

// createClient lanza error si la URL está vacía; sin variables la app usa el banco local
export const supabase = createClient(supabaseUrl || 'http://localhost', supabaseKey || 'sin-clave')

// ─── Preguntas ───────────────────────────────────────────────────────────────

// Obtener todas las preguntas activas de una asignatura
export async function getPreguntasAsignatura(asignatura: string): Promise<Question[] | null> {
  if (!supabaseUrl || !supabaseKey) return null
  try {
    const { data, error } = await supabase
      .from('preguntas')
      .select('*')
      .eq('asignatura', asignatura)
      .eq('activa', true)
    if (error || !data || data.length === 0) return null
    return data.map(q => ({
      ...q,
      alternativas: Array.isArray(q.alternativas) ? q.alternativas : JSON.parse(q.alternativas),
    })) as Question[]
  } catch {
    return null
  }
}

// ─── Scores ───────────────────────────────────────────────────────────────────

export interface ScoreRecord {
  id?: number
  nombre: string
  colegio: string
  asignatura: string
  puntaje_paes: number
  nota: number
  correctas: number
  total: number
  porcentaje: number
  fecha: string
  created_at?: string
}

// Subir puntaje al ranking
export async function submitScore(score: ScoreRecord): Promise<boolean> {
  if (!supabaseUrl || !supabaseKey) return false
  try {
    const { error } = await supabase.from('scores').insert([score])
    return !error
  } catch {
    return false
  }
}

const COLUMNAS_RANKING = 'nombre, colegio, asignatura, puntaje_paes, nota, correctas, total, porcentaje, fecha'

// La tabla `scores` no se puede leer con la clave pública: el ranking sale de la
// vista `ranking_publico` (top 50 por asignatura, solo columnas visibles).
// Ver supabase/proteger-datos-estudiantes.sql
async function consultarRanking(origen: 'ranking_publico' | 'scores', asignatura?: string) {
  let query = supabase.from(origen).select(COLUMNAS_RANKING)
  if (asignatura && asignatura !== 'todas') query = query.eq('asignatura', asignatura)
  return query.order('puntaje_paes', { ascending: false }).limit(50)
}

// Obtener ranking público (top 50), por asignatura si se indica
export async function getRanking(asignatura?: string): Promise<ScoreRecord[]> {
  if (!supabaseUrl || !supabaseKey) return []
  try {
    const { data, error } = await consultarRanking('ranking_publico', asignatura)
    if (!error) return (data ?? []) as ScoreRecord[]
    // Mientras no se haya aplicado el SQL de protección, la vista no existe todavía
    const respaldo = await consultarRanking('scores', asignatura)
    return respaldo.error ? [] : ((respaldo.data ?? []) as ScoreRecord[])
  } catch {
    return []
  }
}

export type ResultadoAdmin =
  | { ok: true; scores: ScoreRecord[] }
  | { ok: false; motivo: 'clave' | 'sin_configurar' | 'error' }

// Obtener todos los puntajes para el admin. La contraseña se verifica en Supabase
// (función `puntajes_admin`), así no queda escrita en el JavaScript público.
export async function getAllScores(clave: string): Promise<ResultadoAdmin> {
  if (!supabaseUrl || !supabaseKey) return { ok: false, motivo: 'sin_configurar' }
  try {
    const { data, error } = await supabase.rpc('puntajes_admin', { p_clave: clave })
    if (error) {
      if (error.code === '28P01') return { ok: false, motivo: 'clave' }
      // PGRST202: la función aún no existe (falta aplicar el SQL de protección)
      if (error.code === 'PGRST202' || error.code === '42883') return { ok: false, motivo: 'sin_configurar' }
      return { ok: false, motivo: 'error' }
    }
    return { ok: true, scores: (data ?? []) as ScoreRecord[] }
  } catch {
    return { ok: false, motivo: 'error' }
  }
}
