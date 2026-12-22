import type { Activite, Donnees, Seance, Sport, TypeSeance } from '../types'
import { active, avertissements, chrono, compteur, dureeTexte, nbs, proposerSeance } from './calculs'
import { dateCourte, dateLongue, ecartJours, numeroSemaine, plusJours } from './dates'
import { SPORTS } from './resume'

const TYPES = ['velo_ht', 'velo_route', 'course_a_pied', 'enchainement', 'competition', 'test', 'bonus', 'repos']
const ACTIONS = ['deplacer', 'ajouter', 'modifier', 'supprimer', 'saisir_sortie'] as const
export interface Operation {
  action: (typeof ACTIONS)[number]; seance_id: string | null; date: string | null; titre: string | null; type: TypeSeance | null; sport: Sport | null
  duree_min: number | null; km: number | null; dplus: number | null; watts: number | null; fc: number | null; ressenti: number | null
  intensite: string | null; detail: string | null; facultatif: boolean | null
}
const nul = (type: string) => ({ type: [type, 'null'] }), choix = (e: string[]) => ({ anyOf: [{ type: 'string', enum: e }, { type: 'null' }] })
const CHAMPS = {
  action: { type: 'string', enum: [...ACTIONS] }, seance_id: nul('string'), date: nul('string'), titre: nul('string'), type: choix(TYPES), sport: choix(Object.keys(SPORTS)),
  duree_min: nul('number'), km: nul('number'), dplus: nul('number'), watts: nul('number'), fc: nul('number'), ressenti: nul('number'), intensite: nul('string'), detail: nul('string'), facultatif: nul('boolean'),
}
export const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['message', 'operations'],
  properties: { message: { type: 'string' }, operations: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(CHAMPS), properties: CHAMPS } } },
}

export const CONSIGNES = `Tu es l'assistant d'entraînement intégré à l'appli de l'utilisateur, un cycliste amateur. Tu réponds en français, en le tutoyant, en phrases courtes et sans mise en forme (ni listes, ni astérisques) : ta réponse peut être lue à voix haute. Ses messages sont souvent dictés, donc corrige de toi-même les mots mal reconnus.

Tu réponds avec « message » (ce que tu lui dis) et « operations » (les changements proposés, ou une liste vide). L'appli lui montre les opérations et rien n'est appliqué tant qu'il n'a pas touché « Appliquer ». Parle donc de proposition, jamais de changement déjà fait.

Opérations, avec null pour les champs inutiles :
- deplacer : seance_id, date.
- ajouter : titre, type, date, duree_min, km, intensite, detail, facultatif.
- modifier : seance_id et seulement les champs qui changent, parmi ceux de « ajouter ».
- supprimer : seance_id.
- saisir_sortie : une sortie déjà faite, avec sport, date, duree_min, km, dplus, watts, fc, ressenti sur 10, detail pour les notes. L'appli coche la séance ; seance_id seulement si elle est à une autre date.
Les dates sont au format AAAA-MM-JJ. Utilise les identifiants du plan tels quels.

Quand il demande un changement, propose-le tout de suite avec les choix raisonnables et dis ce que tu as supposé. Pose une question seulement si tu ne peux pas deviner une information indispensable, comme la date d'un défi. Il a pu ajouter lui-même la séance dont il parle : vérifie dans le plan avant d'en créer une en double.
Regarde toujours les jours autour. Si un déplacement tombe sur une autre séance ou casse une règle, propose aussi quoi faire de l'autre séance. Rien de dur dans les 48 h avant un test. Une séance ratée ne se rattrape pas en doublant la suivante. Ne touche ni aux courses ni aux séances faites sans demande claire.
Tu ne donnes pas d'avis médical : pour une douleur, une maladie ou une reprise après une intervention, renvoie vers son médecin. N'invente jamais de chiffres de sortie.`

