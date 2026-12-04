# Historique réel des équipes des joueurs et des coachs de teams.json, avant la carrière (Gauthier 04/12/2026).
# Source : pages « Player Transfers » de Liquipedia Rocket League (wikitext, licence CC BY-SA 3.0), 2015 à aujourd'hui.
# Usage (depuis la racine du projet) : python tools/fetchTeamHistory.py  ->  data/teamHistory.json
# Une requête toutes les 3 s (règles de l'API Liquipedia). Les joueurs sont reliés par pseudo (lien de page si homonyme),
# vérifiés avec la nationalité de src/domain/players/nationalities.js ; un homonyme d'un autre pays est écarté.
import json, re, time, collections, urllib.request, urllib.parse, gzip, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API='https://liquipedia.net/rocketleague/api.php?'
UA={'User-Agent':'rl-manager-offline-data-script/1.0','Accept-Encoding':'gzip'}

def get(params):
    req=urllib.request.Request(API+urllib.parse.urlencode(params),headers=UA)
    raw=urllib.request.urlopen(req,timeout=60).read()
    try: raw=gzip.decompress(raw)
    except OSError: pass
    return json.loads(raw)

# 1. Pages de transferts (wikitext). TRANSFERS_CACHE=fichier.json : relit / garde les pages brutes.
CACHE=os.environ.get('TRANSFERS_CACHE')
raw=json.load(open(CACHE,encoding='utf-8')) if CACHE and os.path.exists(CACHE) else {}
pages=get({'action':'query','list':'allpages','apprefix':'Player Transfers/','aplimit':500,'apfilterredir':'nonredirects','format':'json'})
titles=[p['title'] for p in pages['query']['allpages']]
for i in range(0,len(titles) if not raw else 0,10):
    time.sleep(3)
    d=get({'action':'query','prop':'revisions','rvprop':'content','rvslots':'main','format':'json','titles':'|'.join(titles[i:i+10])})
    for p in d['query']['pages'].values():
        if p.get('revisions'): raw[p['title']]=p['revisions'][0]['slots']['main']['*']
if CACHE: json.dump(raw,open(CACHE,'w',encoding='utf-8'),ensure_ascii=False)

# 2. Lignes de transfert -> événements par joueur.

def rows_of(txt):
    i=0
    while True:
        i=txt.find('{{Transfer Row',i)
        if i<0: return
        depth=0;j=i
        while j<len(txt):
            if txt.startswith('{{',j): depth+=1; j+=2; continue
            if txt.startswith('}}',j):
                depth-=1; j+=2
                if depth==0: break
                continue
            j+=1
        yield txt[i+2:j-2]; i=j

def strip_inner(body):
    # retire les modèles imbriqués ({{TRef|...}}, {{Flag|...}})
    out=[];depth=0;k=0
    while k<len(body):
        if body.startswith('{{',k): depth+=1;k+=2;continue
        if body.startswith('}}',k) and depth>0: depth-=1;k+=2;continue
        if depth==0: out.append(body[k])
        k+=1
    return ''.join(out)

def clean(v):
    v=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',v)
    v=re.sub(r'<[^>]+>','',v)
    return v.strip()

PLAY={'','substitute','stand-in','loan','subtitute','sub','player'}
events=[]
for title,txt in raw.items():
    for body in rows_of(txt):
        parts=strip_inner(body).split('|')[1:]
        a={}
        for p in parts:
            if '=' in p:
                k,v=p.split('=',1); a[k.strip().lower()]=clean(v)
        date=a.get('date') or a.get('date_est') or ''
        m=re.match(r'(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?',date)
        if not m: continue
        date=f"{m.group(1)}-{m.group(2) or '01'}-{m.group(3) or '01'}"
        t1=a.get('team1',''); t2=a.get('team2','')
        r1=a.get('role1','').lower().strip('} '); r2=a.get('role2','').lower().strip('} ')
        idx=['']+[str(n) for n in range(2,12)]
        for n in idx:
            name=a.get('name'+n)
            if not name: continue
            link=a.get('link'+n) or name
            flag=a.get('flag'+n,'').lower()
            events.append({'date':date,'name':name,'link':link,'flag':flag,'t1':t1,'t2':t2,'p1':r1 in PLAY,'p2':r2 in PLAY,'r1':r1,'r2':r2})
events.sort(key=lambda e:e['date'])

# 3. Périodes par joueur du jeu.
teams=json.load(open(ROOT+'/data/teams.json',encoding='utf-8'))
natsrc=open(ROOT+'/src/domain/players/nationalities.js',encoding='utf-8').read()
natsrc=natsrc[natsrc.index('PLAYER_NATIONALITY = {'):natsrc.index('HISTORIC_PLAYER_NATIONALITY')]
NAT=dict(re.findall(r'"([^"]+)":\s*"([^"]+)"',natsrc))
FLAG={'uken':'gb-eng','uksc':'gb-sct','ukwa':'gb-wls','ukni':'gb-nir','uk':'gb','wls':'gb-wls','england':'gb-eng','scotland':'gb-sct','wales':'gb-wls','northern ireland':'gb-nir',
 'chile':'cl','india':'in','reunion':'re','réunion':'re','uae':'ae','ireland':'ie','argentina':'ar','arg':'ar','egypt':'eg','lithuania':'lt','peru':'pe','saudi arabia':'sa','usa':'us','usca':'us',
 'puerto rico':'pr','sweden':'se','malaysia':'my','singapore':'sg','denmark':'dk','portugal':'pt','prt':'pt','germany':'de','china':'cn','brazil':'br','finland':'fi','spain':'es','esp':'es',
 'south korea':'kr','indonesia':'id','hungary':'hu','uruguay':'uy','thailand':'th','belgium':'be','nam':'na','yemen':'ye','israel':'il','turkey':'tr','slovakia':'sk','mexico':'mx','mex':'mx',
 'cyprus':'cy','morocco':'ma','mar':'ma','slovenia':'si','switzerland':'ch','austria':'at','philippines':'ph','afghanistan':'af','maldives':'mv','bangladesh':'bd','poland':'pl','france':'fr',
 'croatia':'hr','cuba':'cu','south africa':'za','bulgaria':'bg','kuwait':'kw','nepal':'np','malta':'mt','japan':'jp','iceland':'is','czech republic':'cz','canada':'ca','netherlands':'nl',
 'qatar':'qa','oman':'om','serbia':'rs','ukraine':'ua','brunei':'bn','hong kong':'hk','algeria':'dz'}
