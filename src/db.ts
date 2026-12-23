import Dexie, { type Table } from 'dexie'
import type { Activite, Course, Donnees, EvenementPiece, MesureFtp, Meta, Piece, Post, Produit, Seance, Test5k } from './types'
import { aujourdhui, ecartJours, lundiDe, plusJours } from './lib/dates'
import { lireChrono } from './lib/calculs'

class Base extends Dexie {
  seances!: Table<Seance, string>; activites!: Table<Activite, string>; courses!: Table<Course, string>
  pieces!: Table<Piece, string>; evenements!: Table<EvenementPiece, string>; produits!: Table<Produit, string>
  ftps!: Table<MesureFtp, string>; tests5k!: Table<Test5k, string>; posts!: Table<Post, string>
  meta!: Table<{ cle: string; valeur: unknown }, string>
  constructor() {
    super('prepa')
    this.version(1).stores({
      seances: 'id, date', activites: 'id, date, seanceId', courses: 'id', pieces: 'id', evenements: 'id, pieceId',
      produits: 'id', ftps: 'id, date', tests5k: 'id, date', meta: 'cle',
    })
    this.version(2).stores({ posts: 'id, date' })
  }
}
export const db = new Base()
const TABLES = ['seances', 'activites', 'courses', 'pieces', 'evenements', 'produits', 'ftps', 'tests5k', 'posts', 'meta'] as const
const toutes = () => TABLES.map(t => db.table(t))

export const nouvelId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export async function charger(): Promise<Donnees | null> {
  return db.transaction('r', toutes(), async () => {
    const m = await db.meta.toArray()
    if (!m.length) return null
    const [seances, activites, courses, pieces, evenements, produits, ftps, tests5k, posts] = await Promise.all([
      db.seances.toArray(), db.activites.toArray(), db.courses.toArray(), db.pieces.toArray(),
      db.evenements.toArray(), db.produits.toArray(), db.ftps.toArray(), db.tests5k.toArray(), db.posts.toArray()])
    posts.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.heure.localeCompare(b.heure) || a.id.localeCompare(b.id))
    seances.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    activites.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.ordre - a.ordre)
    courses.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
    pieces.sort((a, b) => a.ordre - b.ordre)
    evenements.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    produits.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
    ftps.sort((a, b) => a.date.localeCompare(b.date)); tests5k.sort((a, b) => a.date.localeCompare(b.date))
    return { seances, activites, courses, pieces, evenements, produits, ftps, tests5k, posts, meta: Object.fromEntries(m.map(x => [x.cle, x.valeur])) as unknown as Meta }
  })
}
export const majMeta = (v: Partial<Meta>) => db.meta.bulkPut(Object.entries(v).map(([cle, valeur]) => ({ cle, valeur })))

// ——— Données de départ
const versSeance = (s: any): Seance => ({
  id: String(s.id), semaine: s.semaine ?? '', date: s.date, titre: s.titre, type: s.type, detail: s.detail ?? '',
  duree_texte: s.duree_texte ?? '', duree_min: s.duree_min ?? null, intensite: s.intensite ?? '', phase: s.phase ?? '',
  facultatif: !!s.facultatif, km_prevus_estimes: s.km_prevus_estimes ?? null, dplus_prevu_estime: s.dplus_prevu_estime ?? null,
  fait: !!s.fait, ressenti: s.ressenti ?? null, notes: s.notes ?? s.mes_donnees ?? '', saute: !!s.saute,
})
const lundiInitial = (seances: Seance[]) => {
  const p = [...seances].sort((a, b) => a.date.localeCompare(b.date))[0]
  return plusJours(lundiDe(p.date), -7 * ((+(p.semaine.match(/\d+/)?.[0] ?? 1)) - 1))
}

