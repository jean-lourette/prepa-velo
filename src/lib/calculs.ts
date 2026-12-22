import type { Activite, Course, EvenementPiece, LigneProduit, NutritionEffort, Piece, Seance, Sport, Zone } from '../types'
import { ecartJours, plusJours } from './dates'

export const nb = (v: number, dec = 0) =>
  v.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec })
/** Nombre avec au plus `dec` décimales (« 20 », « 20,3 »). */
export const nbs = (v: number, dec = 2) => v.toLocaleString('fr-FR', { maximumFractionDigits: dec })
/** Lit « 40,25 » ou « 40.25 ». Vide ou invalide → null. */
export const lire = (t: string): number | null => {
  const s = t.trim().replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')
  return /^\d+(\.\d*)?$|^\.\d+$/.test(s) ? Number(s) : null
}
export const dureeTexte = (min: number) => {
  const m = Math.round(min)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`
}
/** Secondes → m:ss (ou h:mm:ss), arrondi à la seconde. */
export const chrono = (sec: number) => {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}
/** « 32:30 » ou « 1:10:00 » → secondes. */
export const lireChrono = (t: string): number | null => {
  const m = t.trim().match(/^(?:(\d+):)?(\d{1,3}):([0-5]\d)$/)
  return m ? (+(m[1] ?? 0)) * 3600 + +m[2] * 60 + +m[3] : null
}
export const allure = (dureeMin: number | null, km: number | null) => (dureeMin && km ? (dureeMin * 60) / km : null)
export const vitesse = (dureeMin: number | null, km: number | null) => (dureeMin && km ? km / (dureeMin / 60) : null)

// ——— Familles de sport
export const estVeloSport = (s: Sport) => s === 'velo_dehors' || s === 'velo_ht'
const courseVelo = (s: Seance) => s.type === 'competition' && /duathlon|triathlon|v[ée]lo|cyclo|phare ouest/i.test(s.titre)
const testVelo = (s: Seance) => s.type === 'test' && /ftp/i.test(s.titre)
export const estVelo = (s: Seance) =>
  s.type === 'velo_ht' || s.type === 'velo_route' || s.type === 'enchainement' || courseVelo(s) || testVelo(s)
export const lieuVelo = (s: Seance): 'dehors' | 'ht' | null =>
  !estVelo(s) ? null : s.type === 'velo_route' || s.type === 'competition' ? 'dehors' : 'ht'
export const correspond = (sport: Sport, s: Seance) => {
  if (estVeloSport(sport)) return estVelo(s)
  if (sport === 'cap') return s.type === 'course_a_pied' || s.type === 'enchainement' || s.type === 'competition' && !/phare ouest/i.test(s.titre) || (s.type === 'test' && !testVelo(s))
  return s.type === 'bonus'
}
export const proposerSeance = (seances: Seance[], date: string, sport: Sport) => {
  const c = seances.filter(s => s.date === date && !s.saute && correspond(sport, s))
  return c.find(s => !s.fait) ?? c.find(s => s.type === 'enchainement' || s.type === 'competition') ?? null
}
export const sportDe = (s: Seance): Sport =>
  s.type === 'bonus' ? (/piscine|natation/i.test(s.titre) ? 'natation' : 'renfo')
    : lieuVelo(s) === 'dehors' ? 'velo_dehors' : lieuVelo(s) === 'ht' ? 'velo_ht' : 'cap'

export const active = (s: Seance) => !s.saute && s.type !== 'repos'
export const prochaineSeance = (seances: Seance[], auj: string) =>
  seances.filter(s => !s.fait && !s.saute && s.date >= auj).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null

// ——— Avertissements de planning (n'empêchent jamais de valider)
export const avertissements = (s: Seance, date: string, seances: Seance[], courses: Course[]): string[] => {
  if (s.type === 'repos') return []
  const autres = seances.filter(x => x.id !== s.id && active(x))
  const res: string[] = []
  if (estVelo(s)) {
    const voisins = autres.filter(x => estVelo(x) && Math.abs(ecartJours(x.date, date)) === 1)
    if (voisins.length) res.push(`Deux jours de vélo de suite (avec « ${voisins.map(v => v.titre).join(' » et « ')} »).`)
  }
  const jours = new Set(autres.map(x => x.date))
  let n = 1
  for (let d = plusJours(date, -1); jours.has(d); d = plusJours(d, -1)) n++
  for (let d = plusJours(date, 1); jours.has(d); d = plusJours(d, 1)) n++
  if (n > 3) res.push(`${n} jours de sport d'affilée : pas plus de trois, c'est ta règle.`)
  const lendemain = plusJours(date, 1)
  const comp = autres.find(x => x.type === 'competition' && x.date === lendemain)
  // La fiche course peut subsister à l'ancienne date quand on déplace la compétition elle-même.
  const course = s.type === 'competition' ? undefined : courses.find(c => c.date === lendemain && c.statut !== 'annule')
  if (comp || course) res.push(`C'est la veille d'une course (${course?.nom ?? comp!.titre}).`)
  if (s.type === 'competition') {
    const veille = autres.find(x => x.date === plusJours(date, -1))
    if (veille) res.push(`Il y a une séance la veille de cette course (« ${veille.titre} »).`)
  }
  return res
}

// ——— Transmission et autres pièces
const compteVelo = (p: Piece, a: Activite) => (p.compte === 'toutes' ? estVeloSport(a.sport) : a.sport === 'velo_dehors')
export const dernierChangement = (p: Piece, ev: EvenementPiece[]) =>
  ev.filter(e => e.pieceId === p.id && e.type === 'changement').sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).at(-1) ?? null
export const compteur = (p: Piece, acts: Activite[], ev: EvenementPiece[]) => {
  const ch = dernierChangement(p, ev)
  // Une sortie importée sans date a été roulée entre le premier changement et le 20/12/2026.
  const premiere = ev.filter(e => e.pieceId === p.id && e.type === 'changement').length <= 1
  const total = acts.filter(a => compteVelo(p, a)).reduce((t, a) => {
    if (ch) {
      if (a.date === null ? !premiere : a.date < ch.date || ch.exclus.includes(a.id)) return t
    }
    return t + (a.km ?? 0)
  }, 0)
  return Math.round(total * 100) / 100
}
export type Etat = 'ok' | 'bientot' | 'controler'
export const etatPiece = (km: number, seuil: number, marge: number): Etat =>
  km >= seuil ? 'controler' : seuil - km <= marge ? 'bientot' : 'ok'
export const texteEtat = (km: number, seuil: number, marge: number) => {
  const e = etatPiece(km, seuil, marge)
  return e === 'controler' ? "À contrôler avec l'indicateur d'usure"
    : `${e === 'bientot' ? 'Bientôt' : 'OK'} : contrôle dans ${nb(seuil - km)} km`
}
export const kmPrevus = (s: Seance, courses: Course[], vDehors: number, vHt: number) => {
  const lieu = lieuVelo(s)
  if (!lieu) return 0
  if (s.km_prevus_estimes != null) return s.km_prevus_estimes
  if (s.type === 'competition') {
    const c = courses.find(x => x.date === s.date && x.distance_km)
    if (c) return c.distance_km!
  }
  return s.duree_min ? (s.duree_min / 60) * (lieu === 'dehors' ? vDehors : vHt) : 0
}
export const projection = (p: Piece, km: number, seances: Seance[], courses: Course[], auj: string, vDehors: number, vHt: number) => {
  let t = km
  if (t >= p.seuil) return auj
  for (const s of seances.filter(x => !x.fait && !x.saute && x.date >= auj).sort((a, b) => a.date.localeCompare(b.date))) {
    if (p.compte === 'dehors' && lieuVelo(s) !== 'dehors') continue
    t += kmPrevus(s, courses, vDehors, vHt)
    if (t >= p.seuil) return s.date
  }
  return null
}

// ——— Nutrition
export const totalGlucides = (l: Pick<LigneProduit, 'glucides' | 'quantite'>[]) => l.reduce((t, p) => t + p.glucides * p.quantite, 0)
/** Volume saisi, sinon somme des boissons choisies dans la bibliothèque. */
export const totalVolume = (n: NutritionEffort) =>
  n.volumeMl ?? n.produits.reduce((t, p) => t + (p.volumeMl ?? 0) * p.quantite, 0)
export const parHeure = (total: number, dureeMin: number | null) => (dureeMin ? total / (dureeMin / 60) : null)
export const besoins = (dureeMin: number) => {
  const h = dureeMin / 60, long = dureeMin >= 240
  return { gMin: Math.round(30 * h), gMax: Math.round((long ? 90 : 60) * h), mlMin: Math.round(500 * h), mlMax: Math.round(750 * h), long }
}

// ——— Zones
export const watts = (ftp: number, pct: number) => Math.round((ftp * pct) / 100)
export const plageZone = (ftp: number, z: Pick<Zone, 'min_pct' | 'max_pct'>) =>
  z.min_pct == null ? `jusqu'à ${watts(ftp, z.max_pct)} W` : `${watts(ftp, z.min_pct)} à ${watts(ftp, z.max_pct)} W`
