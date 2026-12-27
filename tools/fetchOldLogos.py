# Logos des anciennes orgs : équipes d'avant la carrière (data/teamHistory.json) et palmarès réel (src/domain/history).
# Usage (depuis la racine du projet) : TEAMS_CACHE=equipes.json python tools/fetchOldLogos.py [dossier]
# equipes.json : le fichier écrit par tools/fetchTeamHistory.py avec le même TEAMS_CACHE.
# Télécharge dans assets/logos/old/ (hors de Git, images sans droits) et écrit src/ui/components/oldLogoManifest.js.
# Relançable : une image déjà là est gardée. Une image à la fois, avec une pause : Liquipedia limite le débit.
import json, re, time, collections, urllib.request, urllib.parse, urllib.error, gzip, os, sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=sys.argv[1] if len(sys.argv)>1 else os.path.join(ROOT,'assets','logos','old')
API='https://liquipedia.net/rocketleague/api.php?'
UA={'User-Agent':'rl-manager-offline-data-script/1.0','Accept-Encoding':'gzip'}
def fetch(url):
    for attempt in range(8):
        try:
            raw=urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60).read()
            return gzip.decompress(raw) if raw[:2]==b'\x1f\x8b' else raw
        except urllib.error.HTTPError as e:
            if e.code!=429: raise
            wait=max(300,int(e.headers.get('Retry-After') or 0)) # trop vite : on laisse souffler le site
            print('429, attente',wait,'s',flush=True); time.sleep(wait)
        except OSError as e: print(e,flush=True); time.sleep(60)
    raise RuntimeError('Liquipedia ne répond plus : relancer plus tard')
known=json.load(open(os.environ['TEAMS_CACHE'],encoding='utf-8'))
history=json.load(open(ROOT+'/data/teamHistory.json',encoding='utf-8'))
game={t['name'].lower() for t in json.load(open(ROOT+'/data/teams.json',encoding='utf-8'))}

# 1. Nom affiché -> fichier. Deux équipes du même nom : la clé « nom|AAAA-MM » départage.
used={(s[0],s[1]) for sp in history.values() for s in sp}
src=''.join(open(f'{ROOT}/src/domain/history/{f}.js',encoding='utf-8').read() for f in ('worldChampions','majorChampions','regionalChampions'))
titled=set(re.findall(r'(?:team|org|runnerUp): "(.*?)"',src))|set(re.findall(r'^  \[\d{4}, "\w+", ".*?", "(.*?)"\]',src,re.M))
files={}
for k,v in known.items():
    name,_,date=k.partition('|')
    if not v['file']: continue
    if not date:
        if name in titled: files.setdefault(name,{})['']=v['file']
    elif v['name'] and (v['name'],date[:7]) in used: files.setdefault(v['name'],{})[date[:7]]=v['file']
slug=lambda f:re.sub(r'[^a-z0-9]+','-',os.path.splitext(f)[0].lower()).strip('-')
manifest={}
for name,by in files.items():
    if name.lower() in game: continue
    main=by.get('') or by[max(by)]
    manifest[name]=slug(main)
    for d,f in by.items():
        if d and slug(f)!=manifest[name]: manifest[f'{name}|{d}']=slug(f)
need={slug(f):f for name,by in files.items() if name.lower() not in game for f in by.values()}
# D'abord les orgs titrées, puis les équipes les plus vues sur les fiches.
seen=collections.Counter(s[0] for sp in history.values() for s in sp)
rank={}
for name,by in files.items():
    for f in by.values(): rank[slug(f)]=max(rank.get(slug(f),0),seen[name]+(1000 if name in titled else 0))
need=dict(sorted(need.items(),key=lambda x:-rank[x[0]]))
print(len(files),'noms,',len(need),'images',flush=True)

# 2. Adresses des miniatures (256 px), puis images.
os.makedirs(OUT,exist_ok=True)
have=lambda s:os.path.exists(os.path.join(OUT,s+'.png'))
todo=[s for s in need if not have(s)]
urls={}
for i in range(0,len(todo),40):
    time.sleep(6)
    d=json.loads(fetch(API+urllib.parse.urlencode({'action':'query','titles':'|'.join('File:'+need[s] for s in todo[i:i+40]),'prop':'imageinfo','iiprop':'url','iiurlwidth':256,'redirects':1,'format':'json'})))
    back={m['to']:m['from'] for m in d['query'].get('normalized',[])+d['query'].get('redirects',[])}
    for p in d['query']['pages'].values():
        if p.get('imageinfo'):
            t=p['title']
            while t in back: t=back[t]
            urls[slug(t[5:])]=p['imageinfo'][0].get('thumburl') or p['imageinfo'][0]['url']
print(len(urls),'adresses',flush=True)
for n,(s,u) in enumerate(urls.items()):
    for attempt in range(4):
        try:
            img=fetch(u); assert img[:4] in (b'\x89PNG',b'RIFF') or img[:2]==b'\xff\xd8'
            with open(os.path.join(OUT,s+'.png'),'wb') as f: f.write(img)
            break
        except Exception as e:
            print(s,e,flush=True); time.sleep(20*(attempt+1))
    time.sleep(4)
    if n%50==49: print(n+1,flush=True)
manifest={k:v for k,v in sorted(manifest.items()) if have(v)}
with open(ROOT+'/src/ui/components/oldLogoManifest.js','w',encoding='utf-8',newline='\n') as f:
    f.write('// @ts-check\n// Logos des anciennes orgs : assets/logos/old/<fichier>.png, écrit par tools/fetchOldLogos.py.\n'
      '// Clé : nom de l\'équipe, ou « nom|AAAA-MM » (début du passage) quand deux équipes portent le même nom ou qu\'elle a changé de logo.\n'
      '/** @type {Readonly<Record<string, string>>} */\nexport const OLD_LOGOS = Object.freeze({\n'+''.join(f'  {json.dumps(k,ensure_ascii=False)}: "{v}",\n' for k,v in manifest.items())+'});\n')
print('manifeste',len(manifest),'manquants',[s for s in need if not have(s)])