export async function initialiser(d: any) {
  if (!d?.plan?.seances?.length || !d.transmission || !d.zones_velo) throw new Error("Ce fichier n'est pas le fichier de données de départ.")
  const seances: Seance[] = d.plan.seances.map(versSeance)
  const t = d.transmission, debut = t.changement_chaine_et_cassette
  const activites: Activite[] = t.sorties_depuis_changement.map((s: any) => ({
    id: `imp${String(s.n).padStart(2, '0')}`, date: s.date, sport: s.lieu === 'exterieur' ? 'velo_dehors' : 'velo_ht', seanceId: null,
    dureeMin: null, km: s.km, dplus: s.dplus, watts: null, fc: null, ressenti: null, notes: s.note ?? '', nutrition: null,
    repasVeille: '', repasMatin: '', importee: true, ordre: s.n,
  }))
  const pieces: Piece[] = [
    { id: 'chaine', nom: 'Chaîne', compte: 'toutes', seuil: t.seuils_controle_km.chaine, ordre: 1 },
    { id: 'cassette', nom: 'Cassette', compte: 'dehors', seuil: t.seuils_controle_km.cassette, ordre: 2 }]
  const evenements: EvenementPiece[] = pieces.map(p => ({ id: `ev0${p.id}`, pieceId: p.id, type: 'changement', date: debut, usure: null, note: 'Pièce neuve', exclus: [] }))
  const meta: Meta = {
    installeLe: aujourdhui(), dernierExport: null, lundiS1: lundiInitial(seances),
    prenom: d.athlete.prenom, preferences: d.nutrition.preferences, reperesEffort: d.nutrition.reperes_effort,
    idees: { veille: d.nutrition.idees_repas_riches_en_glucides.veille_au_soir, matin: d.nutrition.idees_repas_riches_en_glucides.matin_avant_sortie },
    ravitos: {}, pauses: [], sante: d.evenements_sante.map((e: any) => ({ date: e.date, libelle: e.libelle })),
    ftp: d.zones_velo.ftp_w, ftpStatut: d.zones_velo.ftp_statut, zones: d.zones_velo.zones, reperesCourses: d.zones_velo.reperes_courses,
    ref5k: lireChrono(d.allures_cap.reference_5km.temps)!, efDeclaree: d.allures_cap.ef_declaree, noteAllures: d.allures_cap.note,
    objectifs: [
      { nom: '5 km, objectif', secondes: lireChrono(d.allures_cap.objectifs['5km'].ideal)!, km: 5 },
      { nom: '5 km, sinon', secondes: lireChrono(d.allures_cap.objectifs['5km'].sinon)!, km: 5 },
      { nom: '10 km', secondes: lireChrono(d.allures_cap.objectifs['10km'])!, km: 10 }],
    coefficients: d.allures_cap.coefficients, protocoleFtp: d.tests.ftp.protocole, protocole5k: d.tests['5km'].protocole,
    testsPlanifies: { ftp: d.tests.ftp.planifies, cinqKm: d.tests['5km'].planifies },
    modeEmploi: d.mode_d_emploi, repereUsure: t.reperes_usure, regleTransmission: t.regle, margeAlerte: t.marge_alerte_km,
    vitesseDehors: 21, vitesseHt: 28,
  }
  await remplacerTout({ seances, activites, courses: d.courses, pieces, evenements, produits: [], ftps: [], tests5k: [], posts: [],
    meta: Object.entries(meta).map(([cle, valeur]) => ({ cle, valeur })) })
}

async function remplacerTout(t: Record<(typeof TABLES)[number], unknown[]>) {
  await db.transaction('rw', toutes(), async () => {
    for (const n of TABLES) { await db.table(n).clear(); await db.table(n).bulkAdd(t[n]) }
  })
}

// ——— Sauvegarde
const FORMAT = 'prepa-sauvegarde'
export async function exporter(quand = aujourdhui()) {
  const tables: any = {}
  await db.transaction('r', toutes(), async () => { for (const n of TABLES) tables[n] = await db.table(n).toArray() })
  tables.meta = tables.meta.map((m: any) => (m.cle === 'dernierExport' ? { ...m, valeur: quand } : m))
  return { format: FORMAT, version: 2, exporte_le: quand, tables }
}
export async function importer(j: any) {
  // Les sauvegardes d'avant la rubrique Réseaux n'ont pas de publications.
  const tables = j?.version === 1 ? { posts: [], ...j.tables } : j?.tables
  if (j?.format !== FORMAT || !TABLES.every(t => Array.isArray(tables?.[t])) || !tables.meta.length)
    throw new Error("Ce fichier n'est pas une sauvegarde de l'appli.")
  if (j.version > 2) throw new Error("Cette sauvegarde vient d'une version plus récente de l'appli.")
  await remplacerTout(tables)
}

