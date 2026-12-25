# RL Manager

**English** · [Français](README.fr.md)

A Rocket League esports management game in the browser: take over a team from the RLCS scene
and play season after season (no limit), between the transfer market, your academy, competitions and club finances.

Vanilla JavaScript (ES modules, no framework, no build step), online saves with Supabase.
The interface is in English by default, with French available.

## Features

- **Real scene**: 112 teams with their players, coaches, ages, nationalities and career earnings (Liquipedia, November 2026),
  7 regions (EU, NA, SAM, MENA, OCE, APAC, SSA), real honours for the Worlds, Majors and Regionals.
- **RLCS seasons**: Opens, Majors, Worlds, qualification and regional standings, matches you can watch live.
- **Players**: stats, positions (1st, 2nd, 3rd man), potential, growth and reactivity that drop with age, retirements,
  personality and morale, injuries, illnesses, adapting to a new region, individual awards.
- **Regens**: new players scouted at 11 in ranked, wonderkids, generated nicknames (see [pseudo-generator](../pseudo-generator)).
- **Transfer market**: transfers, buyouts, pre-contracts, loans, transfer and loan lists, outbids, contract negotiation.
- **Academy**: young players, academy circuit, promotions, moving the academy to another region, young pros from other clubs,
  AI club academies.
- **Club**: budget, salaries, sponsors, prize money, financial events, ambitions and goals that match your level, coaches.
- **Living world**: AI clubs recruit, new orgs arrive, others step away for a year.

The detailed rules are in [docs/design.md](docs/design.md) (French), the change log in [JOURNAL.md](JOURNAL.md) (French).

## Running the game

The game loads `data/*.json` with `fetch`: open it through a small local web server, not by double-clicking `index.html`.

```powershell
# Either one, from the rl-manager folder:
npx serve .                 # then open the address it prints
python -m http.server 8000  # then open http://localhost:8000
```

Or the VS Code **Live Server** extension (right-click `index.html` → "Open with Live Server").

Sign-in and saves go through Supabase (`src/infra/supabase/config.js`).

## Tests

All tests at once (Node 18 or later):

```powershell
npm test                  # every tests/**/*.test.js file
npm test -- market        # only the ones whose path contains "market"
node tests/market/mercato.test.js   # a single file
```

Type checking (JSDoc + `// @ts-check`, no build): run `npm install` once, then `npm run typecheck`.

## Architecture

The code is organised by game domain, in layers (a light hexagonal architecture):

```
ui  ──▶  app  ──▶  domain  ◀──  infra        (shared: usable everywhere)
```

- `domain/`: the game rules, with no DOM and no network. A rule never reads the save.
- `app/`: the global state and the use cases that drive a career (season, transfer market).
- `infra/`: Supabase, saving, loading the JSON files.
- `ui/`: the screens; a view never calls Supabase directly.

```
index.html             page (loads styles/ and src/main.js)
src/
  main.js              entry point: tabs, user actions
  shared/              randomness, formatting, DOM, translations (i18n/, locales/fr.js)
  lib/pseudoGenerator/ nickname generator (copy of the pseudo-generator project)
  lib/faceGenerator/ portrait generator (copy of src/ from the GenerateurdeVisages project)
  infra/supabase/      config.js, sign-in, save queue
  infra/persistence/   data loading, career save, season archiving
  app/                 state.js, career.js (career), liveSeason.js (season match by match)
  domain/
    rules/             tables and settings: constants, playerRules, economy
    players/           players, positions, growth, personality, morale, injuries, retirements, regens, nicknames
    clubs/             clubs, coaches, lineup, team rating, ambitions and goals
    economy/           sponsors and bonuses, financial events, debt
    market/            transfers, AI market, loans, outbids, deals, recruiting, off-season
    academy/           academy, academy circuit, AI academies, records
    competition/       index.js (facade), season/ (calendar, qualification), tournament/ (formats), match/ (engine)
    history/           real honours (Worlds, Majors, Regionals), people
  ui/
    components/        flag, logo, team link, tabs, match card, money alert
    club/ players/ market/ academy/ season/   one folder per screen
styles/                CSS (tokens.css = colours and fonts)
data/                  teams.json, stats.json, careers.json
assets/                brand/ (game logo), flags/ (flags), logos/ (team logos, ignored by git)
tests/                 same layout as src/domain/
docs/design.md         game rules (French)
tools/                 PowerShell scripts (downloading logos and photos)
```

`backup/`, `scratch/` and `assets/logos/` stay local (ignored by git).

## Team logos

The logos of the real organisations are not shipped with the game: they are trademarks
we have no rights to. Without a logo, each team gets a generated one (crest, mascot,
monogram or emblem, in its colour), always the same for a given team: see `lib/logoGenerator/`,
a copy of the logo-generator project. New orgs created during a career get one too.

To show the logos on your machine:

1. Create the `assets/logos/` folder (next to `assets/flags/`).
2. Drop one PNG file per team, named after the team id: `assets/logos/<id>.png`
   (for example `assets/logos/g2.png`, `assets/logos/team-bds.png`). The list of expected ids is in
   `src/ui/components/logoManifest.js`.
3. Reload the page.

A missing or unreadable logo breaks nothing: the team keeps its generated logo. The `assets/logos/` folder
is ignored by git, so your files stay on your computer.
