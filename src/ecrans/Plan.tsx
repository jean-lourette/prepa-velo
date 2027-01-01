import { useEffect, useRef, useState } from 'react'
import { annulerPause, creerPause, db, nouvelId, supprimerSeance } from '../db'
import { avertissements, dureeTexte, lire } from '../lib/calculs'
import { dateCourte, dateLongue, jourMois, numeroSemaine, plusJours } from '../lib/dates'
import { SPORTS } from '../lib/resume'
import type { Seance, TypeSeance } from '../types'
import { aller, Bandeau, BlocTournage, Champ, cocher, LigneSeance, Liste, Note, Page, Pastille, revenir, TYPES, useApp, Zone } from '../ui'

export function Plan({ route }: { route: string[] }) {
  const { d } = useApp()
  if (route[0] === 'nouvelle') return <Formulaire />
  if (route[0] === 'pause') return <EcranPause />
  const s = d.seances.find(x => x.id === route[0])
  if (s) return route[1] === 'modifier' ? <Formulaire s={s} /> : <Fiche s={s} />
  return <ListePlan />
}
const memoire = { type: '', phase: '', etat: '' }
function ListePlan() {
  const { d, auj } = useApp(), [f, setF] = useState({ ...memoire }), ici = useRef<HTMLElement>(null)
  const maj = (x: Partial<typeof f>) => setF(Object.assign(memoire, x) && { ...memoire })
  useEffect(() => { ici.current?.scrollIntoView({ block: 'start' }) }, [])
  const vues = d.seances.filter(s => (!f.type || s.type === f.type) && (!f.phase || s.phase === f.phase) && (!f.etat || (f.etat === 'faites') === s.fait))
  const sem = new Map<number, Seance[]>()
  for (const s of vues) { const n = numeroSemaine(s.date, d.meta.lundiS1); sem.set(n, [...(sem.get(n) ?? []), s]) }
  const cour = numeroSemaine(auj, d.meta.lundiS1)
  const cible = [...sem.keys()].find(n => n >= cour)
  return <Page titre="Plan" action={<a className="petit" href="#/plan/nouvelle">Ajouter</a>}>
    <div className="filtres">
      <select aria-label="Type de séance" value={f.type} onChange={e => maj({ type: e.target.value })}><option value="">Tous les types</option>{Object.entries(TYPES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      <select aria-label="Phase" value={f.phase} onChange={e => maj({ phase: e.target.value })}><option value="">Toutes les phases</option>{[...new Set(d.seances.map(s => s.phase))].filter(Boolean).map(p => <option key={p}>{p}</option>)}</select>
      <select aria-label="État" value={f.etat} onChange={e => maj({ etat: e.target.value })}><option value="">Faites et à faire</option><option value="faites">Faites</option><option value="afaire">À faire</option></select>
    </div>
    <a className="lien" href="#/plan/pause">Mettre le plan en pause (maladie, voyage…)</a>
    {!vues.length && <p>Aucune séance avec ces filtres.</p>}
    {[...sem].map(([n, l]) => { const lun = plusJours(d.meta.lundiS1, (n - 1) * 7)
      return <section key={n} className="semaine" ref={n === cible ? ici : undefined}><h2>S{n}{n === cour && ' · en cours'}<span>{jourMois(lun)} au {jourMois(plusJours(lun, 6))}{l[0].phase && `, phase ${l[0].phase}`}</span></h2><ul className="seances">{l.map(s => <LigneSeance key={s.id} s={s} />)}</ul></section> })}
  </Page>
}
function Fiche({ s }: { s: Seance }) {
  const { d, dire } = useApp(), [depl, setDepl] = useState(false), [date, setDate] = useState(s.date), [notes, setNotes] = useState(s.notes)
  const w = depl && date ? avertissements(s, date, d.seances, d.courses) : [], liees = d.activites.filter(a => a.seanceId === s.id)
  return <Page titre={s.titre} retour="plan">
    <section className="carte prochaine" data-type={s.type}><p className="quand">{dateLongue(s.date)}</p>
      <p className="infos"><Pastille type={s.type} />{s.duree_min && <span>{s.duree_texte}</span>}<span>{s.intensite}</span>{s.facultatif && <span className="badge">facultatif</span>}{s.saute && <span className="badge">sautée (pause)</span>}</p>
      <p>{s.detail}</p>
      <BlocTournage t={s.tournage} />
      {(s.km_prevus_estimes || s.dplus_prevu_estime) && <p className="doux">Prévu : {[s.km_prevus_estimes && `environ ${s.km_prevus_estimes.toLocaleString('fr-FR')} km`, s.dplus_prevu_estime && `${s.dplus_prevu_estime} m D+`].filter(Boolean).join(', ')}</p>}
      <div className="actions"><button className={s.fait ? 'secondaire' : 'principal'} onClick={() => cocher(s, dire)}>{s.fait ? 'Faite. Annuler ?' : 'Fait'}</button>{s.type !== 'repos' && <a className="secondaire" href={`#/saisir/seance/${s.id}`}>Saisir la sortie</a>}</div></section>
    {liees.length > 0 && <section className="carte"><h2>Sortie saisie</h2>{liees.map(a => <a className="rang" key={a.id} href={`#/saisir/modifier/${a.id}`}><span>{SPORTS[a.sport]}</span><b>{[a.km != null && `${a.km.toLocaleString('fr-FR')} km`, a.dureeMin && dureeTexte(a.dureeMin)].filter(Boolean).join(' · ') || 'Ouvrir'}</b></a>)}</section>}
    <section className="carte"><Note l="Ressenti sur 10" max={10} v={s.ressenti} set={n => db.seances.update(s.id, { ressenti: n })} />
      <Zone l="Notes" value={notes} onChange={e => { setNotes(e.target.value); db.seances.update(s.id, { notes: e.target.value }) }} /></section>
    <section className="carte">{!depl ? <button className="secondaire" onClick={() => setDepl(true)}>Déplacer la séance</button> : <>
      <Champ l="Nouvelle date" type="date" value={date} onChange={e => setDate(e.target.value)} />
      {date && <p className="doux">{dateLongue(date)}</p>}
      {w.map(x => <Bandeau key={x} ton="alerte">{x}</Bandeau>)}
      <div className="actions"><button className="principal" disabled={!date || date === s.date} onClick={async () => { await db.seances.update(s.id, { date }); setDepl(false); dire(`Déplacée au ${dateCourte(date)}`) }}>{w.length ? 'Déplacer quand même' : 'Déplacer'}</button><button className="secondaire" onClick={() => { setDepl(false); setDate(s.date) }}>Annuler</button></div></>}
      <div className="actions"><a className="secondaire" href={`#/plan/${s.id}/modifier`}>Modifier</a><button className="danger" onClick={async () => { if (confirm(`Supprimer « ${s.titre} » du plan ?`)) { revenir('plan'); await supprimerSeance(s.id); dire('Séance supprimée') } }}>Supprimer</button></div></section>
  </Page>
}
function Formulaire({ s }: { s?: Seance }) {
  const { d, auj, dire } = useApp()
  const [v, setV] = useState({ titre: s?.titre ?? '', type: s?.type ?? 'velo_ht' as TypeSeance, date: s?.date ?? auj, detail: s?.detail ?? '', h: s?.duree_min ? String(Math.floor(s.duree_min / 60)) : '', m: s?.duree_min ? String(s.duree_min % 60) : '', intensite: s?.intensite ?? '', facultatif: s?.facultatif ?? false, km: s?.km_prevus_estimes?.toLocaleString('fr-FR') ?? '' })
  const maj = (x: Partial<typeof v>) => setV({ ...v, ...x })
  const min = (lire(v.h) ?? 0) * 60 + (lire(v.m) ?? 0) || null
  const neuve: Seance = { id: s?.id ?? 'nouvelle', semaine: s?.semaine ?? '', phase: s?.phase ?? d.seances.findLast(x => x.date <= v.date)?.phase ?? '', dplus_prevu_estime: s?.dplus_prevu_estime ?? null, fait: s?.fait ?? false, ressenti: s?.ressenti ?? null, notes: s?.notes ?? '', saute: s?.saute ?? false, ...(s?.tournage ? { tournage: s.tournage } : {}),
    titre: v.titre.trim(), type: v.type, date: v.date, detail: v.detail, duree_min: min, duree_texte: min === s?.duree_min && s ? s.duree_texte : min ? dureeTexte(min) : '', intensite: v.intensite, facultatif: v.facultatif, km_prevus_estimes: lire(v.km) }
  const w = v.date ? avertissements(neuve, v.date, d.seances, d.courses) : []
  return <Page titre={s ? 'Modifier la séance' : 'Ajouter une séance'} retour="plan"><form className="carte" onSubmit={async e => { e.preventDefault(); await db.seances.put({ ...neuve, id: s?.id ?? nouvelId('s') }); dire(s ? 'Séance modifiée' : 'Séance ajoutée'); revenir('plan') }}>
    <Champ l="Titre" required value={v.titre} onChange={e => maj({ titre: e.target.value })} />
    <Liste l="Type" value={v.type} onChange={e => maj({ type: e.target.value as TypeSeance })} options={Object.entries(TYPES)} />
    <Champ l="Date" type="date" required value={v.date} onChange={e => maj({ date: e.target.value })} />
    <div className="deux"><Champ l="Heures" inputMode="numeric" value={v.h} onChange={e => maj({ h: e.target.value })} /><Champ l="Minutes" inputMode="numeric" value={v.m} onChange={e => maj({ m: e.target.value })} /></div>
    <div className="deux"><Champ l="Intensité" value={v.intensite} onChange={e => maj({ intensite: e.target.value })} /><Champ l="Distance prévue" unite="km" inputMode="decimal" value={v.km} onChange={e => maj({ km: e.target.value })} /></div>
    <Zone l="Détail" value={v.detail} onChange={e => maj({ detail: e.target.value })} />
    <label className="coche"><input type="checkbox" checked={v.facultatif} onChange={e => maj({ facultatif: e.target.checked })} /> Séance facultative</label>
    {w.map(x => <Bandeau key={x} ton="alerte">{x}</Bandeau>)}
    <button className="principal">Enregistrer</button></form></Page>
}
function EcranPause() {
  const { d, auj, dire } = useApp(), [de, setDe] = useState(auj), [a, setA] = useState(plusJours(auj, 6)), [motif, setMotif] = useState('Maladie')
  const n = d.seances.filter(s => !s.fait && !s.saute && s.date >= de && s.date <= a).length, medical = motif === 'Convalescence' || motif === 'Maladie'
  return <Page titre="Pause" retour="plan"><form className="carte" onSubmit={async e => { e.preventDefault(); await creerPause(de, a, motif, medical); dire('Pause enregistrée'); aller('plan') }}>
    <p>Les séances de la période sont grisées et ne comptent plus. Rien n'est supprimé.</p>
    <Liste l="Raison" value={motif} onChange={e => setMotif(e.target.value)} options={['Maladie', 'Convalescence', 'Voyage', 'Autre'].map(x => [x, x])} />
    <div className="deux"><Champ l="Du" type="date" required value={de} onChange={e => setDe(e.target.value)} /><Champ l="Au" type="date" required min={de} value={a} onChange={e => setA(e.target.value)} /></div>
    <Bandeau>Après la pause, reprends progressivement{medical ? ', et uniquement avec le feu vert de ton médecin.' : '.'}</Bandeau>
    <button className="principal" disabled={!n || a < de}>{n ? `Mettre ${n} séance${n > 1 ? 's' : ''} en pause` : 'Aucune séance sur cette période'}</button></form>
    {d.meta.pauses.map(p => <section className="carte rang" key={p.id}><span><b>{p.motif}</b><small>{dateCourte(p.debut)} au {dateCourte(p.fin)}, {p.seances.length} séance{p.seances.length > 1 ? 's' : ''}</small></span><button className="petit" onClick={async () => { await annulerPause(p.id); dire('Pause annulée') }}>Annuler</button></section>)}
  </Page>
}
