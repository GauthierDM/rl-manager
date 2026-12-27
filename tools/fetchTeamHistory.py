# Historique réel des équipes des joueurs et des coachs de teams.json, avant la carrière (Gauthier 04/12/2026).
# Source : pages « Player Transfers » de Liquipedia Rocket League (wikitext, licence CC BY-SA 3.0), 2015 à aujourd'hui.
# Usage (depuis la racine du projet) : python tools/fetchTeamHistory.py  ->  data/teamHistory.json
# Lire d'abord https://liquipedia.net/api-terms-of-use. Le 27/12/2026, trop de demandes à la suite (ce script, les logos et des
# recherches en même temps) ont fait bloquer l'adresse IP : toujours utiliser les caches, et un seul script à la fois. Les joueurs sont reliés par pseudo (lien de page si homonyme),
# avec tous leurs anciens pseudos (redirections de leur page et champ ids : « Monkey Moon » pour M0nkey M00n), puis
# vérifiés avec la nationalité de src/domain/players/nationalities.js ; un homonyme d'un autre pays est écarté.
import json, re, time, collections, urllib.request, urllib.parse, urllib.error, gzip, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API='https://liquipedia.net/rocketleague/api.php?'
UA={'User-Agent':'rl-manager-offline-data-script/1.0','Accept-Encoding':'gzip'}

def get(params,post=False):
    q=urllib.parse.urlencode(params)
    req=urllib.request.Request(API,data=q.encode(),headers=UA) if post else urllib.request.Request(API+q,headers=UA)
    raw=urllib.request.urlopen(req,timeout=60).read()
    try: raw=gzip.decompress(raw)
    except OSError: pass
    return json.loads(raw)

# 1. Pages de transferts (wikitext). TRANSFERS_CACHE=fichier.json : relit / garde les pages brutes.
CACHE=os.environ.get('TRANSFERS_CACHE')
raw=json.load(open(CACHE,encoding='utf-8')) if CACHE and os.path.exists(CACHE) else {}
titles=[] if raw else [p['title'] for p in get({'action':'query','list':'allpages','apprefix':'Player Transfers/','aplimit':500,'apfilterredir':'nonredirects','format':'json'})['query']['allpages']]
for i in range(0,len(titles),10):
    time.sleep(3)
    d=get({'action':'query','prop':'revisions','rvprop':'content','rvslots':'main','format':'json','titles':'|'.join(titles[i:i+10])})
    for p in d['query']['pages'].values():
        if p.get('revisions'): raw[p['title']]=p['revisions'][0]['slots']['main']['*']
if CACHE: json.dump(raw,open(CACHE,'w',encoding='utf-8'),ensure_ascii=False)

# 1 bis. Pages des joueurs du jeu : anciens pseudos. PLAYERS_CACHE=fichier.json : relit / garde les pages.
teams=json.load(open(ROOT+'/data/teams.json',encoding='utf-8'))
PCACHE=os.environ.get('PLAYERS_CACHE')
if PCACHE and os.path.exists(PCACHE): wiki=json.load(open(PCACHE,encoding='utf-8'))
else:
    wiki={}
    names=sorted({p['name'] for t in teams for p in t['players']+([t['coach']] if t.get('coach') else [])})
    for i in range(0,len(names),25):
        q={'action':'query','titles':'|'.join(names[i:i+25]),'redirects':1,'prop':'redirects|revisions','rdlimit':500,'rvprop':'content','rvslots':'main','format':'json'}
        while True:
            time.sleep(3)
            d=get(q)
            asked={m['from']:m['to'] for m in d['query'].get('normalized',[])+d['query'].get('redirects',[])}
            for p in d['query']['pages'].values():
                o=wiki.setdefault(p['title'],{'aka':[],'text':''})
                o['aka']+=[x['title'] for x in p.get('redirects',[])]+[a for a,b in asked.items() if b==p['title']]
                if p.get('revisions'): o['text']=p['revisions'][0]['slots']['main']['*']
            if 'continue' not in d: break
            q.update(d['continue'])
    if PCACHE: json.dump(wiki,open(PCACHE,'w',encoding='utf-8'),ensure_ascii=False)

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
# Pays écrits en entier sur les pages de joueurs et absents de FLAG.
COUNTRY={'gb-eng':('united kingdom',),'gb-sct':('united kingdom',),'gb-wls':('united kingdom',),'gb-nir':('united kingdom',),'gb':('united kingdom',),'us':('united states',),'ae':('united arab emirates',),
 'ar':('argentina',),'au':('australia',),'nz':('new zealand',),'no':('norway',),'it':('italy',),'co':('colombia',),'ie':('ireland',),'cz':('czechia',),'jo':('jordan',),'bh':('bahrain',),'tn':('tunisia',)}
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
# Pseudos connus d'une page de joueur : titre, redirections, champ ids.
aka={}; born={}
# Lignes d'un pseudo, sans celles d'un homonyme d'un autre pays. Une ligne sans drapeau est gardée dès sa première ligne sûre ;
# avant, seulement si la ligne à drapeau la plus proche est la sienne (zen et l'Australien ZeN, 2016 à 2018).
def mine(k,nat):
    if not nat: return by[k]
    flag=lambda e:FLAG.get(e['flag'],e['flag'])
    seen=[(e['date'],flag(e)) for e in by[k] if e['flag']]
    own=[d for d,f in seen if f==nat]
    if not own or len(own)==len(seen): return [e for e in by[k] if not e['flag'] or flag(e)==nat]
    days=lambda d:int(d[:4])*365+int(d[5:7])*30+int(d[8:10])
    near=lambda d:min(seen,key=lambda x:abs(days(x[0])-days(d)))[1]
    return [e for e in by[k] if (flag(e)==nat if e['flag'] else e['date']>=own[0] or near(e['date'])==nat)]
