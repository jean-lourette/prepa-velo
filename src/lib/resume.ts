import type { Donnees } from '../types'
import { allure, chrono, compteur, dureeTexte, estVeloSport, nb, nbs, parHeure, texteEtat, totalGlucides, totalVolume } from './calculs'
import { dateCourte, dateLongue, plusJours } from './dates'
export const SPORTS = { velo_dehors: 'Vélo dehors', velo_ht: 'Home trainer', cap: 'Course à pied', natation: 'Natation', renfo: 'Renfo' } as const

export function resume(d: Donnees, auj: string) {
  const de = plusJours(auj, -6), dans = (x: string | null) => !!x && x >= de && x <= auj
  const s = d.seances.filter(x => dans(x.date)), a = d.activites.filter(x => dans(x.date)).reverse()
  const L = [`Résumé de ma semaine, du ${dateLongue(de)} au ${dateLongue(auj)}`, '', `SÉANCES : ${s.filter(x => x.fait).length} faites sur ${s.filter(x => x.type !== 'repos' && !x.saute).length} prévues`]
  for (const x of s) L.push(`- ${dateCourte(x.date)} · ${x.titre} · ${x.saute ? 'sautée (pause)' : x.fait ? 'faite' : 'non faite'}${x.ressenti != null ? ` · ressenti ${x.ressenti}/10` : ''}${x.notes ? ` · ${x.notes}` : ''}`)
  L.push('', 'ACTIVITÉS')
  if (!a.length) L.push('- aucune saisie')
  for (const x of a) {
    const al = x.sport === 'cap' ? allure(x.dureeMin, x.km) : null
    L.push('- ' + [dateCourte(x.date!), SPORTS[x.sport], x.dureeMin && dureeTexte(x.dureeMin), x.km != null && `${nbs(x.km)} km`, x.dplus != null && `${nb(x.dplus)} m D+`,
      x.watts != null && `${x.watts} W`, al && `${chrono(al)} /km`, x.fc != null && `FC ${x.fc}`, x.ressenti != null && `ressenti ${x.ressenti}/10`, x.notes].filter(Boolean).join(' · '))
  }
  L.push('', 'TRANSMISSION')
  for (const p of d.pieces) { const km = compteur(p, d.activites, d.evenements); L.push(`- ${p.nom} : ${nb(km, 1)} km sur ${nb(p.seuil)} (${texteEtat(km, p.seuil, d.meta.margeAlerte)})`) }
  const n = a.filter(x => x.nutrition && estVeloSport(x.sport) && (x.dureeMin ?? 0) >= 90)
  L.push('', 'NUTRITION DES SORTIES LONGUES')
  if (!n.length) L.push('- rien de saisi')
  for (const x of n) {
    const g = totalGlucides(x.nutrition!.produits), v = totalVolume(x.nutrition!)
    L.push(`- ${dateCourte(x.date!)} : ${nb(g)} g de glucides (${nb(parHeure(g, x.dureeMin)!)} g/h), ${v > 0 ? `${nb(v)} ml (${nb(parHeure(v, x.dureeMin)!)} ml/h)` : 'boisson non notée'}${x.nutrition!.tolerance ? `, tolérance ${x.nutrition!.tolerance}/5` : ''}${x.nutrition!.note ? `, ${x.nutrition!.note}` : ''}`)
  }
  L.push('', `FTP actuelle : ${d.meta.ftp} W · 5 km de référence : ${chrono(d.meta.ref5k)}`)
  return L.join('\n')
}
