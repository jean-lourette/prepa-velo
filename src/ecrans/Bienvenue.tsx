import { useState } from 'react'
import { importer, initialiser } from '../db'
import { departLocal, ouvrir } from '../lib/ouverture'
import { Champ } from '../ui'

export const installee = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export const estIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function Installation() {
  return <>
    <section className="carte"><h2>Sur iPhone</h2><ol>
      <li>Ouvre cette page dans <b>Safari</b>.</li><li>Touche le bouton <b>Partager</b> (le carré avec une flèche vers le haut). S'il n'est pas visible, touche d'abord les trois points.</li>
      <li>Choisis <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</li><li>Ouvre l'appli avec sa nouvelle icône <b>Prépa</b>.</li></ol></section>
    <section className="carte"><h2>Sur Android</h2><ol>
      <li>Ouvre cette page dans <b>Chrome</b>.</li><li>Touche les <b>trois points</b> en haut à droite.</li>
      <li>Choisis <b>Installer l'application</b> (ou <b>Ajouter à l'écran d'accueil</b>).</li><li>Ouvre l'appli avec son icône <b>Prépa</b>.</li></ol></section>
  </>
}
export async function lireFichier(f: File) {
  try { return JSON.parse(await f.text()) } catch { throw new Error("Ce fichier n'est pas un fichier JSON lisible.") }
}
export function Bienvenue() {
  const [suite, setSuite] = useState(installee()), [code, setCode] = useState(''), [err, setErr] = useState(''), [occupe, setOccupe] = useState(false)
  const faire = async (f: () => Promise<void>) => {
    setErr(''); setOccupe(true)
    try { await f(); navigator.storage?.persist?.().catch(() => {}) } catch (e) { setErr((e as Error).message) } finally { setOccupe(false) }
  }
  return <main className="page bienvenue">
    <img src="icone-192.png" width="72" height="72" alt="" /><h1>Prépa</h1>
    {!suite ? <><p>Installe d'abord l'appli sur ton téléphone : elle s'ouvrira en plein écran et marchera sans réseau.</p><Installation />
      <button className="lien" onClick={() => setSuite(true)}>Continuer ici, sans installer</button></> :
      <form onSubmit={e => { e.preventDefault(); faire(async () => initialiser((code.trim() ? null : departLocal()) ?? await ouvrir(code))) }}>
        <p>Entre ton code pour charger ton plan. Tu n'auras à le faire qu'une fois.</p>
        <Champ l="Code d'ouverture" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="xxxx-xxxx-xxxx" />
        {err && <p className="erreur" role="alert">{err}</p>}
        <button className="principal" disabled={occupe}>{occupe ? 'Chargement…' : 'Charger mon plan'}</button>
        <label className="lien">Restaurer une sauvegarde<input type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) faire(async () => importer(await lireFichier(f))); e.target.value = '' }} /></label>
        {!installee() && <button type="button" className="lien" onClick={() => setSuite(false)}>Voir comment installer l'appli</button>}
      </form>}
  </main>
}
