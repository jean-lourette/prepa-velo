import 'fake-indexeddb/auto'
import { existsSync, readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import * as c from './lib/calculs'
import * as j from './lib/dates'
import { ajouterCalendrier, annulerPause, calendrierAFaire, appliquerMaj, changerPiece, charger, creerPause, db, enregistrerActivite, exporter, importer, importerPlan, initialiser, supprimerActivite } from './db'
import type { Activite, Post, Seance, Sport } from './types'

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
  it('calendrier livré : ajouté une fois, sans toucher aux publications déjà saisies', async () => {
    const post = (id: string, titre: string): Post => ({ id, date: '2027-01-05', heure: '', titre, reseaux: [], format: 'Vidéo', statut: 'idee', accroche: '', contenu: '', legende: '', lien: '' })
    await db.posts.bulkAdd([post('moi', 'Épisode A'), { ...post('calP2', 'À moi'), statut: 'pret' }])
    await expect(ajouterCalendrier({ posts: [{ id: 'x' }] })).rejects.toThrow(); expect(calendrierAFaire(await tout())).toBe(true)
    const livre = { posts: [post('calP1', 'ÉPISODE A'), post('calP2', 'autre'), post('calP3', 'Épisode C')] }
    expect(await ajouterCalendrier(livre)).toBe(1); let d = await tout()
    expect(d.posts.map(p => p.id)).toEqual(['calP2', 'calP3', 'moi']); expect(d.posts[0]).toMatchObject({ titre: 'À moi', statut: 'pret' }); expect(calendrierAFaire(d)).toBe(false)
    await db.posts.delete('calP3'); expect(await ajouterCalendrier(livre)).toBe(0); expect((await tout()).posts).toHaveLength(2)
    await appliquerMaj(); expect((await tout()).meta.majs).toHaveLength(2)
  })
  it('mise à jour du plan : ride le 23, footing le 24, FTP le 30/12, une seule fois', async () => {
    const autres = (l: Seance[]) => l.filter(s => !['s001', 's002', 's005', 'noel2026'].includes(s.id))
    await db.seances.update('s003', { notes: 'à moi' }); const avant = await tout()
    expect(await appliquerMaj()).toBe(true); const d = await tout()
    expect(d.seances.filter(s => s.date <= '2026-12-30').map(s => `${s.date} ${s.titre}`)).toEqual(['2026-12-23 Ride de Noël', '2026-12-24 Footing détente', '2026-12-26 Sortie Z2', '2026-12-28 Footing + accélérations', '2026-12-30 Test FTP #1'])
    expect(autres(d.seances)).toEqual(autres(avant.seances)); expect(d.activites).toEqual(avant.activites)
    expect(d.meta.testsPlanifies.ftp).toEqual(['2026-12-30', '2027-02-22']); expect(d.meta.protocoleFtp[0].texte).toMatch(/^Mercredi 30 décembre/)
    await db.seances.update('s001', { date: '2026-12-31' }); expect(await appliquerMaj()).toBe(false); expect((await db.seances.get('s001'))!.date).toBe('2026-12-31')
  })
  it('mise à jour du plan : respecte ce qui est déjà fait ou déjà réglé', async () => {
    await db.seances.update('s001', { fait: true }); const modele = (await db.seances.get('s003'))!
    await appliquerMaj(); expect(await db.seances.get('s001')).toMatchObject({ date: '2026-12-22', fait: true }); expect(await db.seances.get('s005')).toBeDefined()
    await initialiser(depart); await db.seances.update('s001', { date: '2026-12-30' }); await db.seances.put({ ...modele, id: 'sperso', titre: 'Défi Noël', date: '2026-12-25' })
    await appliquerMaj(); const b = (await tout()).seances
    expect(b.filter(s => s.date === '2026-12-30').map(s => s.id)).toEqual(['s001']); expect(b.filter(s => s.date === '2026-12-23').map(s => s.id)).toEqual(['sperso'])
  })
})
