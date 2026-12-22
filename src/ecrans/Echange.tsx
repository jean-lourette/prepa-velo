import { useEffect, useRef, useState } from 'react'
import { annulerProjet, appliquerProjet, nouvelId, type Annulation } from '../db'
import { preparer, type Operation, type Projet } from '../lib/assistant'
import { demander, garderCle, lireCle, type Tour } from '../lib/claude'
import { Bandeau, Champ, Icone, Page, useApp } from '../ui'
import { estIphone, installee } from './Bienvenue'

interface Message extends Tour { projet?: Projet; ops?: Operation[]; etat?: 'attente' | 'appliquee' | 'refusee' | 'annulee'; annulation?: Annulation }
const FIL = 'prepa-echange', VOIX = 'prepa-voix'
const lireFil = (): Message[] => { try { return JSON.parse(localStorage.getItem(FIL) ?? '[]') } catch { return [] } }
const EXEMPLES = ['Décale mon test FTP au milieu de la semaine prochaine', "J'ai fait 40 km dehors en 1 h 50, ressenti 6", 'Je suis crevé, on allège la semaine ?']
const Reco: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
// Dans une appli installée sur iPhone, Apple ne laisse pas le micro web fonctionner : la dictée du clavier le remplace.
const microPossible = () => !!Reco && !(estIphone() && installee())

