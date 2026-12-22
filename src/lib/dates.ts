const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
// Les dates sont des chaînes AAAA-MM-JJ ; les calculs passent par UTC pour ignorer l'heure d'été.
const ms = (d: string) => Date.parse(d + 'T00:00:00Z')
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
export const aujourdhui = () => {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}
export const plusJours = (d: string, n: number) => iso(ms(d) + n * 864e5)
export const ecartJours = (de: string, a: string) => Math.round((ms(a) - ms(de)) / 864e5)
export const lundiDe = (d: string) => plusJours(d, -((new Date(ms(d)).getUTCDay() + 6) % 7))
export const jourNom = (d: string) => JOURS[new Date(ms(d)).getUTCDay()]
/** « samedi 17/04 » */
export const dateCourte = (d: string) => `${jourNom(d)} ${+d.slice(8)}/${d.slice(5, 7)}`
/** « samedi 17 avril 2027 » */
export const dateLongue = (d: string) => `${jourNom(d)} ${+d.slice(8) === 1 ? '1er' : +d.slice(8)} ${MOIS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`
export const jourMois = (d: string) => `${+d.slice(8)}/${d.slice(5, 7)}`
export const moisNom = (d: string) => MOIS[+d.slice(5, 7) - 1]
export const numeroSemaine = (d: string, lundiS1: string) => Math.floor(ecartJours(lundiS1, d) / 7) + 1
/** « dans 3 jours », « demain »… */
export const relatif = (d: string, auj: string) => {
  const n = ecartJours(auj, d)
  return n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : n === -1 ? 'hier' : n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`
}
