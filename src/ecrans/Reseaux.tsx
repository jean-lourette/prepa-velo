import { useEffect, useRef, useState } from 'react'
import { ajouterCalendrier, calendrierAFaire, db, nouvelId } from '../db'
import { dateCourte, dateLongue, lundiDe, plusJours } from '../lib/dates'
import { lireCalendrier, ouvrir } from '../lib/ouverture'
import type { Post, Reseau, StatutPost } from '../types'
import { Champ, Icone, Liste, Page, revenir, useApp, Zone } from '../ui'

const RESEAUX: Record<Reseau, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', strava: 'Strava', linkedin: 'LinkedIn' }
const STATUTS: Record<StatutPost, string> = { idee: 'Proposition', script: 'Script à valider', a_confirmer: 'À confirmer', a_tourner: 'Validé', a_monter: 'À monter', pret: 'Monté', programme: 'Programmé', publie: 'Publié' }
const FORMATS = ['Vidéo', 'Vidéo face cam', 'Vidéo en sortie', 'Vidéo voix off', 'Vidéo compil', 'Reel court', 'Reel court 10-15 s', 'YouTube 16:9', 'Carrousel', 'Post simple', 'Story', 'Autre']
const heure = (h: string) => h.replace(/^0/, '').replace(':00', ':').replace(':', '\u00a0h\u00a0').trim()
const horaires = (p: Post) => !p.heure && !p.heureTiktok ? '' : p.heureTiktok && p.heureTiktok !== p.heure ? `${p.heure ? `Instagram ${heure(p.heure)}, ` : ''}TikTok ${heure(p.heureTiktok)}` : heure(p.heure || p.heureTiktok!)

export function Reseaux({ route }: { route: string[] }) {
  const { d } = useApp(), p = d.posts.find(x => x.id === route[0])
  return p || route[0] === 'nouvelle' ? <Formulaire p={p} jour={route[1]} /> : <Calendrier />
}
const LignePost = ({ p }: { p: Post }) => <li className="seance" data-statut={p.statut} data-fait={p.statut === 'publie' || undefined}>
  <a href={`#/reseaux/${p.id}`}><span className="quand">{p.date ? dateCourte(p.date) : 'Sans date'}{p.date && horaires(p) && ` · ${horaires(p)}`}</span><strong>{p.titre}</strong>
    <span className="infos"><span className="pastille">{STATUTS[p.statut]}</span>{p.calendrier === 'principal' && <span className="badge">Principal</span>}<span>{p.format}</span>{p.reseaux.length > 0 && <span>{p.reseaux.map(r => RESEAUX[r]).join(', ')}</span>}</span></a></li>
const Bloc = ({ titre, posts }: { titre: string; posts: Post[] }) => posts.length ? <section><h2>{titre}</h2><ul className="seances">{posts.map(p => <LignePost key={p.id} p={p} />)}</ul></section> : null

