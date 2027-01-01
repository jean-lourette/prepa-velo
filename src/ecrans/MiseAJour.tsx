import { useEffect, useRef, useState } from 'react'
import { appliquerProgramme, majAFaire } from '../db'
import { lireMaj, ouvrir } from '../lib/ouverture'
import { Champ, useApp } from '../ui'

export const MiseAJour = () => majAFaire(useApp().d) ? <Chargement /> : null
/** S'applique toute seule ; le code n'est demandé que si le téléphone n'a plus les données de départ. */
function Chargement() {
  const { dire } = useApp(), [etat, setEtat] = useState<'charge' | 'code' | 'panne'>('charge'), [err, setErr] = useState(''), [code, setCode] = useState(''), lance = useRef(false)
  const essayer = async (c?: string) => {
    setEtat('charge'); setErr('')
    try {
      if (c != null) await ouvrir(c)
      const j = await lireMaj()
      if (!j) return setEtat('code')
      if (await appliquerProgramme(j)) dire('Ton programme 2027 est à jour')
    } catch (e) { setErr((e as Error).message); setEtat(c != null ? 'code' : 'panne') }
  }
  useEffect(() => { if (!lance.current) { lance.current = true; essayer() } }, [])
  return <form className="carte" onSubmit={e => { e.preventDefault(); essayer(etat === 'code' ? code : undefined) }}><h2>Ton programme 2027</h2>
    {etat === 'charge' && <p role="status">Mise à jour en cours…</p>}
    {etat === 'code' && <><p>Entre ton code d'ouverture pour mettre à jour ton plan et tes publications.</p><Champ l="Code d'ouverture" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="xxxx-xxxx-xxxx" /></>}
    {err && <p className="erreur" role="alert">{err}</p>}
    {etat !== 'charge' && <button className="principal">{etat === 'code' ? 'Mettre à jour' : 'Réessayer'}</button>}</form>
}
