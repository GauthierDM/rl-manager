// @ts-check
// Texte du briefing d'avant-saison : tout ce qu'un nouveau joueur doit savoir (Gauthier, 29/12/2026). Affiché par briefingView.js.
// Les chiffres viennent des règles (domain/rules) : un réglage changé se voit ici sans retoucher le texte.
import { t } from "../../shared/i18n/i18n.js";
import { formatMoney } from "../../shared/format.js";
import { ACADEMY, EVENT_PRIZES, ORG_PRIZE_SHARE, RESERVES } from "../../domain/rules/economy.js";
import { OFFICE } from "../../domain/rules/officeRules.js";
import { TRIAL } from "../../domain/rules/dealRules.js";
import { PRO_MIN_AGE, ROSTER } from "../../domain/rules/playerRules.js";
import { TEAM_LIFE } from "../../domain/rules/teamLifeRules.js";
import { OPEN_POINTS, MAJOR_POINTS } from "../../domain/competition/season/config.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";

/** @typedef {{ title: string, items: string[] }} Card */
/** @typedef {{ id: string, label: string, title: string, lead: string, cards: Card[], ordered?: boolean }} Chapter */

const card = (/** @type {string} */ title, /** @type {string[]} */ ...items) => ({ title, items });
const pointsList = (/** @type {number[]} */ points) => [...new Set(points)].join(", ");

