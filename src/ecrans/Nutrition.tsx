import { useState } from 'react'
import { db, majMeta, nouvelId } from '../db'
import { besoins, dureeTexte, estVelo, lire, nb, nbs, parHeure, totalGlucides, totalVolume } from '../lib/calculs'
import { dateCourte, jourMois } from '../lib/dates'
import type { Produit } from '../types'
import { Champ, Graphe, Liste, Page, revenir, useApp, Zone } from '../ui'
import { ChoixProduits } from './Saisir'
const CATS = ['compote', 'pâte de fruits', 'gel', 'barre', 'banane', "boisson d'effort", 'autre']
const maj1 = (x: string) => x[0].toUpperCase() + x.slice(1)

export function Nutrition({ route }: { route: string[] }) {
  const { d } = useApp()
  if (route[0] === 'produit') return <FormProduit p={d.produits.find(x => x.id === route[1])} />
  if (route[0] === 'ravito') return <Ravito id={route[1]} />
  if (route[0] === 'idees') return <Idees />
  return <Tableau />
}
function Tableau() {
  const { d } = useApp(), [oeufs, setOeufs] = useState(false)
  const suivi = d.activites.filter(a => a.nutrition && a.date && (a.dureeMin ?? 0) >= 90).reverse().slice(-12)
  const pts = (f: (n: NonNullable<(typeof suivi)[0]['nutrition']>) => number) => suivi.filter(a => f(a.nutrition!) > 0).map(a => ({ label: jourMois(a.date!), v: parHeure(f(a.nutrition!), a.dureeMin)!, sous: a.nutrition!.tolerance ? `ventre ${a.nutrition!.tolerance}/5` : undefined }))
  const soir = d.meta.idees.veille.filter(x => !oeufs || !/omelette|(œ|oe)ufs? (au|dur|broui|coque)|quiche|frittata/i.test(x))
  return <Page titre="Nutrition">
    <a className="principal large" href="#/nutrition/ravito">Préparer le ravito d'une sortie</a>
    <section className="carte"><h2>Mes produits <a className="petit" href="#/nutrition/produit/nouveau">Ajouter</a></h2>
      {d.produits.length ? <ul className="lignes">{d.produits.map(p => <li key={p.id}><a className="rang" href={`#/nutrition/produit/${p.id}`}><span><b>{p.nom}</b><small>{maj1(p.categorie)}{p.volumeMl ? `, ${nb(p.volumeMl)} ml` : ''}{p.note && `, ${p.note}`}</small></span><b>{nbs(p.glucides, 1)} g</b></a></li>)}</ul> : <p className="doux">Ajoute tes compotes, gels et boissons avec les glucides lus sur l'emballage. Tu les retrouveras quand tu saisis une sortie.</p>}</section>
    <section className="carte"><h2>Pendant l'effort</h2><ul className="puces">{d.meta.reperesEffort.map(x => <li key={x}>{x}</li>)}</ul></section>
    <section className="carte"><h2>Est-ce que ton ventre s'habitue ?</h2>{suivi.length ? <>
      <Graphe titre="Glucides par heure" forme="barres" reperes={[30, 60, 90]} points={pts(n => totalGlucides(n.produits))} format={v => `${nb(v)} g/h`} />
      <Graphe titre="Boisson par heure" forme="barres" reperes={[500, 750]} points={pts(totalVolume)} format={v => `${Math.round(v)} ml/h`} />
      <details><summary>Voir en tableau</summary><table><thead><tr><th>Date</th><th>g/h</th><th>ml/h</th><th>Ventre</th></tr></thead><tbody>{suivi.map(a => <tr key={a.id}><td>{dateCourte(a.date!)}</td><td>{nb(parHeure(totalGlucides(a.nutrition!.produits), a.dureeMin)!)}</td><td>{totalVolume(a.nutrition!) > 0 ? nb(parHeure(totalVolume(a.nutrition!), a.dureeMin)!) : 'non noté'}</td><td>{a.nutrition!.tolerance ? `${a.nutrition!.tolerance}/5` : ''}</td></tr>)}</tbody></table></details></>
      : <p className="doux">Les graphiques apparaîtront après ta première sortie d'au moins 1 h 30 avec la nutrition remplie.</p>}</section>
    <section className="carte"><h2>Idées de repas <a className="petit" href="#/nutrition/idees">Modifier</a></h2>
      <h3>Veille au soir</h3><label className="coche"><input type="checkbox" checked={oeufs} onChange={e => setOeufs(e.target.checked)} /> J'ai mangé des œufs ce matin</label><ul className="puces">{soir.map(x => <li key={x}>{x}</li>)}</ul>
      <h3>Matin avant la sortie</h3><ul className="puces">{d.meta.idees.matin.map(x => <li key={x}>{x}</li>)}</ul>
      <details><summary>Mes préférences</summary><ul className="puces">{d.meta.preferences.map(x => <li key={x}>{x}</li>)}</ul></details></section></Page>
}
function FormProduit({ p }: { p?: Produit }) {
  const { dire } = useApp(), [v, setV] = useState({ nom: p?.nom ?? '', categorie: p?.categorie ?? 'compote', g: p ? nbs(p.glucides) : '', ml: p?.volumeMl ? String(p.volumeMl) : '', note: p?.note ?? '' })
  const maj = (x: Partial<typeof v>) => setV({ ...v, ...x })
  return <Page titre={p ? 'Modifier le produit' : 'Nouveau produit'} retour="nutrition"><form className="carte" onSubmit={async e => { e.preventDefault(); await db.produits.put({ id: p?.id ?? nouvelId('pr'), nom: v.nom.trim(), categorie: v.categorie, glucides: lire(v.g)!, volumeMl: lire(v.ml), note: v.note }); dire('Produit enregistré'); revenir('nutrition') }}>
    <Champ l="Nom" required value={v.nom} onChange={e => maj({ nom: e.target.value })} /><Liste l="Catégorie" value={v.categorie} onChange={e => maj({ categorie: e.target.value })} options={CATS.map(c => [c, maj1(c)])} />
    <Champ l="Glucides par unité" unite="g" required inputMode="decimal" value={v.g} onChange={e => maj({ g: e.target.value })} aide="Lis la valeur sur l'emballage, pour une unité (une gourde, un gel, un bidon)." />
    {v.categorie === "boisson d'effort" && <Champ l="Volume par unité" unite="ml" inputMode="numeric" value={v.ml} onChange={e => maj({ ml: e.target.value })} />}
    <Champ l="Note" value={v.note} onChange={e => maj({ note: e.target.value })} /><button className="principal" disabled={!v.nom.trim() || lire(v.g) == null}>Enregistrer</button>
    {p && <button type="button" className="danger" onClick={async () => { if (confirm(`Supprimer « ${p.nom} » ? Tes anciennes sorties gardent leurs valeurs.`)) { revenir('nutrition'); await db.produits.delete(p.id); dire('Produit supprimé') } }}>Supprimer</button>}</form></Page>
}
function Ravito({ id }: { id?: string }) {
  const { d, auj } = useApp(), poss = d.seances.filter(s => estVelo(s) && !s.fait && !s.saute && s.date >= auj && (s.type === 'competition' || (s.duree_min ?? 0) >= 90))
  const [sid, setSid] = useState(id ?? poss[0]?.id ?? ''), s = poss.find(x => x.id === sid), [h, setH] = useState('')
  if (!poss.length) return <Page titre="Ravito" retour="nutrition"><p>Aucune sortie d'au moins 1 h 30 à venir dans le plan.</p></Page>
  const mn = lire(h) ? lire(h)! * 60 : s?.duree_min ?? null, b = mn ? besoins(mn) : null, q = d.meta.ravitos[sid] ?? {}
  const lignes = d.produits.filter(p => q[p.id]).map(p => ({ produitId: p.id, nom: p.nom, glucides: p.glucides, volumeMl: p.volumeMl, quantite: q[p.id] })), g = totalGlucides(lignes)
  return <Page titre="Ravito" retour="nutrition"><section className="carte"><Liste l="Sortie" value={sid} onChange={e => { setSid(e.target.value); setH('') }} options={poss.map(x => [x.id, `${dateCourte(x.date)} : ${x.titre}${x.duree_min ? ` (${x.duree_texte})` : ''}`])} />
    {s && !s.duree_min && <Champ l="Durée que tu estimes" unite="h" inputMode="decimal" value={h} onChange={e => setH(e.target.value)} aide="Le plan ne donne pas de durée pour cette course." />}
    {b && <><p>Pour {dureeTexte(mn!)}, emporte :</p><div className="chiffres deuxcol"><div><b>{b.gMin} à {b.gMax}<small> g</small></b><span>de glucides</span></div><div><b>{nb(b.mlMin / 1000, 1)} à {nb(b.mlMax / 1000, 1)}<small> l</small></b><span>de boisson</span></div></div>
      <p className="doux">Repères : 30 à {b.long ? 90 : 60} g/h, 500 à 750 ml/h.{b.long && ' Au-delà de 60 g/h, seulement si ton ventre suit.'}</p></>}</section>
    <section className="carte"><h2>Ce que j'emporte</h2><ChoixProduits lignes={lignes} set={l => majMeta({ ravitos: { ...d.meta.ravitos, [sid]: Object.fromEntries(l.map(x => [x.produitId, x.quantite])) } })} />
      {g > 0 && <p className="calcul"><b>{nb(g)} g</b> de glucides{mn && <>, soit <b>{nb(parHeure(g, mn)!)} g/h</b></>}{b && g < b.gMin && <><br />Il manque {nb(b.gMin - g)} g pour atteindre le minimum conseillé.</>}</p>}</section></Page>
}
function Idees() {
  const { d, dire } = useApp(), [a, setA] = useState(d.meta.idees.veille.join('\n')), [b, setB] = useState(d.meta.idees.matin.join('\n')), l = (x: string) => x.split('\n').map(y => y.trim()).filter(Boolean)
  return <Page titre="Idées de repas" retour="nutrition"><form className="carte" onSubmit={async e => { e.preventDefault(); await majMeta({ idees: { veille: l(a), matin: l(b) } }); dire('Idées enregistrées'); revenir('nutrition') }}><p className="doux">Une idée par ligne.</p>
    <Zone l="Veille au soir" rows={7} value={a} onChange={e => setA(e.target.value)} /><Zone l="Matin avant la sortie" rows={6} value={b} onChange={e => setB(e.target.value)} /><button className="principal">Enregistrer</button></form></Page>
}
