// Chiffre les données de départ : l'adresse de l'appli est publique, pas les données.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomInt, webcrypto as w } from 'node:crypto'
const ici = p => new URL(p, import.meta.url)
const CODE = ici('../../code-ouverture.txt'), ITER = 600000
if (!existsSync(CODE)) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  const c = Array.from({ length: 12 }, () => abc[randomInt(abc.length)]).join('')
  writeFileSync(CODE, c.match(/.{4}/g).join('-') + '\n', { mode: 0o600 })
}
const code = readFileSync(CODE, 'utf8').toLowerCase().replace(/[^a-z0-9]/g, '')
const sel = w.getRandomValues(new Uint8Array(16)), iv = w.getRandomValues(new Uint8Array(12))
const base = await w.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
const cle = await w.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
const clair = new TextEncoder().encode(JSON.stringify(JSON.parse(readFileSync(ici('../../donnees-initiales.json'), 'utf8'))))
const data = await w.subtle.encrypt({ name: 'AES-GCM', iv }, cle, clair)
const b = x => Buffer.from(x).toString('base64')
writeFileSync(ici('../public/depart.json'), JSON.stringify({ sel: b(sel), iv: b(iv), iter: ITER, data: b(data) }))
console.log('public/depart.json chiffré')