/** L'état actuel, relu à chaque message : le plan entier en bref, le détail des trois prochaines semaines. */
export function contexte(d: Donnees, auj: string) {
  const m = d.meta, ligne = (s: Seance) => [s.id, dateCourte(s.date) + '/' + s.date.slice(0, 4), `S${numeroSemaine(s.date, m.lundiS1)}`, s.titre, s.type, s.duree_min && dureeTexte(s.duree_min), s.intensite, s.km_prevus_estimes && `${s.km_prevus_estimes} km`,
    s.facultatif && 'facultatif', s.fait && 'FAITE', s.saute && 'EN PAUSE', s.ressenti != null && `ressenti ${s.ressenti}/10`].filter(Boolean).join(' | ')
  const acts = d.activites.filter(a => a.date && a.date >= plusJours(auj, -21) && a.date <= auj)
  return [
    `Aujourd'hui : ${dateLongue(auj)} (${auj}). Prénom : ${m.prenom}. FTP ${m.ftp} W. 5 km de référence ${chrono(m.ref5k)}.`,
    'Jours à venir : ' + Array.from({ length: 14 }, (_, i) => plusJours(auj, i)).map(x => `${dateCourte(x)} = ${x}`).join(', '),
    'RÈGLES DU PLAN', ...m.modeEmploi.map(r => `${r.sujet} : ${r.texte}`),
    'COURSES', ...d.courses.map(c => `${c.nom} | ${c.date ?? c.date_texte} | ${c.statut} | priorité ${c.priorite} | ${c.objectif}`),
    'PLAN (identifiant | date | semaine | titre | type | …)', ...d.seances.filter(s => s.date >= plusJours(auj, -14)).map(ligne),
    'DÉTAIL DES TROIS PROCHAINES SEMAINES', ...d.seances.filter(s => s.date >= auj && ecartJours(auj, s.date) <= 21).map(s => `${s.id} : ${s.detail}`),
    'SORTIES DES TROIS DERNIÈRES SEMAINES', ...(acts.length ? acts.map(a => [a.date, SPORTS[a.sport], a.km != null && `${nbs(a.km)} km`, a.dureeMin && dureeTexte(a.dureeMin), a.watts && `${a.watts} W`, a.ressenti != null && `ressenti ${a.ressenti}/10`, a.notes].filter(Boolean).join(' | ')) : ['aucune']),
    'MATÉRIEL', ...d.pieces.map(p => `${p.nom} : ${nbs(compteur(p, d.activites, d.evenements), 1)} km sur ${p.seuil}`),
  ].join('\n')
}

export interface Projet { lignes: string[]; alertes: string[]; seances: Seance[]; supprimees: string[]; activites: Activite[] }
const dateOk = (x: string | null): x is string => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x + 'T00:00:00Z').toISOString().startsWith(x)
const positif = (x: number | null, max: number) => x == null || (Number.isFinite(x) && x >= 0 && x <= max)

