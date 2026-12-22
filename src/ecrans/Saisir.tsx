import { useState } from 'react'
import { enregistrerActivite, nouvelId, supprimerActivite } from '../db'
import { allure, chrono, correspond, dureeTexte, estVeloSport, lire, nb, nbs, parHeure, proposerSeance, sportDe, totalGlucides, totalVolume, vitesse } from '../lib/calculs'
import { dateCourte, dateLongue, ecartJours } from '../lib/dates'
import { SPORTS } from '../lib/resume'
import type { Activite, LigneProduit, NutritionEffort, Seance, Sport } from '../types'
import { aller, Champ, Liste, Note, Page, revenir, useApp, Zone } from '../ui'

export function Saisir({ route }: { route: string[] }) {
  const { d } = useApp()
  if (route[0] === 'historique') return <Historique />
  const a = route[0] === 'modifier' ? d.activites.find(x => x.id === route[1]) : undefined
  if (route[0] === 'modifier' && !a) return <Historique />
  return <Formulaire a={a} s={route[0] === 'seance' ? d.seances.find(x => x.id === route[1]) : undefined} />
}
const t = (v: number | null | undefined) => (v == null ? '' : v.toLocaleString('fr-FR', { useGrouping: false }))

export function ChoixProduits({ lignes, set }: { lignes: LigneProduit[]; set: (l: LigneProduit[]) => void }) {
  const { d } = useApp()
  // Un produit supprimé de la bibliothèque reste visible sur les anciennes sorties.
  const tous = [...lignes.filter(l => !d.produits.some(p => p.id === l.produitId)).map(l => ({ id: l.produitId, nom: l.nom, glucides: l.glucides, volumeMl: l.volumeMl })), ...d.produits]
  if (!tous.length) return <p className="doux">Ta bibliothèque est vide. <a href="#/nutrition/produit/nouveau">Ajoute tes produits</a> avec les glucides lus sur l'emballage.</p>
  const change = (p: (typeof tous)[number], n: number) => {
    const l = lignes.find(x => x.produitId === p.id)
    set(n <= 0 ? lignes.filter(x => x !== l) : l ? lignes.map(x => (x === l ? { ...x, quantite: n } : x)) : [...lignes, { produitId: p.id, nom: p.nom, glucides: p.glucides, volumeMl: p.volumeMl, quantite: n }])
  }
  return <ul className="produits">{tous.map(p => { const q = lignes.find(l => l.produitId === p.id)?.quantite ?? 0
    return <li key={p.id}><span><b>{p.nom}</b><small>{nbs(p.glucides, 1)} g de glucides{p.volumeMl ? `, ${nb(p.volumeMl)} ml` : ''}</small></span>
      <div className="compte"><button type="button" aria-label={`Retirer ${p.nom}`} disabled={!q} onClick={() => change(p, q - 1)}>−</button><output>{q}</output><button type="button" aria-label={`Ajouter ${p.nom}`} onClick={() => change(p, q + 1)}>+</button></div></li> })}</ul>
}
function Formulaire({ a, s }: { a?: Activite; s?: Seance }) {
  const { d, auj, dire } = useApp()
  const dateInit = a ? a.date ?? '' : s && s.date < auj ? s.date : auj
  const [v, setV] = useState({
    date: dateInit, sport: a?.sport ?? (s ? sportDe(s) : 'velo_dehors' as Sport), h: a?.dureeMin ? t(Math.floor(a.dureeMin / 60)) : '', m: a?.dureeMin ? t(Math.round(a.dureeMin % 60 * 100) / 100) : '',
    km: t(a?.km), dplus: t(a?.dplus), watts: t(a?.watts), fc: t(a?.fc), ressenti: a?.ressenti ?? null, notes: a?.notes ?? '', veille: a?.repasVeille ?? '', matin: a?.repasMatin ?? '',
  })
  const n0 = a?.nutrition
  const [nut, setNut] = useState({ produits: n0?.produits ?? [], volume: t(n0?.volumeMl), boisson: n0?.boisson ?? 'eau', tolerance: n0?.tolerance ?? null, note: n0?.note ?? '' })
  // undefined : lien proposé automatiquement ; null ou id : choix de Jean.
  const [lien, setLien] = useState<string | null | undefined>(a ? a.seanceId : s?.id), [ouvert, setOuvert] = useState<boolean | null>(n0 ? true : null), [err, setErr] = useState('')
  const maj = (x: Partial<typeof v>) => { setV({ ...v, ...x }); setErr('') }
  const seanceId = lien === undefined ? proposerSeance(d.seances, v.date, v.sport)?.id ?? null : lien
  const mn = (lire(v.h) ?? 0) * 60 + (lire(v.m) ?? 0) || null, km = lire(v.km), velo = estVeloSport(v.sport), cap = v.sport === 'cap'
  const deplie = ouvert ?? (mn ?? 0) >= 90
  const nutrition: NutritionEffort = { produits: nut.produits, volumeMl: lire(nut.volume), boisson: nut.boisson, tolerance: nut.tolerance, note: nut.note }
  const g = totalGlucides(nut.produits), ml = totalVolume(nutrition), al = allure(mn, km), vi = vitesse(mn, km)
  const choix = d.seances.filter(x => x.id === seanceId || (v.date && x.type !== 'repos' && !x.saute && Math.abs(ecartJours(x.date, v.date)) <= 7 && correspond(v.sport, x)))
  const ravito = seanceId ? d.meta.ravitos[seanceId] : undefined
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault()
    for (const [nom, x] of [['La durée', v.h], ['La durée', v.m], ['La distance', v.km], ['Le D+', v.dplus], ['La puissance', v.watts], ['La FC', v.fc], ['Le volume bu', nut.volume]])
      if (x.trim() && lire(x) == null) return setErr(`${nom} doit être un nombre, par exemple 40 ou 40,25.`)
    if (!a?.importee && !mn && !km) return setErr('Indique au moins une durée ou une distance.')
    if (velo && !km) return setErr("Indique la distance : elle sert à suivre l'usure de ta transmission.")
    const rempli = nut.produits.length || nutrition.volumeMl != null || nut.tolerance || nut.note
    await enregistrerActivite({
      id: a?.id ?? nouvelId('a'), date: v.date || null, sport: v.sport, seanceId, dureeMin: mn, km, dplus: lire(v.dplus), watts: velo ? lire(v.watts) : null, fc: lire(v.fc),
      ressenti: v.ressenti, notes: v.notes, nutrition: rempli ? nutrition : null, repasVeille: v.veille, repasMatin: v.matin, importee: a?.importee ?? false, ordre: a?.ordre ?? Date.now(),
    })
    dire(a ? 'Sortie modifiée' : seanceId ? 'Sortie enregistrée, séance cochée' : 'Sortie enregistrée')
    if (a) revenir('saisir/historique'); else aller('saisir/historique')
  }
  return <Page titre={a ? 'Modifier la sortie' : 'Saisir une sortie'} retour={a ? 'saisir/historique' : undefined} action={!a && <a className="petit" href="#/saisir/historique">Historique</a>}>
    <form onSubmit={envoyer}>
      <section className="carte">
        <fieldset className="champ sports"><legend>Sport</legend><div>{(Object.keys(SPORTS) as Sport[]).map(x => <button type="button" key={x} aria-pressed={v.sport === x} onClick={() => { maj({ sport: x }); if (!s && !a) setLien(undefined) }}>{SPORTS[x]}</button>)}</div></fieldset>
        <Champ l="Date" type="date" required={!a?.importee} max={auj} value={v.date} onChange={e => { maj({ date: e.target.value }); if (!s && !a) setLien(undefined) }} aide={a?.importee && !v.date ? 'Sortie importée du tableur, sans date connue.' : undefined} />
        <div className="deux"><Champ l="Heures" unite="h" inputMode="numeric" value={v.h} onChange={e => maj({ h: e.target.value })} /><Champ l="Minutes" unite="min" inputMode="decimal" value={v.m} onChange={e => maj({ m: e.target.value })} /></div>
        {v.sport !== 'renfo' && <div className="deux"><Champ l="Distance" unite="km" inputMode="decimal" value={v.km} onChange={e => maj({ km: e.target.value })} />{v.sport !== 'natation' && <Champ l="Dénivelé" unite="m" inputMode="numeric" value={v.dplus} onChange={e => maj({ dplus: e.target.value })} />}</div>}
        {velo && vi && <p className="calcul">Vitesse moyenne <b>{nb(vi, 1)} km/h</b></p>}{cap && al && <p className="calcul">Allure moyenne <b>{chrono(al)} /km</b></p>}
        <div className="deux">{velo && <Champ l="Puissance moyenne" unite="W" inputMode="numeric" value={v.watts} onChange={e => maj({ watts: e.target.value })} />}<Champ l="FC moyenne" unite="bpm" inputMode="numeric" value={v.fc} onChange={e => maj({ fc: e.target.value })} /></div>
        <Note l="Ressenti sur 10" max={10} v={v.ressenti} set={n => maj({ ressenti: n })} />
        <Liste l="Séance du plan" value={seanceId ?? ''} onChange={e => setLien(e.target.value || null)} options={[['', 'Aucune, sortie hors plan'], ...choix.map(x => [x.id, `${dateCourte(x.date)} : ${x.titre}`] as [string, string])]} />
        <Zone l="Notes" value={v.notes} onChange={e => maj({ notes: e.target.value })} />
      </section>
      <details className="carte" open={deplie} onToggle={e => { if (e.currentTarget.open !== deplie) setOuvert(e.currentTarget.open) }}><summary>Nutrition pendant l'effort</summary>
        {ravito && !nut.produits.length && <button type="button" className="secondaire" onClick={() => setNut({ ...nut, produits: d.produits.filter(p => ravito[p.id]).map(p => ({ produitId: p.id, nom: p.nom, glucides: p.glucides, volumeMl: p.volumeMl, quantite: ravito[p.id] })) })}>Reprendre le ravito prévu</button>}
        <ChoixProduits lignes={nut.produits} set={produits => setNut({ ...nut, produits })} />
        <div className="deux"><Champ l="Volume bu au total" unite="ml" inputMode="numeric" value={nut.volume} placeholder={ml && !nut.volume ? t(ml) : ''} onChange={e => setNut({ ...nut, volume: e.target.value })} />
          <Liste l="Boisson" value={nut.boisson} onChange={e => setNut({ ...nut, boisson: e.target.value })} options={[['eau', 'Eau'], ["boisson d'effort", "Boisson d'effort"], ['électrolytes', 'Électrolytes']]} /></div>
        {(g > 0 || ml > 0) && <p className="calcul">{g > 0 && <><b>{nb(g)} g</b> de glucides{mn && <>, soit <b>{nb(parHeure(g, mn)!)} g/h</b></>}<br /></>}{ml > 0 && <><b>{nb(ml)} ml</b> bus{mn && <>, soit <b>{nb(parHeure(ml, mn)!)} ml/h</b></>}</>}</p>}
        <Note l="Tolérance digestive (1 : mal passé, 5 : parfait)" max={5} v={nut.tolerance} set={n => setNut({ ...nut, tolerance: n })} />
        <Champ l="Remarque sur le ventre" value={nut.note} onChange={e => setNut({ ...nut, note: e.target.value })} /></details>
      <details className="carte" open={!!(a?.repasVeille || a?.repasMatin)}><summary>Repas avant la sortie</summary>
        <datalist id="veille">{d.meta.idees.veille.map(x => <option key={x} value={x} />)}</datalist><datalist id="matin">{d.meta.idees.matin.map(x => <option key={x} value={x} />)}</datalist>
        <Champ l="La veille au soir" list="veille" value={v.veille} onChange={e => maj({ veille: e.target.value })} /><Champ l="Le matin" list="matin" value={v.matin} onChange={e => maj({ matin: e.target.value })} /></details>
      {err && <p className="erreur" role="alert">{err}</p>}
      <button className="principal large">Enregistrer</button>
      {a && <button type="button" className="danger large" onClick={async () => { if (confirm('Supprimer cette sortie ? Ses kilomètres seront retirés des compteurs.')) { revenir('saisir/historique'); await supprimerActivite(a); dire('Sortie supprimée') } }}>Supprimer la sortie</button>}
    </form></Page>
}
function Historique() {
  const { d } = useApp(), [q, setQ] = useState(''), norme = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const l = d.activites.map(a => ({ a, titre: d.seances.find(s => s.id === a.seanceId)?.titre })).filter(({ a, titre }) => norme([a.date ? dateLongue(a.date) : 'sans date', SPORTS[a.sport], titre, a.notes, a.importee ? 'importée' : ''].join(' ')).includes(norme(q)))
  return <Page titre="Historique" retour="saisir" action={<a className="petit" href="#/saisir">Saisir</a>}>
    <Champ l="Rechercher" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="mars, Zwift, sortie longue…" />
    {!l.length && <p>Aucune sortie trouvée.</p>}
    <ul className="seances">{l.map(({ a, titre }) => { const al = a.sport === 'cap' && allure(a.dureeMin, a.km)
      return <li className="seance" key={a.id} data-type={{ velo_dehors: 'velo_route', velo_ht: 'velo_ht', cap: 'course_a_pied', natation: 'bonus', renfo: 'bonus' }[a.sport]}><a href={`#/saisir/modifier/${a.id}`}>
        <span className="quand">{a.date ? dateCourte(a.date) : `sortie n° ${a.ordre}, sans date`}</span><strong>{titre ?? SPORTS[a.sport]}</strong>
        <span className="infos">{[titre && SPORTS[a.sport], a.km != null && `${nbs(a.km)} km`, a.dureeMin && dureeTexte(a.dureeMin), a.dplus != null && `${nb(a.dplus)} m D+`, a.watts && `${a.watts} W`, al && `${chrono(al)} /km`].filter(Boolean).map(x => <span key={x as string}>{x}</span>)}{a.importee && <span className="badge">importée</span>}</span></a></li> })}</ul></Page>
}