def pkey(s): return re.sub(r'[.\s]+$','',s.strip()).lower()
def tkey(s): return re.sub(r'\s+',' ',s.strip()).lower()
# Nom affiché d'une équipe : variante la plus fréquente qui a une majuscule.
variants=collections.defaultdict(collections.Counter)
for e in events:
    for t in (e['t1'],e['t2']):
        if t: variants[tkey(t)][t.strip()]+=1
def tname(k):
    c=variants[k]; caps=[(n,v) for v,n in c.items() if v!=v.lower()]
    return max(caps)[1] if caps else k.title()
by=collections.defaultdict(list); flags=collections.defaultdict(collections.Counter)
for e in events:
    k=pkey(e['link']); by[k].append(e)
    if e['flag']: flags[k][FLAG.get(e['flag'],e['flag'])]+=1
def role_class(r):
    if r in PLAY: return 'play'
    if 'coach' in r and 'inactive' not in r: return 'coach'
    return None

def spells_of(evs, classes=('play',)):
    open_={}; out=[]  # clé : (équipe, rôle)
    def close(k,d):
        s=open_.pop(k,None)
        if s: s['to']=d[:7]; out.append(s)
    for e in evs:
        d=e['date']; k1=tkey(e['t1']) if e['t1'] else None; k2=tkey(e['t2']) if e['t2'] else None
        c2=role_class(e['r2'])
        if k1 and k1!=k2:
            for k in [k for k in open_ if k[0]==k1]: close(k,d)
        if k2:
            for k in [k for k in open_ if k[0]==k2 and k[1]!=c2]: close(k,d)  # rôle qui change dans la même équipe
            if c2 not in classes: continue
            sub=e['r2'] in ('substitute','subtitute','sub','stand-in'); loan=e['r2']=='loan'
            key=(k2,c2)
            if key in open_:
                if not sub: open_[key].pop('sub',None)
                continue
            if not sub:
                for k in [k for k,s in open_.items() if k[1]==c2 and not s.get('sub')]: close(k,d)
            s={'team':tname(k2),'from':d[:7],'to':None}
            if sub: s['sub']=True
            if loan: s['loan']=True
            if c2=='coach': s['coach']=True
            open_[key]=s
    out.extend(open_.values())
    out.sort(key=lambda s:(s['from'],s['to'] or '9999'))
    # même équipe le même mois (rôle qui change) : une seule ligne
    return [s for s in out if not (s['to'] and s['to']==s['from'] and s.get('sub'))]
result={}; report=collections.Counter(); misses=[]
people=[(team,p,('play',)) for team in teams for p in team['players']]
people+=[(team,team['coach'],('play','coach')) for team in teams if team.get('coach')]
for team,p,classes in people:
        base=pkey(p['name']); nat=NAT.get(p['id'])
        cands=[k for k in by if k==base or k.startswith(base+' (')]
        if len(cands)>1 and nat:
            good=[k for k in cands if nat in flags[k]]
            if good: cands=good
        if len(cands)>1:
            # homonymes : celui dont la dernière équipe est l'équipe actuelle
            good=[k for k in cands if any(tkey(e['t2'])==tkey(team['name']) for e in by[k] if e['t2'])]
            cands=good if len(good)==1 else cands
        if len(cands)!=1: report['ambigu' if cands else 'absent']+=1; misses.append((p['id'],cands)); continue
        k=cands[0]
        fl=flags[k].most_common(1)
        evs=by[k]
        if nat and fl and fl[0][0]!=nat:
            if nat not in flags[k]: report['drapeau différent']+=1; misses.append((p['id'],k,fl[0][0],nat)); continue
            evs=[e for e in evs if not e['flag'] or FLAG.get(e['flag'],e['flag'])==nat]
            report['homonymes filtrés']+=1
        sp=spells_of(evs,classes)
        if not sp: report['vide']+=1; continue
        result[p['id']]=sp; report['ok']+=1
        last=[s for s in sp if s['to'] is None]
        report['dernière = équipe actuelle' if any(tkey(s['team'])==tkey(team['name']) for s in last) else 'dernière ≠ équipe actuelle']+=1
# 3. Format compact : [équipe, début AAAA-MM, fin AAAA-MM ou null, "sub" | "loan" | "coach"].
tag=lambda s: ['coach'] if s.get('coach') else ['sub'] if s.get('sub') else ['loan'] if s.get('loan') else []
compact={pid:[[s['team'],s['from'],s['to']]+tag(s) for s in sp] for pid,sp in sorted(result.items())}
lines=[f'  {json.dumps(k)}: {json.dumps(v,ensure_ascii=False,separators=(",",":"))}' for k,v in compact.items()]
with open(os.path.join(ROOT,'data','teamHistory.json'),'w',encoding='utf-8',newline='\n') as f:
    f.write('{\n'+',\n'.join(lines)+'\n}\n')
print(dict(report))