/** Contrôle les opérations et calcule le résultat, sans rien écrire. Une seule opération invalide annule tout. */
export function preparer(d: Donnees, ops: Operation[], auj: string, id: (p: string) => string): Projet {
  const plan = new Map(d.seances.map(s => [s.id, s])), touchees = new Set<string>(), supprimees: string[] = [], activites: Activite[] = [], lignes: string[] = []
  const erreur = (t: string): never => { throw new Error(t) }
  for (const o of ops) {
    if (!ACTIONS.includes(o.action) || !positif(o.duree_min, 1440) || !positif(o.km, 1000) || !positif(o.dplus, 20000) || !positif(o.watts, 2000) || !positif(o.fc, 250) || !positif(o.ressenti, 10) || (o.type != null && !TYPES.includes(o.type))) erreur('Une valeur proposée est incohérente.')
    if (o.date != null && !dateOk(o.date)) erreur('Une date proposée est invalide.')
    if (o.action === 'saisir_sortie') {
      if (!dateOk(o.date) || o.date > auj || !o.sport || !(o.sport in SPORTS)) erreur('Il manque la date ou le sport de la sortie.')
      const sport = o.sport!, date = o.date!
      if (!o.km && (!o.duree_min || sport === 'velo_dehors' || sport === 'velo_ht')) erreur('Il manque la distance ou la durée de la sortie.')
      const lie = o.seance_id ? plan.get(o.seance_id) ?? erreur('Séance introuvable.') : proposerSeance([...plan.values()], date, sport)
      activites.push({ id: id('a'), date, sport, seanceId: lie?.id ?? null, dureeMin: o.duree_min, km: o.km, dplus: o.dplus, watts: o.watts, fc: o.fc, ressenti: o.ressenti, notes: o.detail ?? '', nutrition: null, repasVeille: '', repasMatin: '', importee: false, ordre: Date.now() + activites.length })
      if (lie) { plan.set(lie.id, { ...lie, fait: true, saute: false, ressenti: o.ressenti ?? lie.ressenti }); touchees.add(lie.id) }
      lignes.push(`Saisir : ${SPORTS[sport]}, ${dateCourte(date)}${o.km ? `, ${nbs(o.km)} km` : ''}${o.duree_min ? `, ${dureeTexte(o.duree_min)}` : ''}${lie ? `, séance « ${lie.titre} » cochée` : ''}`)
      continue
    }
    const champs = {
      ...(o.titre != null && { titre: o.titre }), ...(o.type != null && { type: o.type }), ...(o.date != null && { date: o.date }), ...(o.detail != null && { detail: o.detail }), ...(o.intensite != null && { intensite: o.intensite }),
      ...(o.facultatif != null && { facultatif: o.facultatif }), ...(o.km != null && { km_prevus_estimes: o.km }), ...(o.duree_min != null && { duree_min: o.duree_min, duree_texte: dureeTexte(o.duree_min) }),
    }
    if (o.action === 'ajouter') {
      if (!dateOk(o.date) || !o.titre?.trim() || !o.type) erreur('Il manque le titre, le type ou la date de la séance à ajouter.')
      const n: Seance = { id: id('s'), semaine: '', date: o.date!, titre: '', type: o.type!, detail: '', duree_texte: '', duree_min: null, intensite: '', phase: d.seances.findLast(x => x.date <= o.date!)?.phase ?? '', facultatif: false, km_prevus_estimes: null, dplus_prevu_estime: null, fait: false, ressenti: null, notes: '', saute: false, ...champs }
      plan.set(n.id, n); touchees.add(n.id); lignes.push(`Ajouter : ${n.titre}, ${dateCourte(n.date)}${n.km_prevus_estimes ? `, ${nbs(n.km_prevus_estimes)} km` : ''}${n.duree_texte ? `, ${n.duree_texte}` : ''}`)
      continue
    }
    const s = plan.get(o.seance_id ?? '') ?? erreur('Une séance proposée est introuvable dans ton plan.')
    if (o.action === 'supprimer') { plan.delete(s.id); touchees.delete(s.id); supprimees.push(s.id); lignes.push(`Supprimer : ${s.titre}, ${dateCourte(s.date)}`); continue }
    if (o.action === 'deplacer' && !dateOk(o.date)) erreur('Il manque la nouvelle date.')
    const n = { ...s, ...(o.action === 'deplacer' ? { date: o.date! } : champs) }
    plan.set(s.id, n); touchees.add(s.id)
    const modifs = [n.titre !== s.titre && `« ${n.titre} »`, n.duree_min !== s.duree_min && n.duree_texte, n.km_prevus_estimes !== s.km_prevus_estimes && `${nbs(n.km_prevus_estimes!)} km`, n.intensite !== s.intensite && n.intensite, n.detail !== s.detail && 'nouveau détail', n.type !== s.type && 'nouveau type', n.facultatif !== s.facultatif && (n.facultatif ? 'facultative' : 'non facultative')].filter(Boolean)
    if (n.date !== s.date) lignes.push(`Déplacer : ${s.titre}, du ${dateCourte(s.date)} au ${dateCourte(n.date)}`)
    if (modifs.length) lignes.push(`Modifier : ${s.titre}, ${modifs.join(', ')}`)
  }
  const final = [...plan.values()], seances = [...touchees].map(i => plan.get(i)!)
  const alertes = new Set(seances.filter(s => active(s) && !s.fait).flatMap(s => {
    const meme = final.filter(x => x.id !== s.id && active(x) && !x.fait && x.date === s.date)
    return [...avertissements(s, s.date, final, d.courses), ...meme.map(x => `Deux séances le même jour (« ${x.titre} » aussi).`)].map(a => `${s.titre}, ${dateCourte(s.date)} : ${a}`)
  }))
  return { lignes, alertes: [...alertes], seances, supprimees, activites }
}
