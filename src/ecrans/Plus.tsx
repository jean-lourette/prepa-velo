import { useState } from 'react'
import { db, exporter, importer, importerPlan, initialiser, majMeta, nouvelId } from '../db'
import { allure, chrono, lire, lireChrono, nbs, plageZone } from '../lib/calculs'
import { dateLongue, ecartJours, jourMois } from '../lib/dates'
import { departLocal, ouvrir } from '../lib/ouverture'
import { resume } from '../lib/resume'
import type { Course } from '../types'
import { Bandeau, Champ, Graphe, Icone, Liste, Page, revenir, useApp, Zone } from '../ui'
import { Installation, lireFichier } from './Bienvenue'

const MENU: [string, string, string, () => React.ReactNode][] = [
  ['courses', 'Courses', 'Dates, objectifs et résultats', () => <Courses />], ['allures', 'Allures course à pied', 'Calculées depuis ton 5 km', () => <Allures />], ['zones', 'Zones vélo', 'Tes watts par zone', () => <Zones />],
  ['tests', 'Tests', 'FTP et 5 km', () => <Tests />], ['emploi', "Mode d'emploi", 'Les règles du plan', () => <Emploi />], ['installer', "Installer l'appli", 'Sur iPhone et Android', () => <Page titre="Installer l'appli" retour="plus"><Installation /></Page>],
  ['reglages', 'Réglages et sauvegarde', 'Export, import, résumé pour Claude', () => <Reglages />]]
export function Plus({ route }: { route: string[] }) {
  const { d } = useApp()
  if (route[0] === 'course') return <FormCourse c={d.courses.find(c => c.id === route[1])} />
  const m = MENU.find(x => x[0] === route[0])
  if (m) return m[3]()
  return <Page titre="Plus"><ul className="lignes carte"><li><a className="rang" href="#/echange"><span><b>Échange avec Claude</b><small>Parler ou écrire pour ajuster ton plan</small></span><Icone n="suite" t={20} /></a></li>{MENU.map(([id, t, s]) => <li key={id}><a className="rang" href={`#/plus/${id}`}><span><b>{t}</b><small>{s}</small></span><Icone n="suite" t={20} /></a></li>)}</ul></Page>
}
const STATUTS: Record<Course['statut'], string> = { inscrit: 'Inscrit', envisage: 'Envisagé', a_confirmer: 'À confirmer', annule: 'Annulé' }
function Courses() {
  const { d, auj } = useApp()
  return <Page titre="Courses" retour="plus" action={<a className="petit" href="#/plus/course/nouvelle">Ajouter</a>}>{d.courses.map(c => <a className="carte course" key={c.id} href={`#/plus/course/${c.id}`} data-annule={c.statut === 'annule' || undefined}>
    <span className="rang"><b>{c.nom}</b>{c.date && c.date >= auj && <b className="compteur">J-{ecartJours(auj, c.date)}</b>}</span><span>{c.date_texte}</span><span className="doux">{c.format}</span>
    <span className="infos"><span className="badge">{STATUTS[c.statut]}</span><span className="badge">Priorité {c.priorite}</span></span><span>Objectif : {c.objectif}</span>{c.resultat_temps && <span><b>Résultat : {c.resultat_temps}</b>{c.resultat_classement && `, ${c.resultat_classement}`}</span>}</a>)}</Page>
}
function FormCourse({ c }: { c?: Course }) {
  const { dire } = useApp(), [v, setV] = useState<Course>(c ?? { id: '', nom: '', date: null, date_texte: '', format: '', statut: 'envisage', priorite: 'C', objectif: '', notes: '' })
  const maj = (x: Partial<Course>) => setV({ ...v, ...x }), ch = (k: keyof Course) => ({ value: (v[k] as string) ?? '', onChange: (e: { target: { value: string } }) => maj({ [k]: e.target.value }) })
  return <Page titre={c ? 'Modifier la course' : 'Ajouter une course'} retour="plus/courses"><form className="carte" onSubmit={async e => { e.preventDefault(); await db.courses.put({ ...v, id: c?.id ?? nouvelId('c'), date_texte: v.date_texte || (v.date ? dateLongue(v.date) : 'Date à définir') }); dire('Course enregistrée'); revenir('plus/courses') }}>
    <Champ l="Nom" required {...ch('nom')} /><Champ l="Date" type="date" value={v.date ?? ''} onChange={e => maj({ date: e.target.value || null, date_texte: e.target.value ? dateLongue(e.target.value) : '' })} /><Champ l="Format" {...ch('format')} />
    <div className="deux"><Liste l="Statut" {...ch('statut')} options={Object.entries(STATUTS)} /><Liste l="Priorité" {...ch('priorite')} options={['A', 'B', 'C'].map(x => [x, x])} /></div>
    <Champ l="Objectif" {...ch('objectif')} /><Zone l="Notes" {...ch('notes')} /><h2>Résultat</h2><div className="deux"><Champ l="Temps" {...ch('resultat_temps')} placeholder="1:09:45" /><Champ l="Classement" {...ch('resultat_classement')} /></div><Zone l="Comment ça s'est passé" {...ch('resultat_notes')} />
    {v.source && <a className="lien" href={v.source} target="_blank" rel="noreferrer">Site officiel</a>}
    <button className="principal">Enregistrer</button>{c && <button type="button" className="danger" onClick={async () => { if (confirm(`Supprimer « ${c.nom} » ?`)) { revenir('plus/courses'); await db.courses.delete(c.id) } }}>Supprimer</button>}</form></Page>
}
const Histo5k = () => { const { d } = useApp(); return d.tests5k.length ? <section className="carte"><h2>Tes 5 km</h2><Graphe titre="Temps sur 5 km" forme="ligne" points={d.tests5k.map(t => ({ label: jourMois(t.date), v: t.secondes, sous: t.origine }))} format={chrono} />
  <ul className="lignes">{[...d.tests5k].reverse().map(t => <li key={t.id}><span><b>{chrono(t.secondes)}</b><small>{dateLongue(t.date)}, {t.origine}</small></span><button className="petit" onClick={() => { if (confirm('Supprimer ce 5 km ?')) db.tests5k.delete(t.id) }}>Supprimer</button></li>)}</ul></section> : null }