export function Echange() {
  const [cle, setCle] = useState(lireCle())
  return cle ? <Fil cle={cle} oublier={() => { garderCle(null); setCle(null) }} /> : <Branchement ok={c => { garderCle(c); setCle(c) }} />
}
function Branchement({ ok }: { ok: (c: string) => void }) {
  const [c, setC] = useState(''), propre = c.trim()
  return <Page titre="Échange" retour="accueil">
    <p>Parle ou écris à Claude dans l'appli : il connaît ton plan, te propose les changements, et tu valides.</p>
    <section className="carte"><h2>À faire une seule fois</h2><ol>
      <li>Ouvre <a href="https://platform.claude.com/" target="_blank" rel="noreferrer">platform.claude.com</a> et crée un compte. Il est séparé de ton compte Claude habituel.</li>
      <li>Dans la facturation, ajoute un petit crédit et laisse la recharge automatique désactivée : tu ne pourras pas dépenser plus.</li>
      <li>Ouvre <a href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noreferrer">la page des clés</a>, touche <b>Create key</b>, choisis l'espace « Default », puis copie la clé.</li>
      <li>Colle-la ici.</li></ol>
      <form onSubmit={e => { e.preventDefault(); ok(propre) }}><Champ l="Ta clé Claude" type="password" value={c} onChange={e => setC(e.target.value)} placeholder="sk-ant-…" aide="Elle reste sur ce téléphone, même quand tu fais une sauvegarde. Ne l'envoie à personne." />
        <button className="principal large" disabled={!/^sk-ant-\S{20,}$/.test(propre)}>Activer l'échange</button></form></section>
    <Bandeau>Chaque message coûte quelques centimes. Ton plan et tes sorties récentes sont envoyés à Anthropic, qui fait Claude, pour préparer la réponse.</Bandeau></Page>
}
function Fil({ cle, oublier }: { cle: string; oublier: () => void }) {
  const { d, auj, dire } = useApp(), [fil, setFil] = useState<Message[]>(lireFil), [texte, setTexte] = useState(''), [occupe, setOccupe] = useState(false), [err, setErr] = useState('')
  const [ecoute, setEcoute] = useState(false), [voix, setVoix] = useState(localStorage.getItem(VOIX) === '1'), reco = useRef<any>(null), bas = useRef<HTMLDivElement>(null), verrou = useRef(false), monte = useRef(true)
  const parle = 'speechSynthesis' in window
  const maj = (f: (m: Message[]) => Message[]) => setFil(m => { const n = f(m).slice(-40); localStorage.setItem(FIL, JSON.stringify(n)); return n })
  useEffect(() => { bas.current?.scrollIntoView({ block: 'end' }) }, [fil, occupe, err])
  useEffect(() => { monte.current = true; return () => { monte.current = false; reco.current?.abort(); if (parle) speechSynthesis.cancel() } }, [])
  const direHaut = (t: string) => { const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; speechSynthesis.speak(u) }
  const envoyer = async (t: string) => {
    const q = t.trim()
    if (!q || verrou.current) return
    verrou.current = true; setErr(''); setOccupe(true); setTexte('')
    if (voix && parle) { speechSynthesis.cancel(); direHaut(' ') } // iOS n'autorise la voix que si elle démarre pendant un toucher
    const avant = fil
    const tours: Tour[] = [...avant.slice(-12).map(m => ({ role: m.role, texte: m.texte + (m.projet ? `\n[Proposition ${{ attente: 'sans réponse', appliquee: 'appliquée', refusee: 'refusée', annulee: 'appliquée puis annulée' }[m.etat!]} : ${m.projet.lignes.join(' ; ')}]` : '') })), { role: 'user', texte: q }]
    while (tours[0].role === 'assistant') tours.shift()
    maj(m => [...m, { role: 'user', texte: q }])
    try {
      const r = await demander(cle, d, auj, tours)
      const projet = r.operations.length ? preparer(d, r.operations as Operation[], auj, nouvelId) : undefined
      maj(m => [...m.map(x => (x.etat === 'attente' && projet ? { ...x, etat: 'refusee' as const } : x)), { role: 'assistant', texte: r.message, ...(projet?.lignes.length ? { projet, ops: r.operations, etat: 'attente' as const } : {}) }])
      if (voix && parle && monte.current) direHaut(r.message)
    } catch (e) { maj(() => avant); setTexte(q); setErr((e as Error).message) } finally { verrou.current = false; setOccupe(false) }
  }
  const ecouter = () => {
    if (ecoute) return reco.current?.stop()
    const r = new Reco(); let recu = '', rate = false; reco.current = r; r.lang = 'fr-FR'; r.interimResults = true; setErr('')
    if (parle) speechSynthesis.cancel()
    r.onresult = (e: any) => { recu = Array.from(e.results as any[]).map(x => x[0].transcript).join(''); setTexte(recu) }
    r.onerror = (e: any) => { rate = true; if (e.error !== 'aborted' && e.error !== 'no-speech') setErr("Le micro n'est pas disponible. Utilise le micro du clavier de ton téléphone.") }
    r.onend = () => { if (!monte.current) return; setEcoute(false); if (recu && !rate) envoyer(recu) }
    try { r.start(); setEcoute(true) } catch { setErr("Le micro n'est pas disponible. Utilise le micro du clavier de ton téléphone.") }
  }
  const changer = (i: number, x: Partial<Message>) => maj(m => m.map((y, k) => (k === i ? { ...y, ...x } : y)))
  const dernier = fil.findLastIndex(m => m.projet)
  return <Page titre="Échange" retour="accueil" action={parle && <button className="petit" aria-pressed={voix} onClick={() => { localStorage.setItem(VOIX, voix ? '0' : '1'); setVoix(!voix); speechSynthesis.cancel() }}>{voix ? 'Voix activée' : 'Voix coupée'}</button>}>
    {!fil.length && <section className="carte"><p>Dis-moi ce qui change, je te propose une mise à jour du plan. Par exemple :</p>{EXEMPLES.map(x => <button key={x} className="secondaire exemple" onClick={() => setTexte(x)}>{x}</button>)}</section>}
    <div className="fil" aria-live="polite">{fil.map((m, i) => <div key={i} className="bulle" data-role={m.role}><p>{m.texte}</p>{m.projet && <div className="projet">
      <ul className="puces">{m.projet.lignes.map((l, k) => <li key={k}>{l}</li>)}</ul>{m.etat === 'attente' && m.projet.alertes.map(a => <Bandeau key={a} ton="alerte">{a}</Bandeau>)}
      {m.etat === 'attente' ? <div className="actions"><button className="principal" onClick={async () => {
        // Le plan a pu changer depuis : on recalcule, et on remontre la proposition si le résultat n'est plus celui affiché.
        try {
          const p = preparer(d, m.ops!, auj, nouvelId)
          if (JSON.stringify([p.lignes, p.alertes]) !== JSON.stringify([m.projet!.lignes, m.projet!.alertes])) { changer(i, { projet: p }); return setErr('Ton plan a changé entre-temps. Relis la proposition avant de l\'appliquer.') }
          const annulation = await appliquerProjet(p); changer(i, { etat: 'appliquee', annulation }); dire('Plan mis à jour')
        } catch { setErr('Ton plan a changé depuis cette proposition. Redemande-la.') } }}>Appliquer</button><button className="secondaire" onClick={() => changer(i, { etat: 'refusee' })}>Non merci</button></div>
        : <p className="doux">{{ appliquee: 'Appliqué.', refusee: 'Non appliqué.', annulee: 'Annulé, tout est revenu comme avant.' }[m.etat!]} {m.etat === 'appliquee' && i === dernier && m.annulation && <button className="lien" onClick={async () => { await annulerProjet(m.annulation!); changer(i, { etat: 'annulee', annulation: undefined }); dire('Changement annulé') }}>Annuler</button>}</p>}
    </div>}</div>)}
      {occupe && <div className="bulle" data-role="assistant"><p className="doux">Je regarde ton plan…</p></div>}</div>
    {err && <p className="erreur" role="alert">{err}</p>}
    {!microPossible() && !fil.length && <p className="doux">Pour parler, touche la zone de texte puis le micro de ton clavier.</p>}
    {fil.length > 0 && <div className="actions"><button className="lien" onClick={() => { if (confirm("Effacer l'échange ? Ton plan ne change pas.")) maj(() => []) }}>Effacer l'échange</button></div>}
    <button className="lien" onClick={() => { if (confirm('Retirer la clé Claude de ce téléphone ?')) oublier() }}>Retirer ma clé</button>
    <div ref={bas} className="bas" />
    <form className="composer" onSubmit={e => { e.preventDefault(); envoyer(texte) }}>
      <textarea rows={Math.min(4, 1 + Math.floor(texte.length / 34))} aria-label="Ton message" placeholder={ecoute ? "Je t'écoute…" : 'Écris ou dicte ton message'} value={texte} onChange={e => setTexte(e.target.value)} />
      {microPossible() && !texte.trim() || ecoute ? <button type="button" className="principal" aria-pressed={ecoute} aria-label={ecoute ? 'Terminer' : 'Parler'} onClick={ecouter}><Icone n={ecoute ? 'coche' : 'micro'} /></button> : <button className="principal" aria-label="Envoyer" disabled={occupe || !texte.trim()}><Icone n="envoyer" /></button>}
    </form></Page>
}
