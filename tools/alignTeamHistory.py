# Fait correspondre data/teamHistory.json aux équipes de départ de data/teams.json (Gauthier 28/12/2026), sans réseau.
# Usage (depuis la racine du projet) : python tools/alignTeamHistory.py. Relancé tout seul à la fin de tools/fetchTeamHistory.py.
# - Une même équipe écrite autrement (« ??? » pour 1v1) prend le nom du jeu.
# - Joueur vu en tournoi avec son équipe du jeu, mais sans ligne de transfert : un passage est ajouté au mois de ce tournoi,
#   ou à la fin de sa dernière équipe si elle est plus récente.
# - Un passage plus ancien resté ouvert se ferme à l'arrivée dans l'équipe du jeu.
# Un transfert daté d'après ce tournoi n'est jamais effacé : il reste visible, et le script le signale.
import json, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Mois du tournoi où les rosters de teams.json ont été relevés : qualifs du Kick-Off 2027, ou Open 6 de 2026.
SEEN={'EU':'2026-11','NA':'2026-11','MENA':'2026-11','SAM':'2026-11','OCE':'2026-04','APAC':'2026-04','SSA':'2026-04'}
# Id de l'équipe du jeu -> autre nom de la même équipe dans les transferts (passage en cours seulement).
SAME_TEAM={'radosin-corp':'Kaydop Corp','1v1':'???','furia':'FURIA Esports'}

def align(teams,history):
    elsewhere=[]
    for team in teams:
        mine=team['name'].lower(); month=SEEN[team['region']]
        coach=team.get('coach')
        for person,is_coach in [(p,False) for p in team['players']]+([(coach,True)] if coach else []):
            spells=history.get(person['id'])
            if not spells: continue
            for s in spells:
                if s[2] is None and s[0]==SAME_TEAM.get(team['id']): s[0]=team['name']
            here=[s for s in spells if s[0].lower()==mine]
            newer=[s for s in spells if s[2] is None and s[0].lower()!=mine and s[1]>max([month]+[h[1] for h in here if h[2] is None])]
            if newer: elsewhere.append((person['id'],team['name'],newer[-1][0],newer[-1][1])); continue
            if any(s[2] is None for s in here): start=max(s[1] for s in here if s[2] is None)
            elif any(s[2]>=month for s in here): continue  # parti depuis, sans nouvelle équipe connue
            else:
                start=max([month]+[m for s in spells for m in s[1:3] if m])
                spells.append([team['name'],start,None]+(['coach'] if is_coach else []))
            for s in spells:
                if s[2] is None and s[0].lower()!=mine: s[2]=start
            spells.sort(key=lambda s:(s[1],s[2] or '9999'))
    return elsewhere

def write(history):
    lines=[f'  {json.dumps(k)}: {json.dumps(v,ensure_ascii=False,separators=(",",":"))}' for k,v in sorted(history.items())]
    with open(os.path.join(ROOT,'data','teamHistory.json'),'w',encoding='utf-8',newline='\n') as f:
        f.write('{\n'+',\n'.join(lines)+'\n}\n')

def main():
    load=lambda name:json.load(open(os.path.join(ROOT,'data',name),encoding='utf-8'))
    history=load('teamHistory.json')
    for pid,game,real,since in align(load('teams.json'),history): print(f'{pid} : {game} dans le jeu, {real} en vrai depuis {since}')
    write(history)

if __name__=='__main__': main()