/** Remplace le plan en gardant ce qui a été fait, rapproché par date et type. */
export async function importerPlan(j: any) {
  const brut = Array.isArray(j) ? j : j?.plan?.seances ?? j?.seances
  if (!Array.isArray(brut) || !brut.length) throw new Error('Aucune séance trouvée dans ce fichier.')
  const TYPES = ['velo_ht', 'velo_route', 'course_a_pied', 'enchainement', 'competition', 'test', 'bonus', 'repos']
  const mauvais = brut.find((s: any) => !s?.id || !/^\d{4}-\d{2}-\d{2}$/.test(s.date ?? '') || !s.titre || !TYPES.includes(s.type))
  if (mauvais) throw new Error(`Séance incomplète ou mal formée : ${mauvais.titre ?? mauvais.id ?? 'sans titre'}.`)
  const neuves: Seance[] = brut.map(versSeance)
  if (new Set(neuves.map(s => s.id)).size !== neuves.length) throw new Error('Deux séances portent le même identifiant.')
  return db.transaction('rw', db.seances, db.activites, db.meta, async () => {
    const anciennes = await db.seances.toArray(), acts = await db.activites.toArray()
    const lien = new Map<string, string>(), pris = new Set<string>(), gardees: Seance[] = []
    for (const a of anciennes.filter(s => s.fait || s.saute || s.notes || s.ressenti != null || acts.some(x => x.seanceId === s.id))) {
      const n = neuves.find(s => s.date === a.date && s.type === a.type && !pris.has(s.id))
      if (n) {
        pris.add(n.id); lien.set(a.id, n.id)
        Object.assign(n, { fait: a.fait || n.fait, saute: a.saute, ressenti: a.ressenti ?? n.ressenti, notes: a.notes || n.notes })
      } else if (a.fait || acts.some(x => x.seanceId === a.id)) gardees.push(a) // faite mais absente du nouveau plan
    }
    const ids = new Set(neuves.map(s => s.id))
    for (const g of gardees) { const id = ids.has(g.id) ? nouvelId('g') : g.id; lien.set(g.id, id); neuves.push({ ...g, id }) }
    await db.seances.clear(); await db.seances.bulkAdd(neuves)
    for (const x of acts) if (x.seanceId) await db.activites.update(x.id, { seanceId: lien.get(x.seanceId) ?? null })
    const pauses = ((await db.meta.get('pauses'))?.valeur ?? []) as Meta['pauses']
    await majMeta({ pauses: pauses.map(p => ({ ...p, seances: p.seances.flatMap(i => lien.get(i) ?? []) })), ravitos: {},
      ...(/\d/.test(neuves[0].semaine) ? { lundiS1: lundiInitial(neuves) } : {}) })
    return { total: neuves.length, conservees: lien.size }
  })
}

// ——— Activités
export async function enregistrerActivite(a: Activite) {
  await db.transaction('rw', db.activites, db.seances, async () => {
    const avant = await db.activites.get(a.id)
    await db.activites.put(a)
    if (avant?.seanceId && avant.seanceId !== a.seanceId) await decocherSiOrpheline(avant.seanceId)
    if (a.seanceId) await db.seances.update(a.seanceId, { fait: true, saute: false, ...(a.ressenti != null ? { ressenti: a.ressenti } : {}) })
  })
}
export async function supprimerActivite(a: Activite) {
  await db.transaction('rw', db.activites, db.seances, async () => {
    await db.activites.delete(a.id)
    if (a.seanceId) await decocherSiOrpheline(a.seanceId)
  })
}
async function decocherSiOrpheline(id: string) {
  if (!(await db.activites.where('seanceId').equals(id).count())) await db.seances.update(id, { fait: false })
}
export async function supprimerSeance(id: string) {
  await db.transaction('rw', db.activites, db.seances, async () => {
    await db.activites.where('seanceId').equals(id).modify({ seanceId: null })
    await db.seances.delete(id)
  })
}

// ——— Pauses
export async function creerPause(debut: string, fin: string, motif: string, medical: boolean) {
  if (ecartJours(debut, fin) < 0) throw new Error('La fin doit être après le début.')
  await db.transaction('rw', db.seances, db.meta, async () => {
    const s = await db.seances.where('date').between(debut, fin, true, true).filter(x => !x.fait && !x.saute).toArray()
    await db.seances.bulkPut(s.map(x => ({ ...x, saute: true })))
    const p = ((await db.meta.get('pauses'))?.valeur ?? []) as Meta['pauses']
    await majMeta({ pauses: [...p, { id: nouvelId('p'), debut, fin, motif, medical, seances: s.map(x => x.id) }] })
  })
}
export async function annulerPause(id: string) {
  await db.transaction('rw', db.seances, db.meta, async () => {
    const p = ((await db.meta.get('pauses'))?.valeur ?? []) as Meta['pauses']
    for (const s of p.find(x => x.id === id)?.seances ?? []) await db.seances.update(s, { saute: false })
    await majMeta({ pauses: p.filter(x => x.id !== id) })
  })
}