/** Le calendrier livré se charge tout seul à la première visite ; le code n'est demandé que si le téléphone n'a plus les données de départ. */
function Chargement() {
  const { dire } = useApp(), [etat, setEtat] = useState<'charge' | 'code' | 'panne'>('charge'), [err, setErr] = useState(''), [code, setCode] = useState(''), lance = useRef(false)
  const essayer = async (c?: string) => {
    setEtat('charge'); setErr('')
    try {
      if (c != null) await ouvrir(c)
      const j = await lireCalendrier()
      if (!j) return setEtat('code')
      const n = await ajouterCalendrier(j); if (n) dire(`${n} publications ajoutées`)
    } catch (e) { setErr((e as Error).message); setEtat(c != null ? 'code' : 'panne') }
  }
  useEffect(() => { if (!lance.current) { lance.current = true; essayer() } }, [])
  return <form className="carte" onSubmit={e => { e.preventDefault(); essayer(etat === 'code' ? code : undefined) }}><h2>Ton calendrier éditorial</h2>
    {etat === 'charge' && <p role="status">Chargement…</p>}
    {etat === 'code' && <><p>Entre ton code d'ouverture pour ajouter tes publications.</p><Champ l="Code d'ouverture" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="xxxx-xxxx-xxxx" /></>}
    {err && <p className="erreur" role="alert">{err}</p>}
    {etat !== 'charge' && <button className="principal">{etat === 'code' ? 'Ajouter mes publications' : 'Réessayer'}</button>}</form>
}
const memoire = { jour: '' }
const moisDe = (j: string, n: number) => { const [a, m] = j.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10) }
function Calendrier() {
  const { d, auj } = useApp(), [jour, setJour] = useState(memoire.jour || auj)
  const choisir = (j: string) => { memoire.jour = j === auj ? '' : j; setJour(j) }
  const debut = moisDe(jour, 0), fin = moisDe(jour, 1), cases: string[] = []
  for (let j = lundiDe(debut); j < fin || cases.length % 7; j = plusJours(j, 1)) cases.push(j)
  const du = (j: string) => d.posts.filter(p => p.date === j), seances = d.seances.filter(s => s.date === jour && !s.saute)
  const nom = new Date(debut + 'T00:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const glisser = (n: number) => { const m = moisDe(jour, n); choisir(m.slice(0, 7) === auj.slice(0, 7) ? auj : m) }
  const aFaire = d.posts.filter(p => p.statut !== 'publie'), idees = aFaire.filter(p => !p.date)
  return <Page titre="Réseaux" action={<a className="petit" href="#/reseaux/nouvelle">Ajouter</a>}>
    {calendrierAFaire(d) && <Chargement />}
    <section className="carte"><div className="mois"><button className="rond" aria-label="Mois précédent" onClick={() => glisser(-1)}><Icone n="retour" /></button><h2 aria-live="polite">{nom}</h2><button className="rond" aria-label="Mois suivant" onClick={() => glisser(1)}><Icone n="suite" /></button></div>
      <div className="grille-mois">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => <span key={i} aria-hidden="true">{x}</span>)}
        {cases.map(j => { if (j < debut || j >= fin) return <span key={j} />
          const l = du(j); return <button key={j} aria-pressed={j === jour} data-auj={j === auj || undefined} aria-label={`${dateLongue(j)}${l.length ? `, ${l.length} publication${l.length > 1 ? 's' : ''}` : ''}`} onClick={() => choisir(j)}>{+j.slice(8)}<span className="points">{l.slice(0, 3).map(p => <i key={p.id} data-statut={p.statut} />)}</span></button> })}</div></section>
    <section><h2>{dateCourte(jour)}{jour === auj && " · aujourd'hui"}</h2>
      {seances.length > 0 && <p className="doux">À l'entraînement : {seances.map(s => s.titre).join(', ')}</p>}
      {du(jour).length ? <ul className="seances">{du(jour).map(p => <LignePost key={p.id} p={p} />)}</ul> : <p>Rien de prévu ce jour-là.</p>}
      <a className="secondaire" href={`#/reseaux/nouvelle/${jour}`}>Ajouter une publication ce jour</a></section>
    <Bloc titre="En retard" posts={aFaire.filter(p => p.date && p.date < auj && p.date !== jour)} />
    <Bloc titre="À venir" posts={aFaire.filter(p => p.date && p.date >= auj && p.date !== jour).slice(0, 8)} />
    {idees.length > 0 && <details className="carte"><summary>Idées en réserve ({idees.length})</summary><ul className="seances">{idees.map(p => <LignePost key={p.id} p={p} />)}</ul></details>}
  </Page>
}
function Formulaire({ p, jour }: { p?: Post; jour?: string }) {
  const { d, dire } = useApp()
  const [v, setV] = useState<Post>(p ?? { id: '', date: jour ?? null, heure: '', titre: '', reseaux: [], format: FORMATS[0], statut: 'idee', accroche: '', contenu: '', legende: '', lien: '', heureTiktok: '', serie: '', calendrier: '', materiel: '', stats: '' })
  const maj = (x: Partial<Post>) => setV({ ...v, ...x }), ch = (k: 'heure' | 'heureTiktok' | 'titre' | 'format' | 'serie' | 'materiel' | 'stats' | 'accroche' | 'contenu' | 'legende' | 'lien') => ({ value: v[k] ?? '', onChange: (e: { target: { value: string } }) => maj({ [k]: e.target.value }) })
  const seances = d.seances.filter(s => s.date === v.date && !s.saute)
  return <Page titre={p ? 'Modifier la publication' : 'Ajouter une publication'} retour="reseaux"><form className="carte" onSubmit={async e => {
    e.preventDefault(); await db.posts.put({ ...v, id: p?.id ?? nouvelId('p'), titre: v.titre.trim() }); if (v.date) memoire.jour = v.date
    dire(p ? 'Publication modifiée' : 'Publication ajoutée'); revenir('reseaux') }}>
    <Champ l="Titre" required {...ch('titre')} />
    <div className="deux"><Liste l="Où ça en est" value={v.statut} onChange={e => maj({ statut: e.target.value as StatutPost })} options={Object.entries(STATUTS)} /><Liste l="Format" {...ch('format')} options={[...new Set([...FORMATS, v.format])].map(x => [x, x])} /></div>
    <div className="deux"><Champ l="Date" type="date" value={v.date ?? ''} onChange={e => maj({ date: e.target.value || null })} /><Liste l="Calendrier" value={v.calendrier ?? ''} onChange={e => maj({ calendrier: e.target.value as Post['calendrier'] })} options={[['', 'Non précisé'], ['principal', 'Principal'], ['secondaire', 'Secondaire']]} /></div>
    <div className="deux"><Champ l={v.reseaux.includes('tiktok') ? 'Heure Instagram' : 'Heure'} type="time" {...ch('heure')} />{v.reseaux.includes('tiktok') && <Champ l="Heure TikTok" type="time" {...ch('heureTiktok')} />}</div>
    {v.bloque && <p className="doux">Date bloquée dans ton calendrier.</p>}
    <p className="doux">{!v.date ? 'Sans date, la publication va dans les idées en réserve.' : seances.length ? `Ce jour-là à l'entraînement : ${seances.map(s => s.titre).join(', ')}` : "Pas d'entraînement prévu ce jour-là."}</p>
    <fieldset className="champ choix"><legend>Réseaux</legend><div>{(Object.keys(RESEAUX) as Reseau[]).map(r => <button type="button" key={r} aria-pressed={v.reseaux.includes(r)} onClick={() => maj({ reseaux: v.reseaux.includes(r) ? v.reseaux.filter(x => x !== r) : [...v.reseaux, r] })}>{RESEAUX[r]}</button>)}</div></fieldset>
    <Champ l="Accroche" {...ch('accroche')} /><Zone l="Légende" {...ch('legende')} rows={5} />
    {/\[[^\]]+\]/.test(v.legende) && <p className="doux">Il reste un passage entre crochets à compléter dans la légende.</p>}
    <Zone l="Notes et déroulé" {...ch('contenu')} rows={v.contenu.length > 300 ? 12 : 4} /><Champ l="Matériel" {...ch('materiel')} /><Champ l="Série" {...ch('serie')} />
    {(v.stats || v.statut === 'publie') && <Zone l="Résultats" {...ch('stats')} />}
    <Champ l="Lien une fois publié" type="url" inputMode="url" placeholder="https://" {...ch('lien')} />
    <button className="principal">Enregistrer</button>
    {p?.legende && <button type="button" className="secondaire" onClick={() => navigator.clipboard.writeText(v.legende).then(() => dire('Légende copiée'), () => dire('La copie est bloquée ici'))}>Copier la légende</button>}
    {p?.lien && /^https?:\/\//.test(p.lien) && <a className="lien" href={p.lien} target="_blank" rel="noreferrer">Voir la publication</a>}
    {p && <button type="button" className="danger" onClick={async () => { if (confirm(`Supprimer « ${p.titre} » ?`)) { revenir('reseaux'); await db.posts.delete(p.id); dire('Publication supprimée') } }}>Supprimer</button>}</form></Page>
}
