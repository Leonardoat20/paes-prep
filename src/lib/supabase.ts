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

// Obtener ranking público (top 50), por asignatura si se indica
export async function getRanking(asignatura?: string): Promise<ScoreRecord[]> {
  if (!supabaseUrl || !supabaseKey) return []
  try {
    let query = supabase
      .from('scores')
      .select('nombre, colegio, asignatura, puntaje_paes, nota, correctas, total, porcentaje, fecha')
    if (asignatura && asignatura !== 'todas') query = query.eq('asignatura', asignatura)
    const { data, error } = await query
      .order('puntaje_paes', { ascending: false })
      .limit(50)
    return error ? [] : (data ?? [])
  } catch {
    return []
  }
}

// Obtener todos los puntajes para el admin
export async function getAllScores(): Promise<ScoreRecord[]> {
  if (!supabaseUrl || !supabaseKey) return []
  try {
    const { data, error } = await supabase
      .from('scores')
      .select('*')
      .order('created_at', { ascending: false })
    return error ? [] : (data ?? [])
  } catch {
    return []
  }
}
