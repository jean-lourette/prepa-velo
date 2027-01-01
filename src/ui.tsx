import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import type { Donnees, Seance, Tournage, TypeSeance } from './types'
import { dateCourte } from './lib/dates'
import { db } from './db'

export const TYPES: Record<TypeSeance, string> = {
  velo_ht: 'Home trainer', velo_route: 'Route', course_a_pied: 'Course à pied', enchainement: 'Enchaînement',
  competition: 'Compétition', test: 'Test', bonus: 'Bonus', repos: 'Repos',
}
export const Ctx = createContext<{ d: Donnees; auj: string; dire: (t: string) => void }>(null!)
export const useApp = () => useContext(Ctx)
export const aller = (r: string) => { location.hash = '#/' + r }
export const revenir = (r: string) => { if (history.length > 1) history.back(); else aller(r) }

const TRACES: Record<string, string> = {
  accueil: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', plan: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4', saisir: 'M12 5v14M5 12h14',
  materiel: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2',
  nutrition: 'M9 3h6M10 3v4l-2 3v10h8V10l-2-3V3M8 14h8', plus: 'M5 12h.01M12 12h.01M19 12h.01', retour: 'M15 5l-7 7 7 7', suite: 'M9 6l6 6-6 6', reseaux: 'M4 6h11v12H4zM15 10.5l5-3v9l-5-3', coche: 'M5 12.5l4.5 4.5L19 7.5',
}
export const Icone = ({ n, t = 24 }: { n: string; t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'plus' ? 3.4 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACES[n]} /></svg>
)
export function Page({ titre, retour, action, children }: { titre: string; retour?: string; action?: ReactNode; children: ReactNode }) {
  return <main className="page">
    <header className="tete">
      {retour != null && <button className="rond" aria-label="Retour" onClick={() => revenir(retour)}><Icone n="retour" /></button>}
      <h1>{titre}</h1>{action}
    </header>{children}
  </main>
}
export const Pastille = ({ type }: { type: TypeSeance }) => <span className="pastille" data-type={type}>{TYPES[type]}</span>

export const aFilmer = (t?: Tournage) => !!t && t.niveau !== 'Rien'
/** Ce qu'il faut filmer pendant une séance. Sans consigne, on n'affiche rien. */
export const BlocTournage = ({ t }: { t?: Tournage }) => !t ? null : !aFilmer(t) ? <p className="doux">Rien à filmer pendant cette séance.</p>
  : <div className="tournage"><b><Icone n="reseaux" t={20} /> À filmer : {t.niveau.toLowerCase()}</b><p>{t.quoi}</p>{t.pour && <p className="doux">Pour : {t.pour}</p>}</div>