for title,o in wiki.items():
    m=re.search(r'^\|\s*ids\s*=(.*)$',o['text'],re.M)
    c=re.search(r'^\|\s*country\s*=\s*(.*)$',o['text'],re.M)
    b=re.search(r'^\|\s*birth_date\s*=\s*(\d{4})',o['text'],re.M)
    if b: born[pkey(title)]=int(b.group(1))
    sure={pkey(x) for x in [title,*o['aka']]}
    maybe={pkey(x) for x in (clean(m.group(1)).split(',') if m else []) if x.strip()}-sure
    for n in sure: aka[n]=(sure,maybe,clean(c.group(1)).lower() if c else '')
result={}; report=collections.Counter(); misses=[]
people=[(team,p,('play',)) for team in teams for p in team['players']]
people+=[(team,team['coach'],('play','coach')) for team in teams if team.get('coach')]
for team,p,classes in people:
        base=pkey(p['name']); nat=NAT.get(p['id'])
        sure,maybe,country=aka.get(base,({base},set(),''))
        # La page est celle d'un homonyme d'un autre pays : ses anciens pseudos ne sont pas les siens.
        if nat and country and FLAG.get(country,country)!=nat and country not in COUNTRY.get(nat,()): sure,maybe={base},set()
        # Anciens pseudos : un pseudo d'une autre personne (autre drapeau) est écarté.
        # Champ ids sans redirection : le pseudo peut servir à quelqu'un d'autre, il faut le bon drapeau sur la ligne.
        same=[k for k in sure if k in by and (not nat or not flags[k] or nat in flags[k])]+[k for k in maybe if k in by and nat and nat in flags[k]]
        if len(same)>1 or (same and base not in by):
            key='+'.join(sorted(same)); by[key]=sorted((e for k in same for e in mine(k,nat) if k in sure or e['flag']),key=lambda e:e['date'])
            cands=[key]; report['anciens pseudos']+=1
        else: cands=[k for k in by if k==base or k.startswith(base+' (')]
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
            evs=mine(k,nat)
            report['homonymes filtrés']+=1
        elif nat and len(flags[k])>1 and '+' not in k: evs=mine(k,nat)
        # Avant 11 ans, c'est un homonyme.
        age0=next((born[n] for n in sure if n in born),0)+11
        evs=[e for e in evs if int(e['date'][:4])>=age0]
        sp=spells_of(evs,classes)
        if not sp: report['vide']+=1; continue
        result[p['id']]=sp; report['ok']+=1
        last=[s for s in sp if s['to'] is None]
        report['dernière = équipe actuelle' if any(tkey(s['team'])==tkey(team['name']) for s in last) else 'dernière ≠ équipe actuelle']+=1
