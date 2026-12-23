"""Convertit le classeur du calendrier éditorial en ../calendrier-editorial.json (en clair, donc hors du dépôt).
Usage : python3 -I scripts/calendrier.py <classeur.xlsx>, puis npm run chiffrer"""
import datetime, json, pathlib, re, sys, zipfile
import xml.etree.ElementTree as E

N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
z = zipfile.ZipFile(sys.argv[1])
texte = lambda e: ''.join(t.text or '' for t in e.iter(N + 't'))
partages = [texte(x) for x in E.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in z.namelist() else []

def feuille(i):
    lignes = []
    for r in E.fromstring(z.read(f'xl/worksheets/sheet{i}.xml')).iter(N + 'row'):
        d = {}
        for c in r.iter(N + 'c'):
            v, t = c.find(N + 'v'), c.get('t')
            x = texte(c) if t == 'inlineStr' else None if v is None else partages[int(v.text)] if t == 's' else v.text
            if x: d[re.sub(r'\d', '', c.get('r'))] = x.strip()
        lignes.append(d)
    return [{lignes[0][k]: v for k, v in d.items() if k in lignes[0]} for d in lignes[1:] if d]

STATUTS = {'Proposition': 'idee', 'Proposition (à adapter)': 'idee', 'Script à valider': 'script', 'À confirmer': 'a_confirmer',
           'Validé': 'a_tourner', 'Monté': 'pret', 'Programmé': 'programme', 'Publié': 'publie'}
jour = lambda x: (datetime.date(1899, 12, 30) + datetime.timedelta(int(float(x)))).isoformat()
nombre = lambda x: f'{float(x):,.1f}'.removesuffix('.0').replace(',', ' ').replace('.', ',')
MESURES = [('vues', 'vues'), ('likes', 'likes'), ('commentaires', 'commentaires'), ('republications', 'republications'), ('enregistrements', 'enregistrements'),
           ('partages', 'partages'), ('nouveaux_abonnes', 'nouveaux abonnés'), ('duree_moyenne_s', 's regardées en moyenne')]

def format_(f):
    f = f.strip()
    if f.startswith('YOUTUBE'): return 'YouTube 16:9'
    return f[:1].upper() + f[1:].lower()

def heures(r):
    m = re.search(r'Instagram (\d+) h ?(\d\d)? · TikTok (\d+) h ?(\d\d)?', r.get('notes', ''))
    h = lambda a, b: f'{int(a):02d}:{b or "00"}'
    if m: return r.get('heure_publication') or h(m[1], m[2]), h(m[3], m[4])
    m = re.search(r'\((\d+) h ?(\d\d)? sur Instagram et TikTok\)', r.get('notes', ''))
    return (h(m[1], m[2]), h(m[1], m[2])) if m else (r.get('heure_publication', ''), '')

def reseaux(r, tiktok):
    if r['format'].startswith('YOUTUBE'): return ['youtube']
    if r['statut'] == 'Publié': return ['instagram'] + (['tiktok'] if 'tiktok_date' in r else [])
    return ['instagram', 'tiktok'] if tiktok or re.match('VIDÉO|REEL', r['format']) else ['instagram']

def stats(r):
    l = []
    for p, nom in (('ig', 'Instagram'), ('tiktok', 'TikTok')):
        m = [f"{nombre(v)} {t if float(v) >= 2 or t[0:2] == 's ' else ' '.join(x.removesuffix('s').replace('nouveaux', 'nouvel') for x in t.split())}" for k, t in MESURES if (v := r.get(f'{p}_{k}'))]
        if m: l.append(f'{nom} : ' + ', '.join(m))
    return '\n'.join(l)

posts = []
for r in feuille(1):
    h, ht = heures(r)
    notes = r.get('notes', '')
    if 'à adapter' in r['statut']: notes = ('À adapter. ' + notes).strip()
    if 'tiktok_date' in r and r['tiktok_date'] != r['date']: notes += f"\nSortie sur TikTok le {'/'.join(reversed(jour(r['tiktok_date']).split('-')))}."
    posts.append({'id': 'cal' + r['id'], 'date': jour(r['date']), 'heure': h, 'heureTiktok': ht, 'titre': r['titre'], 'reseaux': reseaux(r, ht), 'format': format_(r['format']),
                  'statut': STATUTS[r['statut']], 'accroche': r.get('accroche', ''), 'contenu': notes, 'legende': r.get('description_complete', ''), 'lien': '',
                  'serie': r.get('serie', ''), 'calendrier': 'principal' if 'principal' in r['calendrier'] else 'secondaire', 'bloque': 'BLOQUÉ' in r['creneau'],
                  'materiel': r.get('materiel', ''), 'stats': stats(r)})
n = 0
for r in feuille(3):
    if r['statut'] not in ('En réserve', 'En attente'): continue
    n += 1
    notes = [r.get('en_quoi_ca_consistait'), r.get('pourquoi_ou_elle_est_passee'), f"Était placée le : {r['etait_placee_le']}" if r.get('etait_placee_le', '—') != '—' else None]
    if r['statut'] == 'En attente': notes.insert(0, 'En attente.')
    posts.append({'id': f'calR{n:02d}', 'date': None, 'heure': '', 'heureTiktok': '', 'titre': r['idee'], 'reseaux': [], 'format': format_(re.sub(r' \((?:\d|hors sortie)\)', '', r['format'])).replace('face caméra', 'face cam'),
                  'statut': 'idee', 'accroche': '', 'contenu': '\n'.join(x for x in notes if x), 'legende': '', 'lien': '', 'serie': '', 'calendrier': '', 'bloque': False, 'materiel': '', 'stats': ''})
sortie = pathlib.Path(__file__).resolve().parent.parent.parent / 'calendrier-editorial.json'
sortie.write_text(json.dumps({'posts': posts}, ensure_ascii=False, indent=1) + '\n')
print(len(posts) - n, 'publications,', n, 'idées')