export const cocher = async (s: Seance, dire: (t: string) => void) => {
  await db.seances.update(s.id, s.fait ? { fait: false } : { fait: true, saute: false })
  dire(s.fait ? 'Séance remise à faire' : 'Séance faite')
}
export function LigneSeance({ s }: { s: Seance }) {
  const { auj, dire } = useApp()
  return <li className="seance" data-type={s.type} data-fait={s.fait || undefined} data-saute={s.saute || undefined} data-auj={s.date === auj || undefined}>
    <button className="case" role="checkbox" aria-checked={s.fait} aria-label={`Fait : ${s.titre}, ${dateCourte(s.date)}`} onClick={() => cocher(s, dire)}>{s.fait && <Icone n="coche" t={20} />}</button>
    <a href={`#/plan/${s.id}`}>
      <span className="quand">{dateCourte(s.date)}{s.date === auj && <b> · aujourd'hui</b>}</span>
      <strong>{s.titre}</strong>
      <span className="infos"><Pastille type={s.type} />{[s.duree_texte !== 'Course' && s.duree_texte !== '—' && s.duree_texte, s.type !== 'competition' && s.type !== 'repos' && s.intensite].filter(Boolean).map(x => <span key={x as string}>{x}</span>)}
        {s.type === 'competition' && <span className="badge">course</span>}{s.facultatif && <span className="badge">facultatif</span>}{aFilmer(s.tournage) && <span className="badge">à filmer</span>}{s.saute && <span className="badge">sautée (pause)</span>}</span>
    </a>
  </li>
}
export function Champ({ l, aide, unite, ...p }: { l: string; aide?: string; unite?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return <div className="champ"><label htmlFor={id}>{l}</label>
    <div className="saisie"><input id={id} autoComplete="off" aria-describedby={aide ? id + 'a' : undefined} {...p} />{unite && <span>{unite}</span>}</div>
    {aide && <small id={id + 'a'}>{aide}</small>}</div>
}
export function Zone({ l, ...p }: { l: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return <div className="champ"><label htmlFor={id}>{l}</label><textarea id={id} rows={3} {...p} /></div>
}
export function Liste({ l, options, ...p }: { l: string; options: [string, string][] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return <div className="champ"><label htmlFor={id}>{l}</label><select id={id} {...p}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
}
export function Note({ l, max, v, set }: { l: string; max: number; v: number | null; set: (n: number | null) => void }) {
  return <fieldset className="champ note"><legend>{l}</legend><div>{Array.from({ length: max }, (_, i) => i + 1).map(n =>
    <button type="button" key={n} aria-pressed={v === n} onClick={() => set(v === n ? null : n)}>{n}</button>)}</div></fieldset>
}
export const Bandeau = ({ ton = 'info', children }: { ton?: 'info' | 'alerte'; children: ReactNode }) => <div className="bandeau" data-ton={ton}>{children}</div>

/** Graphique à une seule série. Toucher un point affiche sa valeur. */
export function Graphe({ titre, points, format, forme, reperes = [] }: { titre: string; points: { label: string; v: number; sous?: string }[]; format: (v: number) => string; forme: 'barres' | 'ligne'; reperes?: number[] }) {
  const [i, setI] = useState(points.length - 1)
  if (!points.length) return null
  const sel = points[Math.min(i, points.length - 1)], W = 340, H = 150, g = 44, b = 22, h = 10
  const vs = [...points.map(p => p.v), ...reperes]
  const max = Math.max(...vs) * (forme === 'barres' ? 1.08 : 1) || 1, min0 = forme === 'barres' ? 0 : Math.min(...vs)
  const m = forme === 'ligne' ? Math.max((max - min0) * 0.15, max * 0.02) : 0, lo = min0 - m, hi = max + m
  const y = (v: number) => h + (H - h - b) * (1 - (v - lo) / (hi - lo)), pas = (W - g - 6) / points.length, x = (k: number) => g + pas * (k + 0.5)
  const axes = reperes.length ? reperes : [...new Set([min0, max / (forme === 'barres' ? 1.08 : 1)])]
  return <figure className="graphe"><figcaption>{titre}<span><b>{format(sel.v)}</b> · {sel.label}{sel.sous && ` · ${sel.sous}`}</span></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${titre} : ${points.map(p => `${p.label}, ${format(p.v)}`).join(' ; ')}`}>
      {axes.map(a => <g key={a}><line x1={g} x2={W} y1={y(a)} y2={y(a)} className="grille" /><text x={g - 5} y={y(a) + 4} textAnchor="end">{format(a).replace(/ .*$/, '')}</text></g>)}
      {forme === 'ligne' && <polyline points={points.map((p, k) => `${x(k)},${y(p.v)}`).join(' ')} className="courbe" />}
      {points.map((p, k) => { const w = Math.min(24, pas - 4), yy = y(p.v)
        return <g key={k} onClick={() => setI(k)} className="point" data-sel={p === sel || undefined}>
          <rect x={g + pas * k} y={0} width={pas} height={H} fill="transparent" />
          {forme === 'barres' ? <rect x={x(k) - w / 2} y={yy} width={w} height={Math.max(0, H - b - yy)} rx={Math.min(4, w / 2)} className="barre" /> : <circle cx={x(k)} cy={yy} r={5} className="barre" />}
          {(points.length < 7 || k === 0 || k === points.length - 1) && <text x={x(k)} y={H - 6} textAnchor="middle">{p.label}</text>}
        </g> })}
    </svg></figure>
}