# 3. Format compact : [équipe, début AAAA-MM, fin AAAA-MM ou null, "sub" | "loan" | "coach"].
# Cas vérifiés à la main (tools/teamHistoryFixes.json, 27/12/2026) : pseudo à suivre (links, drapeaux acceptés, première date),
# ou passages écrits sur la page du joueur mais absents des transferts (spells).
FIXES=json.load(open(ROOT+'/tools/teamHistoryFixes.json',encoding='utf-8'))
role={p['id']:c for _,p,c in people}
for pid,f in FIXES.items():
    if pid not in role: continue
    evs=sorted((e for k in f.get('links',[]) for e in by[pkey(k)] if e['date']>=f.get('from','') and (not e['flag'] or not f.get('flags') or FLAG.get(e['flag'],e['flag']) in f['flags'])),key=lambda e:e['date'])
    sp=spells_of(evs,role[pid])+[{'team':x[0],'from':x[1],'to':x[2],**({x[3]:True} if len(x)>3 else {})} for x in f.get('spells',[])]
    if sp: result[pid]=sorted(sp+([] if f.get('links') else result.get(pid,[])),key=lambda s:(s['from'],s['to'] or '9999'))
# Noms : « rstv », « BDS Esport » ou « ARG » deviennent le nom de la page de l'équipe, par les modèles {{Team|…}} de Liquipedia,
# avec le fichier de son logo. TEAMS_CACHE=fichier.json : relit / garde les réponses.
TCACHE=os.environ.get('TEAMS_CACHE')
known=json.load(open(TCACHE,encoding='utf-8')) if TCACHE and os.path.exists(TCACHE) else {}
# Clé « modèle|date » : le nom et le logo de l'époque (Renault Vitality en 2019, Team Vitality ensuite). Sans date : ceux d'aujourd'hui.
key=lambda s:f"{s['team']}|{s['from']}-28"
def ask(names):
    missing=sorted(set(names)-set(known))
    for i in range(0,len(missing),400):
        if i: time.sleep(25)
        part=missing[i:i+400]
        print("noms d'équipes à demander :",len(part),flush=True)
        html=get({'action':'expandtemplates','prop':'wikitext','format':'json','text':'\n@@\n'.join('{{Team|%s}}'%x for x in part)},post=True)['expandtemplates']['wikitext'].split('\n@@\n')
        assert len(html)==len(part)
        for x,h in zip(part,html):
            n=re.search(r'team-template-text">\[\[([^|\]]*)\|(.*?)\]\]<',h); f=re.findall(r'\[\[File:([^|\]]+)',h)
            f=([z for z in f if 'darkmode' in z] or f or [''])[0]
            known[x]={'name':n[2] if n else None,'page':n[1] if n else None,'file':None if 'default' in f.lower() else f or None}
        if TCACHE: json.dump(known,open(TCACHE,'w',encoding='utf-8'),ensure_ascii=False,indent=0)
try: ask([key(s) for sp in result.values() for s in sp]+[t['name'] for t in teams])
except urllib.error.HTTPError as e: print('noms gardés tels quels, Liquipedia répond',e.code)
game={known[t['name']]['page']:(known[t['name']]['name'],t['name']) for t in teams if known[t['name']]['page']}
for sp in result.values():
    for s in sp:
        k=known.get(key(s)) or {}; now,mine=game.get(k.get('page'),(None,None))
        # Équipe du jeu sous son nom actuel : le nom du jeu, pour le lien vers sa fiche. Sinon, le nom de l'époque.
        s['team']=mine if mine and k['name']==now else k.get('name') or re.sub(r' \([^)]*(Team|Organization)\)$','',s['team'],flags=re.I)
# « TBD » : équipe sans nom, rien à montrer.
result={i:sp2 for i,sp in result.items() if (sp2:=[s for s in sp if s['team']!='TBD'])}
tag=lambda s: ['coach'] if s.get('coach') else ['sub'] if s.get('sub') else ['loan'] if s.get('loan') else []
compact={pid:[[s['team'],s['from'],s['to']]+tag(s) for s in sp] for pid,sp in sorted(result.items())}
lines=[f'  {json.dumps(k)}: {json.dumps(v,ensure_ascii=False,separators=(",",":"))}' for k,v in compact.items()]
with open(os.path.join(ROOT,'data','teamHistory.json'),'w',encoding='utf-8',newline='\n') as f:
    f.write('{\n'+',\n'.join(lines)+'\n}\n')
print(dict(report))
for m in misses: print(m)
