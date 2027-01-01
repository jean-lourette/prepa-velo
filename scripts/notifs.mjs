// Règle les envois : node scripts/notifs.mjs <fichier contenant le code copié dans l'appli>. Enregistre le tout dans un secret GitHub.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const lire = p => JSON.parse(readFileSync(p, 'utf8')), ici = p => new URL(p, import.meta.url)
const abonnement = lire(process.argv[2]), { publicKey, privateKey } = lire(ici('../../cles-notifications.json')), d = lire(ici('../../maj-2027-01-01.json'))
if (!abonnement?.endpoint?.startsWith('https://') || !abonnement.keys?.p256dh || !abonnement.keys.auth) throw new Error("Ce n'est pas un code de notifications.")
const uniques = l => [...new Set(l)].sort()
const jours = { matin: uniques([...d.seances.filter(s => !s.fait && s.type !== 'repos'), ...d.tournages].map(x => x.date)), soir: uniques(d.posts.filter(p => p.date && p.statut !== 'publie').map(p => p.date)) }
execFileSync('gh', ['secret', 'set', 'NOTIFS', '--repo', 'jean-lourette/prepa-velo'], { input: JSON.stringify({ publicKey, privateKey, abonnement, jours }) })
console.log(`${jours.matin.length} matins et ${jours.soir.length} soirs réglés`)