/** @returns {Chapter[]} recalculé à chaque ouverture : la langue peut avoir changé. */
export function briefingChapters() {
  const cup = CUP_NAME.full;
  return [
    {
      id: "job", label: t("Your job"), title: t("You run the club"),
      lead: t("You build a Rocket League team, take it through the season and aim for the world title. Then you start again, year after year."),
      cards: [
        card(t("What you decide"), t("Who plays, who captains, how each player trains."), t("Who you sign, sell, loan or let go."), t("How your team plays each match."), t("Where the money goes: staff, facilities, academy.")),
        card(t("What happens without you"), t("The other clubs recruit, sell and build academies."), t("Players age, progress, get injured and retire."), t("Young talents appear every season."), t("Every match you do not watch is simulated.")),
        card(t("Good to know"), t("The game saves on its own after each action."), t("The Play button, top right, always takes you to the next thing to do."), t("A dot on a tab means something is waiting for you."), t("This guide stays under the ? button, at any time.")),
      ],
    },
    {
      id: "season", label: t("Season"), title: t("One season, from Open 1 to the Worlds"),
      lead: t("Half a season is a split. Each split has 3 Opens and ends with a Major."), ordered: true,
      cards: [
        card(t("Split 1"), t("Pre-season transfer window."), t("Open 1, the first regional tournament."), t("Kick-Off: the best 4 of Europe and North America."), t("Opens 2 and 3."), t("Major 1, the first international LAN.")),
        card(t("Split 2"), t("Mid-season transfer window."), t("Opens 4, 5 and 6."), t("Major 2."), t("Esports World Cup.")),
        card(t("End of the season"), t("Last Chance Qualifier (LCQ)."), t("{cup}, for the teams left out of the Worlds.", { cup }), t("World Championship."), t("Season recap, then off-season: contracts, retirements, new talents.")),
      ],
    },
    {
      id: "points", label: t("Points"), title: t("Points decide who qualifies"),
      lead: t("Every Open and Major gives championship points, according to your finishing place."),
      cards: [
        card(t("Two rankings"), t("Major ranking: the points of the 3 Opens of the current split. It restarts from zero in split 2."), t("Worlds ranking: the whole season, 6 Opens and 2 Majors."), t("Each region has its own number of places. The Qualification tab shows the cut line.")),
        card(t("What a place is worth"), t("Opens 1 to 3: {points} points, from 1st to 16th.", { points: pointsList(OPEN_POINTS[1]) }), t("Opens 4 to 6: {points}.", { points: pointsList(OPEN_POINTS[2]) }), t("Major 1: {points}.", { points: pointsList(MAJOR_POINTS[1]) }), t("Major 2: {points}.", { points: pointsList(MAJOR_POINTS[2]) })),
        card(t("Extra places"), t("The region that wins the Kick-Off gets one more place at both Majors and at the Worlds. The Kick-Off itself gives no points and no money."), t("Tied for the last place: a tiebreak match decides."), t("Every 5 seasons, the places are shared out again between regions, based on their results.")),
      ],
    },
    {
      id: "events", label: t("Big events"), title: t("The big tournaments"),
      lead: t("An Open is played online in your region: open qualifiers, then 16 teams. The rest brings the regions together."),
      cards: [
        card(t("Majors"), t("16 teams, one LAN at the end of each split."), t("Groups of 4, then a playoff bracket."), t("Up to 36 points for the winner: a Major can change your season.")),
        card(t("Esports World Cup"), t("16 teams: the best of each region on season points, the title holder and the winner of a last-chance bracket."), t("The winner takes {amount}, more than the Worlds winner.", { amount: formatMoney(EVENT_PRIZES.ewc[0]) }), t("No Worlds points, no fatigue, no injuries.")),
        card(t("Last Chance Qualifier"), t("For the teams that missed the Worlds on points, in the 4 strongest regions of the season."), t("Only the winner of each LCQ goes to the Worlds.")),
        card(cup, t("32 teams that did not qualify for the Worlds, between the LCQ and the Worlds."), t("Five Swiss rounds, then the best 8 in a knockout bracket."), t("TV money and a real trophy. It never qualifies anyone for the Worlds.")),
        card(t("World Championship"), t("20 teams: 16 on points and the 4 LCQ winners."), t("12 go straight to the groups, 8 fight in a play-in."), t("{amount} and the biggest trophy for the winner.", { amount: formatMoney(EVENT_PRIZES.worlds[0]) })),
      ],
    },
    {
      id: "matches", label: t("Matches"), title: t("Match day"),
      lead: t("Press Play: your matches are played one by one. Watch them, or skip to the result."),
      cards: [
        card(t("Following a match"), t("Watch live, show the result, or skip to the end of the event."), t("You can also simulate the whole season."), t("Series are best of 5, then best of 7 in the playoffs.")),
        card(t("Play style"), t("Aggressive beats Boost control, which beats Counter-attack, which beats Aggressive. Balanced is neutral."), t("A style also works better or worse with the stats of your trio."), t("The scouting report shows the opponent's favourite style.")),
        card(t("During the series"), t("Choose who takes the kick-off, who stays last and who hunts demolitions."), t("Between two games: change style, call your one timeout, or make a substitution."), t("Winning games builds momentum. Before a deciding game at a Major or the Worlds, you can go all-in."), t("Rather not handle it? Hand it over to your coach.")),
      ],
    },
    {
      id: "squad", label: t("Squad"), title: t("Your squad"),
      lead: t("{starters} starters, a substitute and a coach. Everything is set in the Roster tab.", { starters: ROSTER.starters }),
      cards: [
        card(t("Lineup"), t("The best players start, unless you choose their roles."), t("Each player has a position: out of position, he plays worse."), t("Extra players stay in reserve. They can be loaned."), t("An injured player is replaced by the substitute, then the reserve.")),
        card(t("Captain"), t("You must pick one before you play."), t("A strong mental helps the whole team, a weak one costs it."), t("His effect counts double everywhere except the Opens.")),
        card(t("Training and team life"), t("For each player: rest, normal or intense training, and one stat to work on."), t("Above {n} fatigue he plays worse. Close to 100, he risks a burn-out.", { n: TEAM_LIFE.fatigue.from }), t("A trio that stays together builds chemistry."), t("Talk to your players, and keep your promises.")),
        card(t("Careers"), t("Young players progress fast and never go past their potential."), t("Reflexes fade from 23. Most players retire around 24 to 26."), t("Click a name anywhere to open his full profile.")),
      ],
    },
    {
      id: "transfers", label: t("Transfers"), title: t("The transfer window"),
      lead: t("It opens before the season, between the two splits and after the Worlds. If you miss the Worlds, one opens during them."),
      cards: [
        card(t("Signing a player"), t("Make an offer to his club, then agree on length, salary and role with him."), t("Free agents cost no fee."), t("A player may refuse a weaker team, or ask for more."), t("Not sure about a free player? A trial costs {cost}, {n} per window.", { cost: formatMoney(TRIAL.cost), n: TRIAL.perWindow })),
        card(t("Your own players"), t("Other clubs make offers for them: accept or refuse."), t("Renew contracts that are ending, or the player leaves for free."), t("Releasing a player costs part of the salary still owed."), t("A player left unhappy can ask to leave.")),
        card(t("Before you play on"), t("Answer every offer and complete your roster."), t("Press “Finish my transfer window”: the other clubs react, then the recap shows who went where."), t("From the end of Major 2, a player in his last year can agree to join another club for next season.")),
      ],
    },
    {
      id: "money", label: t("Money"), title: t("Money"),
      lead: t("The amount at the top is what your club has in the bank."),
      cards: [
        card(t("What comes in"), t("Your club's revenue each season, and your main sponsor, chosen in the Office."), t("Prize money: the club keeps {pct} %, players and coach share the rest.", { pct: Math.round(100 * ORG_PRIZE_SHARE) }), t("End-of-season bonuses for Majors and the Worlds, shirts sold to your fans, and player sales.")),
        card(t("What goes out"), t("Salaries of players and coach, every season."), t("Transfer fees."), t("Staff, facilities, bootcamps and academy."), t("Above {amount} at the end of a season, part of the cash is spent by the organisation.", { amount: formatMoney(RESERVES.above) })),
        card(t("If you go into debt"), t("Below zero, you have to sell: offers cannot be refused."), t("Only players aged 21 or younger can be renewed.")),
        card(t("Your board"), t("It sets a goal for the season and watches your results."), t("If its confidence is under {n} at the end of a season, you are sacked and pick another club.", { n: OFFICE.board.fire })),
      ],
    },
    {
      id: "academy", label: t("Academy"), title: t("The academy"),
      lead: t("Train your own talents instead of buying them. Founding it costs about {cost}, then {upkeep} per season, more or less by region.", { cost: formatMoney(ACADEMY.foundingCost), upkeep: formatMoney(ACADEMY.upkeep) }),
      cards: [
        card(t("Young players"), t("Sign them from ranked, even before they turn {age}.", { age: PRO_MIN_AGE }), t("Rich rival academies want the same ones."), t("An academy coach trains them.")),
        card(t("Their circuit"), t("With 3 players, your academy plays 6 Opens, 2 Majors and a Worlds."), t("Playing raises potential, not rating. Rating grows with training between seasons.")),
        card(t("Their future"), t("From {age}: promote, keep, loan, sell or release.", { age: PRO_MIN_AGE }), t("From {from} to {to} rating, keeping one costs much more.", { from: ACADEMY.graduateOvr, to: ACADEMY.leaveOvr - 1 }), t("At {ovr} rating or after age {age}, he must leave.", { ovr: ACADEMY.leaveOvr, age: ACADEMY.maxAge }), t("An injured starter can be replaced by a youngster.")),
        card(t("Later on"), t("After {n} seasons, a second academy can open in a weaker region.", { n: ACADEMY.outpost.after })),
      ],
    },
    {
      id: "more", label: t("The rest"), title: t("Around the game"),
      lead: t("The rest of your life as a manager."),
      cards: [
        card(t("Messages and news"), t("Players, press and fans write to you. The season waits until you answer your players."), t("News on the home page tells you what happens elsewhere.")),
        card(t("Hall of fame"), t("Titles, legends, records, rivalries, challenges and achievements."), t("Ctrl + K finds any player or team.")),
        card(t("Teams without an organisation"), t("Start with a team that has no money, or with three ranked players (My Team)."), t("Reach the objectives to turn semi-pro, then become a real club.")),
        card(t("Off-season and careers"), t("Offers, contracts and summer tournaments before the new season."), t("“My careers” keeps several games, with automatic backups."), t("Language, text size and speed are in the menu.")),
      ],
    },
  ];
}
