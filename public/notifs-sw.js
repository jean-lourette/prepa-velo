/* Notifications. Le serveur n'envoie que « matin » ou « soir » : le texte est composé ici, avec les données du téléphone. */
const lireBase = () => new Promise((ok, ko) => {
  const o = indexedDB.open('prepa')
  o.onerror = () => ko(o.error)
  o.onupgradeneeded = () => { o.transaction.abort(); ko(new Error('vide')) }
  o.onsuccess = () => {
    const b = o.result, t = b.transaction(['seances', 'posts', 'meta']), s = t.objectStore('seances').getAll(), p = t.objectStore('posts').getAll(), m = t.objectStore('meta').get('tournages')
    t.oncomplete = () => { b.close(); ok({ seances: s.result, posts: p.result, tournages: (m.result && m.result.valeur) || [] }) }
    t.onerror = () => { b.close(); ko(t.error) }
  }
})
const h = x => x.replace(/^0/, '').replace(/:00$/, ' h').replace(':', ' h ')
function composer(moment, jour, { seances, posts, tournages }) {
  if (moment === 'soir') {
    const l = posts.filter(p => p.date === jour && p.statut !== 'publie')
    if (!l.length) return { titre: "Rien à publier aujourd'hui", texte: 'Ta publication du jour est déjà en ligne ou a été déplacée.', lien: '#/reseaux' }
    return { titre: l.length > 1 ? `${l.length} publications à mettre en ligne` : 'À publier aujourd\'hui', lien: l.length > 1 ? '#/reseaux' : `#/reseaux/${l[0].id}`,
      texte: l.map(p => `${p.titre} (${p.format}${p.heure ? `, ${h(p.heure)}` : ''}${p.statut === 'a_confirmer' ? ', à confirmer' : ''})`).join('\n') }
  }
  const s = seances.filter(x => x.date === jour && !x.fait && !x.saute && x.type !== 'repos'), m = tournages.filter(t => t.date === jour && !t.fait)
  const filmer = [...s.filter(x => x.tournage && x.tournage.niveau !== 'Rien').map(x => x.tournage), ...m].map(t => `À filmer : ${t.quoi}`)
  if (!s.length && !m.length) return { titre: "Pas de séance aujourd'hui", texte: 'Elle est déjà faite ou a été déplacée.', lien: '#/accueil' }
  const infos = s.map(x => [s.length > 1 && x.titre, x.duree_min && x.duree_texte, x.intensite !== 'Course' && x.intensite, x.km_prevus_estimes && `environ ${Math.round(x.km_prevus_estimes)} km`, x.dplus_prevu_estime && `${x.dplus_prevu_estime} m D+`, x.facultatif && 'facultatif'].filter(Boolean).join(' · '))
  return { titre: s.length ? `Aujourd'hui : ${s.map(x => x.titre).join(' et ')}` : "À filmer aujourd'hui", texte: [...infos, ...filmer].filter(Boolean).join('\n'), lien: s.length === 1 ? `#/plan/${s[0].id}` : '#/accueil' }
}
async function notifier(moment) {
  const d = new Date(), jour = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-')
  const n = await lireBase().then(b => composer(moment, jour, b)).catch(() => ({ titre: moment === 'soir' ? "Une publication est prévue aujourd'hui" : "Une séance est prévue aujourd'hui", texte: "Ouvre l'appli pour voir le détail.", lien: '#/accueil' }))
  return self.registration.showNotification(n.titre, { body: n.texte, icon: 'icone-192.png', badge: 'icone-192.png', lang: 'fr', tag: `${moment}-${jour}`, data: n.lien })
}
self.addEventListener('push', e => { const t = e.data ? e.data.text() : ''; e.waitUntil(notifier(t === 'matin' || t === 'soir' ? t : new Date().getHours() < 13 ? 'matin' : 'soir')) })
self.addEventListener('message', e => { if (e.data && e.data.essai) e.waitUntil(notifier(e.data.essai)) })
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = new URL(e.notification.data || '#/accueil', self.registration.scope).href
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope))
    if (!c) return self.clients.openWindow(url)
    await c.focus(); c.postMessage({ ouvrir: new URL(url).hash })
  }))
})
