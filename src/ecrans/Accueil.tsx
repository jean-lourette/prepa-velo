import { active, compteur, estVelo, etatPiece, nb, prochaineSeance, texteEtat } from '../lib/calculs'
import { dateCourte, dateLongue, ecartJours, lundiDe, moisNom, numeroSemaine, plusJours, relatif } from '../lib/dates'
import type { Course, Donnees } from '../types'
import { majMeta } from '../db'
import { MiseAJour } from './MiseAJour'
import { CarteNotifs } from './Notifs'
import { Bandeau, BlocTournage, cocher, Icone, LigneSeance, Pastille, useApp } from '../ui'

/** La saison dessinée comme un profil de course : une semaine = un point, la hauteur = le temps prévu. */
function Profil({ d, auj, but }: { d: Donnees; auj: string; but: Course }) {
  const n = numeroSemaine(but.date!, d.meta.lundiS1), W = 340, H = 92, sol = 84
  if (n < 2 || n > 60) return null
  const vol = Array.from({ length: n }, (_, i) => d.seances.filter(s => active(s) && numeroSemaine(s.date, d.meta.lundiS1) === i + 1).reduce((t, s) => t + (s.duree_min ?? 0), 0))
  const max = Math.max(...vol, 1), L = W - 26, x = (i: number) => 8 + ((L - 8) * i) / (n - 1), y = (v: number) => sol - (v / max) * 60
  const pts = vol.map((v, i) => [x(i), y(v)]), trace = pts.map(p => p.join(',')).join(' L')
  const pos = Math.min(n - 1, Math.max(0, ecartJours(d.meta.lundiS1, auj) / 7)), k = Math.min(n - 2, Math.floor(pos)), px = x(pos), py = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * (pos - k)
  const pic = vol.indexOf(max)
  return <svg className="profil" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Temps d'entraînement prévu par semaine jusqu'à la course. La plus grosse semaine est S${pic + 1}.`}>
    <defs><clipPath id="fait"><rect width={px} height={H} /></clipPath></defs>
    <path d={`M0,${sol} L0,${pts[0][1]} L${trace} L${L},${sol}Z`} className="relief" />
    <path d={`M0,${sol} L0,${pts[0][1]} L${trace} L${L},${sol}Z`} className="relief parcouru" clipPath="url(#fait)" />
    <path d={`M${trace}`} className="crete" />
    <text x={pts[pic][0]} y={pts[pic][1] - 7} textAnchor="middle">S{pic + 1}</text>
    <g className="phare" transform={`translate(${L + 11},0)`}><path d="M0,34 L-26,26 L-26,42Z" className="rai" /><path d="M-5,84 L-3.4,42 H3.4 L5,84Z M-4.4,30 H4.4 V39 H-4.4Z M-4,28 L0,22 L4,28Z" /><path d="M-4.6,72 L-4,60 H4 L4.6,72Z" className="bande" /></g>
    <circle cx={px} cy={py} r="5" className="moi" />
  </svg>
}
export function Accueil() {
  const { d, auj, dire } = useApp(), m = d.meta
  const futures = d.courses.filter(c => c.date && c.date >= auj && c.statut !== 'annule')
  const but = futures.find(c => c.priorite === 'A') ?? futures.find(c => c.statut === 'inscrit') ?? futures[0]
  const suivante = futures.find(c => c.statut === 'inscrit') ?? futures[0]
  const p = prochaineSeance(d.seances, auj), lundi = lundiDe(auj), sem = d.seances.filter(s => s.date >= lundi && s.date <= plusJours(lundi, 6))
  const nS = numeroSemaine(auj, m.lundiS1), compte = d.seances.filter(s => active(s))
  const mois = d.activites.filter(a => a.date?.startsWith(auj.slice(0, 7))), km = (sp: string) => mois.filter(a => a.sport === sp).reduce((t, a) => t + (a.km ?? 0), 0)
  const longue = d.seances.find(s => estVelo(s) && !s.fait && !s.saute && (s.duree_min ?? 0) >= 180 && s.date >= auj && s.date <= plusJours(auj, 2))
  const depuis = ecartJours(m.dernierExport ?? m.installeLe, auj)
  const pause = m.pauses.find(x => auj >= x.debut && auj <= plusJours(x.fin, 10))
  const sante = m.sante.find(e => e.date >= auj && ecartJours(auj, e.date) <= 7)
  const maison = (m.tournages ?? []).filter(t => !t.fait && t.date <= plusJours(auj, 3) && t.date >= plusJours(auj, -7)), publier = d.posts.filter(x => x.date === auj && x.statut !== 'publie')
  const usees = d.pieces.map(x => ({ x, km: compteur(x, d.activites, d.evenements) })).filter(({ x, km }) => etatPiece(km, x.seuil, m.margeAlerte) !== 'ok')
  return <main className="page">
    {but && <section className="hero"><p>{m.prenom}, plus que</p><h1><b>J-{ecartJours(auj, but.date!)}</b> avant {but.nom.replace(/^.*: /, '')}</h1><p>{dateLongue(but.date!)}{but.heure && `, ${+but.heure.slice(0, 2)} h`}</p><Profil d={d} auj={auj} but={but} /></section>}
    <MiseAJour /><CarteNotifs />
    {pause && <Bandeau ton="alerte"><b>{auj <= pause.fin ? `Pause en cours jusqu'au ${dateCourte(pause.fin)}.` : 'Reprise après ta pause.'}</b> Reprends progressivement{pause.medical ? ', et uniquement avec le feu vert de ton médecin.' : '.'}</Bandeau>}
    {p ? <section className="carte prochaine" data-type={p.type}><h2>Prochaine séance</h2><p className="quand">{dateLongue(p.date)} · {relatif(p.date, auj)}</p><h3>{p.titre}</h3>
      <p className="infos"><Pastille type={p.type} />{p.duree_min && <span>{p.duree_texte}</span>}{p.facultatif && <span className="badge">facultatif</span>}</p><p>{p.detail}</p><BlocTournage t={p.tournage} />
      <div className="actions">{p.type !== 'repos' && <a className="principal" href={`#/saisir/seance/${p.id}`}>Saisir la sortie</a>}<button className="secondaire" onClick={() => cocher(p, dire)}>Fait</button></div>
      {p.date > auj && <a className="lien" href={`#/plan/${p.id}`}>Voir ou déplacer la séance</a>}</section>
      : <section className="carte"><h2>Plan terminé</h2><p>Aucune séance à venir. Ajoute-en une ou importe un nouveau plan.</p><a className="secondaire" href="#/plan/nouvelle">Ajouter une séance</a></section>}
    {maison.map(t => <section className="carte" key={t.id}><h2>À filmer à la maison</h2><p className="quand">{dateLongue(t.date)} · {relatif(t.date, auj)}</p><p>{t.quoi}</p><p className="doux">Pour : {t.pour}</p>
      <button className="secondaire" onClick={async () => { await majMeta({ tournages: m.tournages!.map(x => x.id === t.id ? { ...x, fait: true } : x) }); dire('Tournage fait') }}>C'est filmé</button></section>)}
    {publier.length > 0 && <section className="carte"><h2>À publier aujourd'hui</h2><ul className="lignes">{publier.map(x => <li key={x.id}><a className="rang" href={`#/reseaux/${x.id}`}><span><b>{x.titre}</b><small>{x.format}{x.statut === 'a_confirmer' && ', à confirmer'}</small></span><Icone n="suite" t={20} /></a></li>)}</ul></section>}
    {sante && <Bandeau><b>{dateCourte(sante.date)}</b> : {sante.libelle}</Bandeau>}
    {longue && <Bandeau><b>Sortie de {longue.duree_texte} {relatif(longue.date, auj)}.</b> Prévois ton repas riche en glucides la veille{m.idees.veille.length > 0 && <>, par exemple : {m.idees.veille[ecartJours('2026-01-01', longue.date) % m.idees.veille.length]}</>}. <a href={`#/nutrition/ravito/${longue.id}`}>Préparer le ravito</a></Bandeau>}
    {usees.map(({ x, km }) => <Bandeau key={x.id} ton="alerte"><b>{x.nom}</b> : {texteEtat(km, x.seuil, m.margeAlerte)}. <a href="#/materiel">Voir</a></Bandeau>)}
    {depuis >= 14 && <Bandeau ton="alerte"><b>Sauvegarde à faire.</b> {m.dernierExport ? `La dernière date d'il y a ${depuis} jours.` : "Tu n'en as encore aucune."} <a href="#/plus/reglages">Sauvegarder</a></Bandeau>}
    <section><h2>Cette semaine {nS > 0 && <span>S{nS}{sem[0] && `, phase ${sem[0].phase}`}</span>}</h2>{sem.length ? <ul className="seances">{sem.map(s => <LigneSeance key={s.id} s={s} />)}</ul> : <p>Rien de prévu.</p>}</section>
    <section><h2>Progression</h2><div className="chiffres">
      <div><b>{compte.filter(s => s.fait).length}<small> / {compte.length}</small></b><span>séances faites sur la saison</span></div>
      <div><b>{nb(km('velo_dehors'))}<small> km</small></b><span>dehors en {moisNom(auj)}</span></div>
      <div><b>{nb(km('velo_ht'))}<small> km</small></b><span>home trainer en {moisNom(auj)}</span></div></div></section>
    {suivante && <a className="carte rang" href="#/plus/courses"><span><small>Prochaine course</small><b>{suivante.nom}</b></span><b>J-{ecartJours(auj, suivante.date!)}</b></a>}
  </main>
}
