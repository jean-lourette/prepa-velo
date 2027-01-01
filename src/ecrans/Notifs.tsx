import { useEffect, useState } from 'react'
import { majMeta } from '../db'
import { useApp } from '../ui'
import { estIphone, installee } from './Bienvenue'

/** Clé publique d'envoi. La clé privée reste hors du dépôt. */
const CLE = 'BB139EKCaCsnVy6I6cMD7AgmPTd-ysXXeBeOqsIWqMtUhRpeiNWFbDutLkFdUuhXH9y_NT8GsXlXDMTZtksqtuE'
const possible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const cle = () => Uint8Array.from(atob(CLE.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))
type Etat = 'attente' | 'impossible' | 'a_activer' | 'refuse' | 'a_envoyer' | 'pret'

function useNotifs() {
  const { d, dire } = useApp(), [abo, setAbo] = useState<PushSubscription | null>(), [perm, setPerm] = useState(possible() ? Notification.permission : 'denied'), [err, setErr] = useState('')
  useEffect(() => { if (possible()) navigator.serviceWorker.ready.then(r => r.pushManager.getSubscription()).then(setAbo, () => setAbo(null)) }, [])
  const etat: Etat = !possible() ? 'impossible' : perm === 'denied' ? 'refuse' : abo === undefined ? 'attente' : perm !== 'granted' || !abo ? 'a_activer' : d.meta.notifs === abo.endpoint ? 'pret' : 'a_envoyer'
  const activer = async () => {
    setErr('')
    try {
      const p = await Notification.requestPermission(); setPerm(p)
      if (p !== 'granted') return
      const r = await navigator.serviceWorker.ready
      setAbo(await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle() }))
    } catch { setErr("L'activation n'a pas marché. Vérifie ta connexion internet, puis réessaie.") }
  }
  const copier = () => navigator.clipboard.writeText(JSON.stringify(abo)).then(() => dire('Code copié'), () => setErr('La copie est bloquée ici. Réessaie, ou redémarre l’appli.'))
  const essai = async (moment: 'matin' | 'soir') => (await navigator.serviceWorker.ready).active?.postMessage({ essai: moment })
  return { etat, err, activer, copier, essai, envoye: () => majMeta({ notifs: abo!.endpoint }) }
}
type N = ReturnType<typeof useNotifs>
const Etapes = ({ n }: { n: N }) => <>
  {n.etat === 'a_activer' && <><p>Le matin, ta séance du jour et ce qu'il faut filmer. En fin d'après-midi, ce que tu dois publier. Touche le bouton, puis <b>Autoriser</b>.</p><button className="principal" onClick={n.activer}>Activer les notifications</button></>}
  {n.etat === 'a_envoyer' && <><p>C'est autorisé. Dernière étape : copie ce code et colle-le dans ta conversation avec Claude, qui lance les envois vers ton téléphone.</p><div className="actions"><button className="principal" onClick={n.copier}>Copier mon code</button><button className="secondaire" onClick={n.envoye}>Je l'ai envoyé</button></div></>}
  {n.err && <p className="erreur" role="alert">{n.err}</p>}</>

export function CarteNotifs() {
  const { d } = useApp(), n = useNotifs()
  if ((n.etat !== 'a_activer' && n.etat !== 'a_envoyer') || (n.etat === 'a_activer' && d.meta.notifs === 'plus_tard')) return null
  return <section className="carte"><h2>Notifications</h2><Etapes n={n} />{n.etat === 'a_activer' && <button className="lien" onClick={() => majMeta({ notifs: 'plus_tard' })}>Plus tard</button>}</section>
}
export function ReglageNotifs() {
  const n = useNotifs()
  return <section className="carte"><h2>Notifications</h2><Etapes n={n} />
    {n.etat === 'impossible' && <p>{estIphone() && !installee() ? "Sur iPhone, il faut ouvrir l'appli depuis son icône sur l'écran d'accueil." : 'Ce navigateur ne permet pas les notifications. Sur iPhone, il faut iOS 16.4 ou plus récent.'}</p>}
    {n.etat === 'refuse' && <p>Elles sont bloquées. Va dans les <b>Réglages</b> de ton téléphone, <b>Notifications</b>, <b>Prépa</b> (ou Chrome sur Android), autorise-les, puis rouvre l'appli.</p>}
    {n.etat === 'pret' && <p>Elles sont autorisées sur ce téléphone, et tu as envoyé ton code.</p>}
    {(n.etat === 'pret' || n.etat === 'a_envoyer') && <div className="actions"><button className="secondaire" onClick={() => n.essai('matin')}>Tester la séance</button><button className="secondaire" onClick={() => n.essai('soir')}>Tester la publication</button></div>}
    {n.etat === 'pret' && <button className="lien" onClick={n.copier}>Recopier mon code</button>}</section>
}
