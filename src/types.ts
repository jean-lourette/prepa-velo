export type TypeSeance = 'velo_ht' | 'velo_route' | 'course_a_pied' | 'enchainement' | 'competition' | 'test' | 'bonus' | 'repos'
export type Sport = 'velo_dehors' | 'velo_ht' | 'cap' | 'natation' | 'renfo'

export interface Seance {
  id: string; semaine: string; date: string; titre: string; type: TypeSeance; detail: string
  duree_texte: string; duree_min: number | null; intensite: string; phase: string; facultatif: boolean
  km_prevus_estimes: number | null; dplus_prevu_estime: number | null
  fait: boolean; ressenti: number | null; notes: string; saute: boolean
  /** Ce qu'il faut filmer pendant la séance, et pour quel contenu. */
  tournage?: Tournage
}
export interface Tournage { niveau: string; quoi: string; pour: string }
export interface LigneProduit { produitId: string; nom: string; glucides: number; volumeMl: number | null; quantite: number }
export interface NutritionEffort { produits: LigneProduit[]; volumeMl: number | null; boisson: string; tolerance: number | null; note: string }
export interface Activite {
  id: string; date: string | null; sport: Sport; seanceId: string | null
  dureeMin: number | null; km: number | null; dplus: number | null; watts: number | null; fc: number | null
  ressenti: number | null; notes: string; nutrition: NutritionEffort | null
  repasVeille: string; repasMatin: string; importee: boolean; ordre: number
}
export interface Course {
  id: string; nom: string; date: string | null; date_texte: string; heure?: string; lieu?: string; format: string
  distance_km?: number | null; dplus_m?: number | null; statut: 'inscrit' | 'envisage' | 'a_confirmer' | 'annule'
  priorite: 'A' | 'B' | 'C'; objectif: string; notes: string | null; source?: string
  resultat_temps?: string; resultat_classement?: string; resultat_notes?: string
}
export interface Piece { id: string; nom: string; compte: 'toutes' | 'dehors'; seuil: number; ordre: number }
export interface EvenementPiece {
  id: string; pieceId: string; type: 'changement' | 'mesure'; date: string; usure: number | null; note: string
  /** Sorties du même jour déjà roulées avec l'ancienne pièce : elles ne comptent pas pour la nouvelle. */
  exclus: string[]
}
export interface Produit { id: string; nom: string; categorie: string; glucides: number; volumeMl: number | null; note: string }
export interface MesureFtp { id: string; date: string; ftp: number; methode: string }
export interface Test5k { id: string; date: string; secondes: number; origine: string }
export interface Pause { id: string; debut: string; fin: string; motif: string; medical: boolean; seances: string[] }
export interface Zone { code: string; nom: string; min_pct: number | null; max_pct: number; ressenti: string; usage: string }

export type Reseau = 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'strava' | 'linkedin'
export type StatutPost = 'idee' | 'script' | 'a_confirmer' | 'a_tourner' | 'a_monter' | 'pret' | 'programme' | 'publie'
/** Une publication du calendrier éditorial. Sans date, c'est une idée en réserve. */
export interface Post {
  id: string; date: string | null; heure: string; titre: string; reseaux: Reseau[]; format: string
  statut: StatutPost; accroche: string; contenu: string; legende: string; lien: string
  /** Absents des publications créées avant l'arrivée du calendrier. L'heure principale est celle d'Instagram. */
  heureTiktok?: string; serie?: string; calendrier?: '' | 'principal' | 'secondaire'; bloque?: boolean; materiel?: string; stats?: string
}

export interface Meta {
  installeLe: string; dernierExport: string | null; lundiS1: string
  prenom: string; preferences: string[]; reperesEffort: string[]
  idees: { veille: string[]; matin: string[] }
  ravitos: Record<string, Record<string, number>>
  pauses: Pause[]
  sante: { date: string; libelle: string }[]
  ftp: number; ftpStatut: string; zones: Zone[]
  reperesCourses: { situation: string; min_pct: number | null; max_pct: number; commentaire: string }[]
  ref5k: number; efDeclaree: string; noteAllures: string
  objectifs: { nom: string; secondes: number; km: number }[]
  coefficients: { allure: string; min: number; max: number; ressenti: string; usage: string }[]
  protocoleFtp: { etape: string; texte: string }[]; protocole5k: string; testsPlanifies: { ftp: string[]; cinqKm: string[] }
  modeEmploi: { sujet: string; texte: string }[]
  repereUsure: string; regleTransmission: string; margeAlerte: number
  vitesseDehors: number; vitesseHt: number
  /** Changements de plan livrés avec une mise à jour, déjà appliqués. */
  majs?: string[]
  /** Tournages à la maison, sans séance. */
  tournages?: (Tournage & { id: string; date: string; fait: boolean })[]
  /** Abonnement de ce téléphone dont le code a été envoyé, ou 'plus_tard'. */
  notifs?: string
}
export interface Donnees {
  seances: Seance[]; activites: Activite[]; courses: Course[]; pieces: Piece[]; evenements: EvenementPiece[]
  produits: Produit[]; ftps: MesureFtp[]; tests5k: Test5k[]; posts: Post[]; meta: Meta
}
