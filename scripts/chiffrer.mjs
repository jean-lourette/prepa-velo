// Chiffre les données personnelles : l'adresse de l'appli est publique, pas les données.
// `npm run chiffrer` refait le calendrier éditorial ; `npm run chiffrer -- depart` refait aussi les données de départ.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomInt, webcrypto as w } from 'node:crypto'
const ici = p => new URL(p, import.meta.url), b = x => Buffer.from(x).toString('base64'), octets = t => new TextEncoder().encode(t)
const lire = p => JSON.stringify(JSON.parse(readFileSync(ici(p), 'utf8')))
const chiffrer = async (cle, clair) => { const iv = w.getRandomValues(new Uint8Array(12)); return { iv: b(iv), data: b(await w.subtle.encrypt({ name: 'AES-GCM', iv }, cle, octets(clair))) } }
const depart = lire('../../donnees-initiales.json')

if (process.argv.includes('depart')) {
  const CODE = ici('../../code-ouverture.txt'), ITER = 600000
  if (!existsSync(CODE)) {
    const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
    const c = Array.from({ length: 12 }, () => abc[randomInt(abc.length)]).join('')
    writeFileSync(CODE, c.match(/.{4}/g).join('-') + '\n', { mode: 0o600 })
  }
  const code = readFileSync(CODE, 'utf8').toLowerCase().replace(/[^a-z0-9]/g, ''), sel = w.getRandomValues(new Uint8Array(16))
  const base = await w.subtle.importKey('raw', octets(code), 'PBKDF2', false, ['deriveKey'])
  const cle = await w.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  writeFileSync(ici('../public/depart.json'), JSON.stringify({ sel: b(sel), iter: ITER, ...await chiffrer(cle, depart) }))
  console.log('public/depart.json chiffré')
}
// La clé du calendrier vient des données de départ déjà ouvertes sur le téléphone : pas de code à retaper.
const cle = await w.subtle.importKey('raw', await w.subtle.digest('SHA-256', octets('calendrier:' + depart)), 'AES-GCM', false, ['encrypt'])
writeFileSync(ici('../public/calendrier.json'), JSON.stringify(await chiffrer(cle, lire('../../calendrier-editorial.json'))))
console.log('public/calendrier.json chiffré')
