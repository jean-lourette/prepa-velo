// Lancé par GitHub Actions. Envoie « matin » ou « soir » au téléphone les jours où il y a quelque chose ; le texte est composé sur le téléphone.
import webpush from 'web-push'
const { NOTIFS, HORAIRE, MOMENT } = process.env
if (!NOTIFS) { console.log('Pas encore configuré.'); process.exit(0) }
const { publicKey, privateKey, abonnement, jours } = JSON.parse(NOTIFS)
const maintenant = new Date(), paris = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
let moment = MOMENT
if (!moment) { // deux horaires UTC par envoi : seul celui qui tombe à 7 h ou 17 h à Paris compte, même si GitHub le lance en retard
  const [m, h] = HORAIRE.split(' ').map(Number), prevu = new Date(maintenant); prevu.setUTCHours(h, m, 0, 0)
  moment = { '07': 'matin', 17: 'soir' }[paris.format(prevu).slice(11, 13)]
  if (!moment) { console.log("Ce n'est pas l'heure d'envoi en cette saison."); process.exit(0) }
}
if (!process.env.MOMENT && !jours[moment].includes(paris.format(maintenant).slice(0, 10))) { console.log('Rien à envoyer.'); process.exit(0) }
webpush.setVapidDetails('https://jean-lourette.github.io/prepa-velo/', publicKey, privateKey)
try { await webpush.sendNotification(abonnement, moment, { TTL: 4 * 3600, urgency: 'high' }); console.log('Envoyé.') }
catch (e) { console.error(`Échec de l'envoi (${e.statusCode ?? 'réseau'}).${[404, 410].includes(e.statusCode) ? " Le téléphone n'est plus abonné : il faut un nouveau code." : ''}`); process.exit(1) }