const HistoFtp = () => { const { d } = useApp(); return d.ftps.length ? <section className="carte"><h2>Tes FTP</h2><Graphe titre="FTP" forme="ligne" points={d.ftps.map(t => ({ label: jourMois(t.date), v: t.ftp, sous: t.methode }))} format={v => `${Math.round(v)} W`} />
  <ul className="lignes">{[...d.ftps].reverse().map(t => <li key={t.id}><span><b>{t.ftp} W</b><small>{dateLongue(t.date)}, {t.methode}</small></span><button className="petit" onClick={() => { if (confirm('Supprimer cette FTP ?')) db.ftps.delete(t.id) }}>Supprimer</button></li>)}</ul></section> : null }

function Allures() {
  const { d, dire } = useApp(), m = d.meta, [r, setR] = useState(chrono(m.ref5k)), sec = lireChrono(r), base = (sec ?? m.ref5k) / 5
  return <Page titre="Allures" retour="plus"><form className="carte" onSubmit={async e => { e.preventDefault(); if (sec) { await majMeta({ ref5k: sec }); dire('Référence enregistrée') } }}><Champ l="Ton 5 km de référence (min:s)" value={r} onChange={e => setR(e.target.value)} placeholder="32:30" />
    {sec ? <p className="calcul">Soit <b>{chrono(allure(sec / 60, 5)!)} /km</b></p> : <p className="erreur">Écris le temps sous la forme 32:30.</p>}{sec && sec !== m.ref5k ? <button className="principal">Enregistrer</button> : null}</form>
    <section className="carte"><h2>Tes allures</h2><ul className="lignes">{m.coefficients.map(c => <li key={c.allure}><span><b>{c.allure}</b><small>{c.ressenti}. {c.usage}.</small></span><b className="val">{chrono(base * c.min)}{c.max !== c.min && ` à ${chrono(base * c.max)}`}</b></li>)}</ul></section>
    <section className="carte"><h2>En face</h2><ul className="lignes"><li><span><b>EF que tu as déclarée</b></span><b className="val">{m.efDeclaree}</b></li>{m.objectifs.map(o => <li key={o.nom}><span><b>{o.nom}</b><small>en {chrono(o.secondes)}</small></span><b className="val">{chrono(o.secondes / o.km)} /km</b></li>)}</ul></section>
    <Bandeau>En endurance fondamentale, tu dois pouvoir parler sans souffler : c'est le ressenti qui tranche.</Bandeau><p className="doux">{m.noteAllures}</p><Histo5k /></Page>
}
function Zones() {
  const { d, auj, dire } = useApp(), m = d.meta, [f, setF] = useState(String(m.ftp)), n = lire(f), ftp = n && n > 40 ? Math.round(n) : m.ftp
  return <Page titre="Zones vélo" retour="plus"><form className="carte" onSubmit={async e => { e.preventDefault(); await majMeta({ ftp, ftpStatut: 'Saisie à la main' }); await db.ftps.add({ id: nouvelId('f'), date: auj, ftp, methode: 'saisie à la main' }); dire('FTP enregistrée') }}><Champ l="Ta FTP" unite="W" inputMode="numeric" value={f} onChange={e => setF(e.target.value)} aide={m.ftpStatut} />{ftp !== m.ftp && <button className="principal">Enregistrer {ftp} W</button>}</form>
    <section className="carte"><h2>Tes zones</h2><ul className="lignes">{m.zones.map(z => <li key={z.code}><span><b>{z.code} · {z.nom}</b><small>{z.ressenti}. {z.usage}.</small></span><b className="val">{plageZone(ftp, z)}</b></li>)}</ul></section>
    <section className="carte"><h2>En course</h2><ul className="lignes">{m.reperesCourses.map(z => <li key={z.situation}><span><b>{z.situation}</b><small>{z.commentaire}</small></span><b className="val">{plageZone(ftp, z)}</b></li>)}</ul></section><HistoFtp /></Page>
}
function Tests() {
  const { d, auj, dire } = useApp(), m = d.meta, [type, setType] = useState('Ramp Test'), [w, setW] = useState(''), [dt, setDt] = useState(auj), [t, setT] = useState(''), [dc, setDc] = useState(auj), [o, setO] = useState('test')
  const ftp = lire(w) ? Math.round(lire(w)! * (type === 'Ramp Test' ? 0.75 : 0.95)) : null, sec = lireChrono(t), l = (x: string[]) => x.map(dateLongue).join(', puis ')
  return <Page titre="Tests" retour="plus"><form className="carte" onSubmit={async e => { e.preventDefault(); if (!ftp) return; await db.ftps.add({ id: nouvelId('f'), date: dt, ftp, methode: type }); if (confirm(`Mettre ta FTP à jour : ${m.ftp} W devient ${ftp} W ?`)) await majMeta({ ftp, ftpStatut: `${type} du ${dateLongue(dt)}` }); setW(''); dire('Test enregistré') }}>
    <h2>Test FTP</h2><p className="doux">Prévu : {l(m.testsPlanifies.ftp)}</p><Liste l="Test" value={type} onChange={e => setType(e.target.value)} options={[['Ramp Test', 'Ramp Test'], ['Test de 20 minutes', 'Test de 20 minutes']]} /><Champ l="Date" type="date" required max={auj} value={dt} onChange={e => setDt(e.target.value)} />
    <Champ l={type === 'Ramp Test' ? 'Meilleure minute' : 'Moyenne sur 20 minutes'} unite="W" inputMode="numeric" value={w} onChange={e => setW(e.target.value)} />{ftp && <p className="calcul">FTP estimée <b>{ftp} W</b> ({type === 'Ramp Test' ? 75 : 95} %)</p>}<button className="principal" disabled={!ftp}>Enregistrer le test</button>
    <details><summary>Protocole</summary><dl>{m.protocoleFtp.map(p => <div key={p.etape}><dt>{p.etape}</dt><dd>{p.texte}</dd></div>)}</dl></details></form>
    <form className="carte" onSubmit={async e => { e.preventDefault(); if (!sec) return; await db.tests5k.add({ id: nouvelId('t'), date: dc, secondes: sec, origine: o }); if (confirm(`Prendre ${chrono(sec)} comme référence pour tes allures ?`)) await majMeta({ ref5k: sec }); setT(''); dire('5 km enregistré') }}>
      <h2>Test 5 km</h2><p className="doux">Prévu : {l(m.testsPlanifies.cinqKm)}</p><div className="deux"><Champ l="Date" type="date" required max={auj} value={dc} onChange={e => setDc(e.target.value)} /><Liste l="Couru en" value={o} onChange={e => setO(e.target.value)} options={[['test', 'Test'], ['course', 'Course']]} /></div>
      <Champ l="Temps (min:s)" value={t} onChange={e => setT(e.target.value)} placeholder="31:45" />{sec && <p className="calcul">Soit <b>{chrono(sec / 5)} /km</b></p>}<button className="principal" disabled={!sec}>Enregistrer le 5 km</button><details><summary>Protocole</summary><p>{m.protocole5k}</p></details></form><HistoFtp /><Histo5k /></Page>
}
function Emploi() { const { d } = useApp(); return <Page titre="Mode d'emploi" retour="plus">{d.meta.modeEmploi.map(r => <details className="carte" key={r.sujet}><summary>{r.sujet}</summary><p>{r.texte}</p></details>)}</Page> }

