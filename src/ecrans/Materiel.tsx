import { useState } from 'react'
import { changerPiece, db, nouvelId } from '../db'
import { compteur, dernierChangement, etatPiece, lire, nb, nbs, projection, texteEtat } from '../lib/calculs'
import { dateLongue } from '../lib/dates'
import type { Piece } from '../types'
import { Bandeau, Champ, Liste, Page, useApp } from '../ui'

function CartePiece({ p }: { p: Piece }) {
  const { d, auj, dire } = useApp(), m = d.meta, [mode, setMode] = useState<'' | 'mesure' | 'change' | 'seuil'>(''), [date, setDate] = useState(auj), [note, setNote] = useState(''), [usure, setUsure] = useState('0'), [seuil, setSeuil] = useState(String(p.seuil))
  const km = compteur(p, d.activites, d.evenements), ch = dernierChangement(p, d.evenements), etat = etatPiece(km, p.seuil, m.margeAlerte)
  const proj = projection(p, km, d.seances, d.courses, auj, m.vitesseDehors, m.vitesseHt), mes = d.evenements.find(e => e.pieceId === p.id && e.type === 'mesure' && (!ch || e.date >= ch.date))
  const fin = (t: string) => { setMode(''); setNote(''); dire(t) }, base = p.id === 'chaine' || p.id === 'cassette'
  return <section className="carte piece" data-etat={etat}><h2>{p.nom}<span>{p.compte === 'toutes' ? 'dehors et home trainer' : 'dehors seulement'}</span></h2>
    <p className="km"><b>{nb(km, 1)}</b> km sur {nb(p.seuil)}</p>
    <div className="jauge" role="img" aria-label={`${nb(km, 1)} km sur ${nb(p.seuil)}`}><i style={{ width: `${Math.min(100, (km / p.seuil) * 100)}%` }} /></div>
    <p><b>{texteEtat(km, p.seuil, m.margeAlerte)}</b></p>
    <p className="doux">{etat === 'controler' ? '' : proj ? `Seuil atteint vers le ${dateLongue(proj)}, selon ton plan. ` : 'Seuil non atteint avant la fin du plan. '}{ch && `En place depuis le ${dateLongue(ch.date)}.`}{mes && ` Dernière mesure : ${nbs(mes.usure!)} %${mes.usure! >= 0.75 ? ' ou plus' : ''} le ${dateLongue(mes.date)}.`}</p>
    {mode === '' && <div className="actions">{(p.id === 'chaine' || p.id === 'cassette') && <button className="secondaire" onClick={() => setMode('mesure')}>J'ai mesuré l'usure</button>}<button className="secondaire" onClick={() => setMode('change')}>{p.id === 'chaine' ? "J'ai changé la chaîne" : p.id === 'cassette' ? "J'ai changé la cassette" : "J'ai changé la pièce"}</button><button className="lien" onClick={() => setMode('seuil')}>Modifier le seuil</button></div>}
    {mode === 'mesure' && <form onSubmit={async e => { e.preventDefault(); await db.evenements.add({ id: nouvelId('e'), pieceId: p.id, type: 'mesure', date, usure: +usure, note, exclus: [] }); fin('Mesure enregistrée') }}>
      <Liste l="Usure lue sur l'indicateur" value={usure} onChange={e => setUsure(e.target.value)} options={[['0', '0 %'], ['0.25', '0,25 %'], ['0.5', '0,5 %'], ['0.75', '0,75 % ou plus']]} /><Champ l="Date" type="date" required max={auj} value={date} onChange={e => setDate(e.target.value)} />
      <div className="actions"><button className="principal">Enregistrer la mesure</button><button type="button" className="secondaire" onClick={() => setMode('')}>Annuler</button></div></form>}
    {mode === 'change' && <form onSubmit={async e => { e.preventDefault(); await changerPiece(p.id, date, note); fin('Compteur remis à zéro') }}>
      <Champ l="Date du changement" type="date" required max={auj} min={ch?.date} value={date} onChange={e => setDate(e.target.value)} /><Champ l="Note" value={note} onChange={e => setNote(e.target.value)} placeholder="Modèle, prix, atelier…" />
      <p className="doux">Le compteur repart de cette date. Les sorties déjà saisies ce jour-là comptent pour l'ancienne pièce.</p>
      <div className="actions"><button className="principal">Remettre à zéro</button><button type="button" className="secondaire" onClick={() => setMode('')}>Annuler</button></div></form>}
    {mode === 'seuil' && <form onSubmit={async e => { e.preventDefault(); const n = lire(seuil); if (n) { await db.pieces.update(p.id, { seuil: n }); fin('Seuil modifié') } }}>
      <Champ l="Contrôler à partir de" unite="km" inputMode="numeric" value={seuil} onChange={e => setSeuil(e.target.value)} />
      <div className="actions"><button className="principal" disabled={!lire(seuil)}>Enregistrer</button><button type="button" className="secondaire" onClick={() => setMode('')}>Annuler</button>{!base && <button type="button" className="danger" onClick={async () => { if (confirm(`Supprimer « ${p.nom} » et son historique ?`)) { await db.evenements.where('pieceId').equals(p.id).delete(); await db.pieces.delete(p.id) } }}>Supprimer</button>}</div></form>}
  </section>
}
export function Materiel() {
  const { d, auj, dire } = useApp(), [aj, setAj] = useState(false), [v, setV] = useState({ nom: '', compte: 'dehors' as Piece['compte'], seuil: '', date: auj })
  return <Page titre="Matériel">{d.pieces.map(p => <CartePiece key={p.id} p={p} />)}
    <Bandeau>{d.meta.repereUsure}</Bandeau><Bandeau>Pas de transmission neuve la semaine de la course : si changement, au plus tard mi-avril pour la tester pendant la répétition générale du 17 avril.</Bandeau>
    {!aj ? <button className="secondaire large" onClick={() => setAj(true)}>Suivre une autre pièce (pneus, plaquettes…)</button> :
      <form className="carte" onSubmit={async e => { e.preventDefault(); const id = nouvelId('pc'), s = lire(v.seuil); if (!s) return
        const exclus: string[] = []; await db.transaction('rw', db.pieces, db.evenements, async () => { await db.pieces.add({ id, nom: v.nom.trim(), compte: v.compte, seuil: s, ordre: Date.now() }); await db.evenements.bulkAdd([
          // Les sorties importées sans date ne doivent pas compter pour une pièce montée après elles.
          { id: nouvelId('e0'), pieceId: id, type: 'changement', date: '2000-01-01', usure: null, note: '', exclus }, { id: nouvelId('e1'), pieceId: id, type: 'changement', date: v.date, usure: null, note: 'Début du suivi', exclus }]) }); setAj(false); dire('Pièce ajoutée') }}>
        <h2>Nouvelle pièce</h2><Champ l="Nom" required value={v.nom} onChange={e => setV({ ...v, nom: e.target.value })} placeholder="Pneu arrière" />
        <Liste l="Kilomètres comptés" value={v.compte} onChange={e => setV({ ...v, compte: e.target.value as Piece['compte'] })} options={[['dehors', 'Sorties dehors seulement'], ['toutes', 'Dehors et home trainer']]} />
        <Champ l="Contrôler à partir de" unite="km" required inputMode="numeric" value={v.seuil} onChange={e => setV({ ...v, seuil: e.target.value })} /><Champ l="Montée le" type="date" required max={auj} value={v.date} onChange={e => setV({ ...v, date: e.target.value })} />
        <div className="actions"><button className="principal" disabled={!lire(v.seuil)}>Ajouter la pièce</button><button type="button" className="secondaire" onClick={() => setAj(false)}>Annuler</button></div></form>}
    <section><h2>Historique</h2><ul className="lignes">{d.evenements.filter(e => e.date > '2000-01-01').map(e => <li key={e.id}><span><b>{d.pieces.find(p => p.id === e.pieceId)?.nom}</b> {e.type === 'mesure' ? `mesurée à ${nbs(e.usure!)} %${e.usure! >= 0.75 ? ' ou plus' : ''}` : e.note === 'Début du suivi' ? 'suivie' : 'changée'}<small>{dateLongue(e.date)}{e.note && e.note !== 'Début du suivi' && `, ${e.note}`}</small></span>
      {!e.id.startsWith('e0') && !e.id.startsWith('e1') && !e.id.startsWith('ev0') && <button className="petit" onClick={() => { if (confirm('Supprimer cette ligne ?')) db.evenements.delete(e.id) }}>Supprimer</button>}</li>)}</ul></section></Page>
}
