import 'fake-indexeddb/auto'
import { existsSync, readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as c from './lib/calculs'
import * as j from './lib/dates'
import { annulerPause, appliquerProgramme, changerPiece, charger, creerPause, db, enregistrerActivite, exporter, importer, importerPlan, initialiser, majAFaire, supprimerActivite } from './db'
import type { Activite, Post, Sport } from './types'

const CHEMIN = '../donnees-initiales.json' // données personnelles : hors du dépôt
const depart = existsSync(CHEMIN) ? JSON.parse(readFileSync(CHEMIN, 'utf8')) : null
const act = (sport: Sport, km: number, date = '2026-12-26', x: Partial<Activite> = {}): Activite => ({
  id: 'a' + Math.random(), date, sport, seanceId: null, dureeMin: 60, km, dplus: null, watts: null, fc: null, ressenti: null,
  notes: '', nutrition: null, repasVeille: '', repasMatin: '', importee: false, ordre: 0, ...x })
const tout = async () => (await charger())!
const kms = async () => { const d = await tout(); return d.pieces.map(p => c.compteur(p, d.activites, d.evenements)) }

describe('calculs purs', () => {
  it('dates en français, sans décalage au changement d’heure', () => {
    expect(j.dateCourte('2027-01-06')).toBe('mercredi 6/01')
    expect(j.dateCourte('2027-04-17')).toBe('samedi 17/04')
    expect(j.ecartJours('2026-12-22', '2027-05-09')).toBe(138)
    expect(j.lundiDe('2027-05-09')).toBe('2027-05-03')
  })
  it('lecture des nombres et chronos', () => {
    expect(c.lire('40,25')).toBe(40.25); expect(c.lire('')).toBeNull(); expect(c.lire('abc')).toBeNull()
    expect(c.lireChrono('32:30')).toBe(1950); expect(c.lireChrono('1:10:00')).toBe(4200); expect(c.lireChrono('32:75')).toBeNull()
    expect(c.chrono(389.6)).toBe('6:30'); expect(c.chrono(359.7)).toBe('6:00')
  })
  it('allure et vitesse', () => { expect(c.chrono(c.allure(32.5, 5)!)).toBe('6:30'); expect(c.vitesse(90, 30)).toBe(20); expect(c.allure(30, 0)).toBeNull() })
  it('3 compotes de 25 g + 1 gel de 25 g en 3 h = 100 g, 33 g/h', () => {
    const t = c.totalGlucides([{ glucides: 25, quantite: 3 }, { glucides: 25, quantite: 1 }])
    expect(t).toBe(100); expect(Math.round(c.parHeure(t, 180)!)).toBe(33)
  })
  it('états d’une pièce', () => {
    expect(c.etatPiece(849.9, 1000, 150)).toBe('ok'); expect(c.etatPiece(850, 1000, 150)).toBe('bientot'); expect(c.etatPiece(1000, 1000, 150)).toBe('controler')
  })
  it('zones en watts', () => { expect(c.watts(185, 56)).toBe(104); expect(c.watts(185, 75)).toBe(139) })
})


describe.skipIf(!depart)('avec les données de départ', () => {
  beforeEach(() => initialiser(depart))
  it('importe tout, compteurs justes, semaines cohérentes', async () => {
    const d = await tout()
    expect([d.seances.length, d.courses.length, d.activites.length]).toEqual([91, 8, 19])
    expect(await kms()).toEqual([depart.transmission.totaux_au_2026_12_20.chaine_km, depart.transmission.totaux_au_2026_12_20.cassette_km])
    for (const s of d.seances) expect(`S${j.numeroSemaine(s.date, d.meta.lundiS1)}`).toBe(s.semaine)
  })
  it('dehors compte pour les deux pièces, Zwift pour la chaîne seule', async () => {
    const [ch, ca] = await kms()
    await enregistrerActivite(act('velo_dehors', 40)); expect(await kms()).toEqual([ch + 40, ca + 40])
    await enregistrerActivite(act('velo_ht', 30)); expect(await kms()).toEqual([ch + 70, ca + 40])
    await enregistrerActivite(act('cap', 10)); expect(await kms()).toEqual([ch + 70, ca + 40])
  })
  it('changer la chaîne remet son compteur à zéro, même après une sortie du jour', async () => {
    const [, ca] = await kms()
    await enregistrerActivite(act('velo_dehors', 40)); await changerPiece('chaine', '2026-12-26', '')
    expect(await kms()).toEqual([0, ca + 40])
    await enregistrerActivite(act('velo_ht', 20)); expect((await kms())[0]).toBe(20)
  })
  it('avertit pour deux jours de vélo, la veille de course et plus de 3 jours', async () => {
    const d = await tout(), get = (id: string) => d.seances.find(s => s.id === id)!
    const w = (id: string, date: string) => c.avertissements(get(id), date, d.seances, d.courses).join(' ')
    expect(w('s005', '2027-01-03')).toMatch(/Deux jours de vélo de suite/)
    expect(w('s005', '2026-12-30')).toBe('')
    expect(w('s046', '2027-03-27')).toMatch(/veille d'une course/)
    const serie = [0, 1, 2].map(n => ({ ...get('s002'), id: 'x' + n, date: j.plusJours('2027-08-01', n) }))
    expect(c.avertissements(get('s002'), '2027-08-04', serie, []).join()).toMatch(/4 jours de sport/)
    expect(c.avertissements(get('s002'), '2027-08-04', serie.slice(1), [])).toEqual([])
  })
  it('lie l’activité, coche la séance, décoche à la suppression', async () => {
    let d = await tout()
    const s = c.proposerSeance(d.seances, '2026-12-26', 'velo_dehors')!
    expect(s.id).toBe('s003'); expect(c.proposerSeance(d.seances, '2026-12-26', 'cap')).toBeNull()
    const a = act('velo_dehors', 30, '2026-12-26', { seanceId: s.id, ressenti: 6 })
    await enregistrerActivite(a); d = await tout()
    expect(d.seances.find(x => x.id === 's003')).toMatchObject({ fait: true, ressenti: 6 })
    expect(c.prochaineSeance(d.seances, '2026-12-26')!.id).toBe('s004')
    await supprimerActivite(a); expect((await db.seances.get('s003'))!.fait).toBe(false)
  })
  it('export → réinitialisation → import restitue exactement', async () => {
    await enregistrerActivite(act('velo_dehors', 40.25)); await db.produits.add({ id: 'p1', nom: 'Compote', categorie: 'compote', glucides: 25, volumeMl: null, note: '' })
    const sauv = JSON.parse(JSON.stringify(await exporter('2027-01-01')))
    await initialiser(depart); await importer(sauv)
    expect(await exporter('2027-01-01')).toEqual(sauv); expect((await tout()).meta.dernierExport).toBe('2027-01-01')
    await expect(importer({ format: 'autre' })).rejects.toThrow(); expect((await tout()).seances.length).toBe(91)
  })
  it('import d’un nouveau plan : garde le fait et les liens', async () => {
    await enregistrerActivite(act('velo_dehors', 30, '2026-12-26', { id: 'z', seanceId: 's003' }))
    await db.seances.update('s001', { fait: true, notes: 'ok' })
    const plan = depart.plan.seances.filter((s: any) => s.id !== 's001').map((s: any) => ({ ...s, id: 'n' + s.id }))
    await importerPlan({ seances: plan })
    const d = await tout()
    expect(d.seances.length).toBe(91)
    expect(d.seances.find(s => s.id === 'ns003')!.fait).toBe(true); expect(d.activites.find(a => a.id === 'z')!.seanceId).toBe('ns003')
    expect(d.seances.find(s => s.id === 's001')!.notes).toBe('ok')
  })
  it('pause puis annulation', async () => {
    await creerPause('2027-01-28', '2027-02-06', 'x', true)
    expect((await tout()).seances.filter(s => s.saute).map(s => s.id)).toEqual(['s020', 's021', 's022', 's023'])
    await annulerPause((await tout()).meta.pauses[0].id); expect((await tout()).seances.some(s => s.saute)).toBe(false)
  })
  it('projection de la chaîne', async () => {
    const d = await tout(), p = d.pieces[0]
    const date = c.projection(p, 503.75, d.seances, d.courses, '2026-12-22', 21, 28)
    expect(date && date > '2027-01-10' && date < '2027-03-10').toBe(true)
    expect(c.kmPrevus(d.seances.find(s => s.id === 's067')!, d.courses, 21, 28)).toBe(120)
  })
  it('publications : sauvegardées, restaurées, et une ancienne sauvegarde passe encore', async () => {
    const post = (id: string, date: string | null): Post => ({ id, date, heure: '18:00', titre: id, reseaux: ['instagram'], format: 'Vidéo courte', statut: 'idee', accroche: '', contenu: '', legende: '', lien: '' })
    await db.posts.bulkAdd([post('idee', null), post('b', '2027-01-05'), post('a', '2027-01-02')])
    expect((await tout()).posts.map(p => p.id)).toEqual(['a', 'b', 'idee'])
    const s = JSON.parse(JSON.stringify(await exporter('x'))); await db.posts.clear(); await importer(s); expect((await tout()).posts).toHaveLength(3)
    const { posts, ...anciennes } = s.tables; await importer({ ...s, version: 1, tables: anciennes }); expect((await tout()).posts).toEqual([]); expect((await tout()).seances).toHaveLength(91)
    await expect(importer({ ...s, tables: anciennes })).rejects.toThrow()
  })
})

const CHEMIN_MAJ = '../maj-2027-01-01.json', maj = existsSync(CHEMIN_MAJ) ? JSON.parse(readFileSync(CHEMIN_MAJ, 'utf8')) : null
describe.skipIf(!depart || !maj)('programme 2027', () => {
  const noel = async () => { // l'état laissé par les mises à jour de décembre
    await initialiser(depart); const s2 = (await db.seances.get('s002'))!
    await db.seances.add({ ...s2, id: 'noel2026', date: '2026-12-23', titre: 'Ride de Noël', type: 'velo_route' })
    await db.seances.update('s002', { date: '2026-12-24' }); await db.seances.update('s001', { date: '2026-12-30' }); await db.seances.delete('s005')
    await db.posts.bulkAdd(maj.postsAvant); await db.meta.put({ cle: 'majs', valeur: ['noel-2026', 'calendrier-2026-12-23'] })
  }
  const attendu = () => maj.seances.map((s: any) => `${s.date} ${s.titre} ${s.fait}`).sort()
  const obtenu = async () => (await tout()).seances.map(s => `${s.date} ${s.titre} ${s.fait}`).sort()
  const ordre = (l: Post[]) => [...l].sort((a, b) => a.id.localeCompare(b.id))
  it('donne exactement le nouveau plan et le nouveau calendrier, depuis décembre comme depuis zéro', async () => {
    for (const preparer of [noel, () => initialiser(depart)]) {
      await preparer(); expect(majAFaire(await tout())).toBe(true); expect(await appliquerProgramme(maj)).toBe(true)
      const d = await tout(); expect(await obtenu()).toEqual(attendu()); expect(ordre(d.posts)).toEqual(ordre(maj.posts)); expect(d.activites).toHaveLength(19)
      expect(d.courses.map(x => x.id).sort()).toEqual(maj.courses.map((x: any) => x.id).sort()); expect(d.courses.filter(x => x.date === '2027-04-25')).toHaveLength(1)
      expect(d.meta.testsPlanifies).toEqual({ ftp: ['2027-01-02', '2027-02-22'], cinqKm: ['2027-01-07'] }); expect(await kms()).toEqual([503.75, 324.13])
      for (const s of d.seances) expect(`S${j.numeroSemaine(s.date, d.meta.lundiS1)}`).toBe(s.semaine)
      expect(d.seances.find(s => s.date === '2027-01-09')!.tournage!.niveau).toBe('Quelques plans + photo')
      expect(await appliquerProgramme(maj)).toBe(false); expect(majAFaire(d)).toBe(false)
    }
  })
  it('garde ce qui a été fait, noté, saisi ou modifié sur le téléphone', async () => {
    await noel()
    await enregistrerActivite(act('velo_dehors', 21, '2026-12-23', { id: 'ride', seanceId: 'noel2026', ressenti: 4 }))
    await db.seances.update('s003', { fait: true, notes: 'vent' }); await db.seances.update('s004', { fait: true })
    await db.seances.add({ ...(await db.seances.get('s010'))!, id: 'sperso', date: '2027-02-02', titre: 'À moi' })
    await db.courses.update('duathlon_avril', { statut: 'inscrit' })
    await db.posts.update('calP052', { legende: 'ma légende' }); await db.posts.update('calP024', { statut: 'publie' }); await db.posts.delete('calP119'); await db.posts.delete('calP015')
    await db.posts.add({ ...maj.posts[0], id: 'pmoi', titre: 'Mon post', date: '2027-01-03' })
    await appliquerProgramme(maj); const d = await tout(), s = (id: string) => d.seances.find(x => x.id === id), p = (id: string) => d.posts.find(x => x.id === id)
    expect(s('s001')).toMatchObject({ date: '2026-12-23', fait: true, ressenti: 4 }); expect(d.activites.find(a => a.id === 'ride')!.seanceId).toBe('s001')
    expect(s('s003')).toMatchObject({ date: '2026-12-27', notes: 'vent' }); expect(d.seances.filter(x => x.date === '2026-12-28')).toHaveLength(1); expect(s('sperso')).toBeDefined(); expect(d.seances).toHaveLength(93)
    expect(d.courses.find(x => x.date === '2027-04-25')!.statut).toBe('inscrit')
    expect(p('calP052')).toMatchObject({ legende: 'ma légende', date: '2027-02-10' }); expect(p('calP024')).toMatchObject({ statut: 'publie', date: '2027-01-09' })
    expect(p('calP119')).toBeUndefined(); expect(p('calP015')).toMatchObject({ date: '2027-01-19' }); expect(p('pmoi')).toBeDefined()
  })
  it('un fichier incomplet ne touche à rien', async () => { await noel(); await expect(appliquerProgramme({ seances: maj.seances })).rejects.toThrow(); expect(majAFaire(await tout())).toBe(true); expect(await db.seances.get('noel2026')).toBeDefined() })
  it('notifications : le texte vient du téléphone', async () => {
    const montre: any[] = [], ecoute: Record<string, (e: any) => void> = {}
    const sw = { registration: { scope: 'https://x/', showNotification: async (titre: string, o: any) => { montre.push({ titre, ...o }) } }, addEventListener: (n: string, f: any) => { ecoute[n] = f } }
    new Function('self', 'indexedDB', readFileSync('public/notifs-sw.js', 'utf8'))(sw, indexedDB)
    const recevoir = async (jour: string, moment: string) => { vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${jour}T09:00:00`) }); let p: any; ecoute.push({ data: { text: () => moment }, waitUntil: (x: any) => { p = x } }); await p; vi.useRealTimers(); return montre.at(-1) }
    await initialiser(depart); await appliquerProgramme(maj)
    const sortie = await recevoir('2027-01-09', 'matin')
    expect(sortie.titre).toBe("Aujourd'hui : Sortie longue"); expect(sortie.body).toBe(`1h45 · Z2 · environ 38 km\nÀ filmer : ${maj.seances.find((s: any) => s.id === 's009').tournage.quoi}`); expect(sortie.data).toBe('#/plan/s009')
    expect(await recevoir('2027-01-04', 'matin')).toMatchObject({ titre: "À filmer aujourd'hui" })
    expect((await recevoir('2027-01-07', 'soir')).body).toBe(`${maj.posts.find((p: Post) => p.date === '2027-01-07').titre} (Vidéo face cam)`); expect((await recevoir('2027-03-16', 'soir')).titre).toBe('2 publications à mettre en ligne')
    await db.seances.update('s009', { fait: true }); expect((await recevoir('2027-01-09', 'matin')).titre).toBe("Pas de séance aujourd'hui")
    const { prive } = { prive: depart.evenements_sante.map((e: any) => e.libelle) } // rien de médical sur l'écran verrouillé
    for (const s of maj.seances.filter((x: any) => !x.fait && x.type !== 'repos')) { const n = await recevoir(s.date, 'matin'); for (const mot of prive.join(' ').split(/[^\p{L}]+/u).filter((w: string) => w.length > 8)) expect(`${n.titre} ${n.body}`.toLowerCase()).not.toContain(mot.toLowerCase()) }
  })
})
