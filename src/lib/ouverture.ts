const CLE = 'prepa-depart'
const octets = (s: string) => Uint8Array.from(atob(s), x => x.charCodeAt(0))
export const departLocal = () => { const t = localStorage.getItem(CLE); return t ? JSON.parse(t) : null }
/** Télécharge les données de départ, les déchiffre avec le code et en garde une copie pour la réinitialisation hors ligne. */
export async function ouvrir(codeBrut: string) {
  const code = codeBrut.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!code) throw new Error('Entre ton code pour continuer.')
  const r = await fetch(import.meta.env.BASE_URL + 'depart.json').catch(() => null)
  if (!r?.ok) throw new Error('Impossible de charger les données. Vérifie ta connexion internet, puis réessaie.')
  const c = await r.json(), o = octets
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
  const cle = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: o(c.sel), iterations: c.iter }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
  let texte: string
  try { texte = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o(c.iv) }, cle, o(c.data))) }
  catch { throw new Error("Ce code n'est pas le bon. Vérifie chaque caractère, puis réessaie.") }
  localStorage.setItem(CLE, texte)
  return JSON.parse(texte)
}
/** Le calendrier éditorial, chiffré avec une clé tirée des données de départ déjà ouvertes sur ce téléphone. Null si elles manquent ou ne correspondent pas : il faut alors le code. */
export async function lireCalendrier(): Promise<unknown | null> {
  const depart = localStorage.getItem(CLE)
  if (!depart) return null
  const r = await fetch(import.meta.env.BASE_URL + 'calendrier.json').catch(() => null)
  if (!r?.ok) throw new Error('Impossible de charger ton calendrier. Vérifie ta connexion internet, puis réessaie.')
  const c = await r.json(), graine = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('calendrier:' + depart))
  const cle = await crypto.subtle.importKey('raw', graine, 'AES-GCM', false, ['decrypt'])
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: octets(c.iv) }, cle, octets(c.data)))) } catch { return null }
}