// ——— Pièces
export async function changerPiece(pieceId: string, date: string, note: string) {
  const memeJour = await db.activites.where('date').equals(date).primaryKeys()
  await db.evenements.add({ id: nouvelId('e'), pieceId, type: 'changement', date, usure: null, note, exclus: memeJour })
}

// ——— Changement de plan livré avec une mise à jour, appliqué une seule fois
const MAJ = 'noel-2026'
export const majAFaire = (d: Donnees) => !d.meta.majs?.includes(MAJ)
/** Ride de Noël le 23/12, footing le 24/12, test FTP le 30/12 à la place de l'endurance. Ne touche pas à ce qui est fait ou déjà réglé à la main. */
export const appliquerMaj = () => db.transaction('rw', db.seances, db.activites, db.meta, async () => {
  const majs = ((await db.meta.get('majs'))?.valeur ?? []) as string[]
  if (majs.includes(MAJ)) return false
  await majMeta({ majs: [...majs, MAJ] })
  const [test, footing, endurance] = await db.seances.bulkGet(['s001', 's002', 's005'])
  if (test?.type !== 'test' || footing?.type !== 'course_a_pied') return false // autre plan importé
  const ride = '2026-12-23', ftp = '2026-12-30'
  // Un ride déjà ajouté à la main est déplacé plutôt que doublé.
  const perso = (await db.seances.where('date').between('2026-12-21', '2026-12-27', true, true).toArray())
    .filter(s => !/^s\d{3}$/.test(s.id) && ['velo_route', 'velo_ht', 'bonus'].includes(s.type))
  const noel = perso.find(s => /no[eë]l|défi/i.test(s.titre))
  if (noel) { if (!noel.fait) await db.seances.update(noel.id, { date: ride }) }
  else if (!perso.some(s => s.date === ride)) await db.seances.add({
    ...footing, id: 'noel2026', date: ride, titre: 'Ride de Noël', type: 'velo_route', detail: '20 km tranquilles pour ton défi de Noël, en Z2, sans forcer.',
    duree_texte: '1h', duree_min: 60, intensite: 'Z2', facultatif: false, km_prevus_estimes: 20, dplus_prevu_estime: null, fait: false, ressenti: null, notes: '', saute: false })
  if (footing.date === ride && !footing.fait) await db.seances.update('s002', { date: '2026-12-24', detail: footing.detail.replace('après le test', 'après le ride de Noël') })
  if (test.fait) return true
  const bouge = test.date === '2026-12-22'
  if (bouge) {
    await db.seances.update('s001', { date: ftp, semaine: endurance?.semaine ?? test.semaine })
    const lire = async (c: string) => (await db.meta.get(c))?.valeur
    const t = await lire('testsPlanifies') as Meta['testsPlanifies'], p = await lire('protocoleFtp') as Meta['protocoleFtp']
    await majMeta({ testsPlanifies: { ...t, ftp: t.ftp.map(x => (x === test.date ? ftp : x)) }, protocoleFtp: p.map(e => ({ ...e, texte: e.texte.replace('Mardi 22 décembre', 'Mercredi 30 décembre') })) })
  }
  if ((bouge || test.date === ftp) && endurance?.date === ftp && !endurance.fait
    && !(await db.activites.where('seanceId').equals('s005').count())) await db.seances.delete('s005')
  return true
})

// ——— Calendrier éditorial livré avec une mise à jour, ajouté une seule fois
const CALENDRIER = 'calendrier-2026-12-23'
export const calendrierAFaire = (d: Donnees) => !d.meta.majs?.includes(CALENDRIER)
/** Ajoute les publications livrées sans toucher à celles déjà saisies ; une même date avec le même titre n'est pas doublée. */
export const ajouterCalendrier = (j: any) => db.transaction('rw', db.posts, db.meta, async () => {
  if (!Array.isArray(j?.posts) || !j.posts.every((p: any) => p?.id && p.titre && p.statut)) throw new Error('Le calendrier reçu est incomplet.')
  const majs = ((await db.meta.get('majs'))?.valeur ?? []) as string[]
  if (majs.includes(CALENDRIER)) return 0
  const cle = (p: Post) => `${p.date}|${p.titre.trim().toLowerCase()}`
  const la = await db.posts.toArray(), ids = new Set(la.map(p => p.id)), vus = new Set(la.map(cle))
  const neuves = (j.posts as Post[]).filter(p => !ids.has(p.id) && !vus.has(cle(p)))
  await db.posts.bulkAdd(neuves)
  await majMeta({ majs: [...majs, CALENDRIER] })
  return neuves.length
})
