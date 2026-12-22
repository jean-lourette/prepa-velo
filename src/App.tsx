import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { appliquerMaj, charger, majAFaire } from './db'
import { aujourdhui } from './lib/dates'
import { Ctx, Icone } from './ui'
import { Accueil } from './ecrans/Accueil'
import { Plan } from './ecrans/Plan'
import { Saisir } from './ecrans/Saisir'
import { Materiel } from './ecrans/Materiel'
import { Nutrition } from './ecrans/Nutrition'
import { Plus } from './ecrans/Plus'
import { Echange } from './ecrans/Echange'
import { Bienvenue } from './ecrans/Bienvenue'

const ONGLETS = [['accueil', 'Accueil', Accueil], ['plan', 'Plan', Plan], ['saisir', 'Saisir', Saisir], ['materiel', 'Matériel', Materiel], ['nutrition', 'Nutrition', Nutrition], ['plus', 'Plus', Plus]] as const
const lireRoute = () => (location.hash.startsWith('#/') ? location.hash.slice(2) : '').split('/').map(decodeURIComponent)

export function App() {
  const d = useLiveQuery(charger, [], undefined)
  const [route, setRoute] = useState(lireRoute), [auj, setAuj] = useState(aujourdhui), [mot, setMot] = useState('')
  const minuteur = useRef(0)
  useEffect(() => {
    const f = () => { setRoute(lireRoute()); scrollTo(0, 0) }, v = () => setAuj(aujourdhui())
    addEventListener('hashchange', f); document.addEventListener('visibilitychange', v)
    const t = setInterval(v, 60000)
    return () => { removeEventListener('hashchange', f); document.removeEventListener('visibilitychange', v); clearInterval(t) }
  }, [])
  const dire = useCallback((t: string) => { setMot(t); clearTimeout(minuteur.current); minuteur.current = window.setTimeout(() => setMot(''), 2600) }, [])
  const maj = !!d && majAFaire(d)
  useEffect(() => { if (maj) appliquerMaj().then(ok => { if (ok) dire('Ton plan a été mis à jour') }) }, [maj, dire])
  if (d === undefined) return null
  if (d === null) return <Bienvenue />
  const echange = route[0] === 'echange', o = ONGLETS.find(x => x[0] === route[0]) ?? ONGLETS[0], Ecran = echange ? Echange : o[2]
  return <Ctx.Provider value={{ d, auj, dire }}>
    <Ecran key={route.join('/')} route={route.slice(1)} />
    {(o[0] === 'accueil' || (o[0] === 'plan' && !route[1])) && !echange && <a className="bouton-echange" href="#/echange"><Icone n="bulle" /><span>Échange</span></a>}
    <div className="toast" role="status">{mot && <span>{mot}</span>}</div>
    <nav className="onglets" aria-label="Navigation">{ONGLETS.map(([id, nom]) =>
      <a key={id} href={`#/${id}`} aria-current={!echange && o[0] === id ? 'page' : undefined}><Icone n={id} /><span>{nom}</span></a>)}</nav>
  </Ctx.Provider>
}