function Reglages() {
  const { d, auj, dire } = useApp(), m = d.meta, [err, setErr] = useState(''), [vd, setVd] = useState(nbs(m.vitesseDehors)), [vh, setVh] = useState(nbs(m.vitesseHt)), [code, setCode] = useState<string | null>(null), texte = resume(d, auj)
  const essai = async (f: () => Promise<void>) => { setErr(''); try { await f() } catch (e) { setErr((e as Error).message) } }
  const exportFichier = () => essai(async () => {
    const f = new File([JSON.stringify(await exporter(auj))], `prepa-sauvegarde-${auj}.json`, { type: 'application/json' })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }) } catch (e) { if ((e as Error).name === 'AbortError') return; telecharger(f) }
    } else telecharger(f)
    await majMeta({ dernierExport: auj }); dire('Sauvegarde créée')
  })
  const choisir = (l: string, q: string, f: (j: unknown) => Promise<string>) => <label className="secondaire">{l}<input type="file" accept=".json,application/json" hidden onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) essai(async () => { const j = await lireFichier(x); if (confirm(q)) dire(await f(j)) }) }} /></label>
  return <Page titre="Réglages" retour="plus">{err && <p className="erreur" role="alert">{err}</p>}
    <section className="carte"><h2>Sauvegarde</h2><p>Tes données ne sont que sur ce téléphone. Enregistre une sauvegarde toutes les deux semaines, dans Fichiers ou par mail à toi-même.</p><p className="doux">Dernière sauvegarde : {m.dernierExport ? dateLongue(m.dernierExport) : 'aucune'}</p>
      <div className="actions"><button className="principal" onClick={exportFichier}>Sauvegarder mes données</button>{choisir('Restaurer une sauvegarde', 'Remplacer toutes les données actuelles par celles de ce fichier ?', async j => { await importer(j); return 'Données restaurées' })}</div></section>
    <section className="carte"><h2>Résumé pour Claude</h2><p>Les 7 derniers jours, à coller dans Claude pour ajuster ton plan.</p><button className="principal" onClick={() => navigator.clipboard.writeText(texte).then(() => dire('Résumé copié'), () => setErr('La copie est bloquée ici. Ouvre le texte ci-dessous et copie-le à la main.'))}>Copier le résumé</button><details><summary>Voir le texte</summary><textarea readOnly rows={12} value={texte} aria-label="Résumé" /></details></section>
    <section className="carte"><h2>Nouveau plan</h2><p>Remplace les séances à partir d'un fichier fourni par Claude. Ce que tu as déjà fait est conservé.</p>{choisir('Importer un plan mis à jour', 'Remplacer le plan par celui de ce fichier ? Les séances faites et leurs saisies sont gardées.', async j => { const r = await importerPlan(j); return `Plan importé : ${r.total} séances` })}</section>
    <form className="carte" onSubmit={async e => { e.preventDefault(); const a = lire(vd), b = lire(vh); if (a && b) { await majMeta({ vitesseDehors: a, vitesseHt: b }); dire('Vitesses enregistrées') } }}><h2>Vitesses pour les estimations</h2><div className="deux"><Champ l="Dehors" unite="km/h" inputMode="decimal" value={vd} onChange={e => setVd(e.target.value)} /><Champ l="Home trainer" unite="km/h" inputMode="decimal" value={vh} onChange={e => setVh(e.target.value)} /></div><button className="secondaire" disabled={!lire(vd) || !lire(vh)}>Enregistrer</button></form>
    <section className="carte"><h2>Tout remettre à zéro</h2><p>Efface tes saisies et recharge les données de départ. Fais une sauvegarde avant.</p>{code !== null && <Champ l="Code d'ouverture" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="none" />}
      <button className="danger" onClick={() => essai(async () => { const l = departLocal(); if (!l && !code) return setCode(''); if (!confirm('Effacer toutes tes saisies et repartir des données de départ ?')) return; await initialiser(l ?? await ouvrir(code!)); setCode(null); dire('Données de départ rechargées') })}>Réinitialiser</button></section></Page>
}
function telecharger(f: File) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000) }
