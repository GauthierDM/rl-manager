// Parcours du jeu dans un vrai navigateur, sans fenêtre : npm run test:browser (Chrome ou Edge installé, aucun paquet à ajouter).
// Nouvelle carrière, tous les onglets, un match en direct, une saison, rechargement. Échoue à la première erreur de la page.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.PORT ??= "5179"; // pas celui du serveur lancé à la main
const { port } = await import("./server.mjs");

const exe = [
  process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium", "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && existsSync(p));
if (!exe) throw new Error("Chrome ou Edge introuvable : indique son chemin dans CHROME_PATH.");
const browser = spawn(exe, ["--headless=new", "--disable-gpu", "--mute-audio", "--no-first-run", "--no-sandbox", "--remote-debugging-port=0", `--user-data-dir=${mkdtempSync(join(tmpdir(), "rlm-"))}`, "about:blank"], { windowsHide: true });
const endpoint = await new Promise((ok, ko) => {
  browser.stderr.on("data", (d) => {
    const m = /ws:\/\/\S+/.exec(d);
    if (m) ok(m[0]);
  });
  setTimeout(() => ko(new Error("Le navigateur ne démarre pas.")), 20000);
});
const ws = new WebSocket(endpoint);
await new Promise((ok) => (ws.onopen = ok));
let seq = 0;
const waiting = new Map();
const errors = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  waiting.get(m.id)?.(m);
  waiting.delete(m.id);
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
};
const send = (method, params = {}, sessionId = undefined) => new Promise((ok) => {
  waiting.set(++seq, ok);
  ws.send(JSON.stringify({ id: seq, method, params, sessionId }));
});

let failed = false;
try {
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  const run = async (name, body) => {
    const expression = `(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const until = async (test, what) => { for (let i = 0; i < 100; i++) { const v = test(); if (v) return v; await wait(100); } throw new Error("attente : " + what); };
      const $ = (s) => document.querySelector(s);
      const closeAll = async () => { for (let i = 0; i < 40 && $("dialog[open]"); i++) { const d = $("dialog[open]"); (d.querySelector("button.btn--primary") ?? d.querySelector("button")).click(); await wait(60); } };
      ${body}
    })()`;
    const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (result.exceptionDetails) throw new Error(`${name} : ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
    if (errors.length) throw new Error(`${name} : ${errors.join("\n")}`);
    console.log(`OK    ${name}`);
    return result.result.value;
  };
  await send("Page.navigate", { url: `http://localhost:${port}/` }, sessionId);
  // Écran d'ordinateur (1870 × 925) : chaque départ, avec le bouton visible sans défiler. Il avait disparu le 26/12/2026.
  const screen = (width, height, mobile) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }, sessionId);
  await screen(1870, 925, false);
  await run("nouvelle carrière sur ordinateur", `await until(() => $("#setup")?.style.display === "block" && $(".picker-card h2"), "écran de départ"); await wait(300);
    for (const mode of ["classic", "open", "myTeam", "classic"]) { $('input[name="ms-mode"][value="' + mode + '"]').click(); await wait(100);
      const b = $("#new-career").getBoundingClientRect();
      if (document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id !== "new-career") throw new Error("bouton hors de l'écran : " + mode); }`);
  await screen(390, 844, true);
  await run("nouvelle carrière", `(await until(() => $("#setup")?.style.display === "block" && $("#new-career"), "écran de départ")).click();
    await until(() => $("#game").style.display === "block", "écran du club"); await wait(300);
    if (!$("#briefing")?.open) throw new Error("pas de briefing au premier lancement"); await closeAll(); await wait(200);
    if (!$(".spot")) throw new Error("pas de projecteur sur le capitaine");
    $("#sim").click(); await wait(100); if ($("#season-flow").style.display === "block") throw new Error("la saison démarre sans capitaine");
    const captain = $('[data-tab-panel="roster"] [data-life="captain"]'); captain.value = captain.options[1].value;
    captain.dispatchEvent(new Event("change", { bubbles: true })); await wait(200); if ($(".spot")) throw new Error("projecteur resté après le choix");`);
  // Mercato : les flèches changent bien de page, sans avoir choisi de joueur. Elles restaient bloquées sur la page 1 (26/12/2026).
  const pages = `$('#sub-nav [data-tab="market"]').click(); await wait(200); await closeAll();
    const seen = () => $(".shelf-nav span").textContent + $(".shelf .target").dataset.target;
    const first = seen(); $('[data-shelf="1"]').click(); await wait(100);
    const second = seen(); if (second === first || !second.startsWith("2 /")) throw new Error("page suivante sans effet : " + second);
    $('[data-shelf="-1"]').click(); await wait(100); if (seen() !== first) throw new Error("page précédente sans effet : " + seen());`;
  await run("pages du mercato sur téléphone", pages);
  await screen(1870, 925, false);
  await run("pages du mercato sur ordinateur", pages);
  // Bureau : le bouton des offres de clubs n'écrase ni le titre ni la barre de la réputation, même à 100 (27/12/2026).
  const jobOffers = `const s = (await import("/src/app/state.js")).state, { isOrg } = await import("/src/domain/players/players.js"), { renderOffice } = await import("/src/ui/club/officeView.js"), before = s.career.jobOffers;
    s.career.jobOffers = s.teams.filter((x) => isOrg(x) && x.id !== s.career.userTeamId).slice(0, 3).map((x) => x.id);
    $('#sub-nav [data-tab="office"]').click(); await wait(100); await closeAll(); renderOffice();
    const dials = [...document.querySelectorAll(".desk-dial")]; for (const d of dials) d.querySelector("b").firstChild.data = "100";
    const all = (sel, side) => new Set(dials.map((d) => Math.round(d.querySelector(sel).getBoundingClientRect()[side])));
    if (all("h3", "height").size > 1) throw new Error("titre d'un cadran sur plusieurs lignes");
    if (innerWidth > 1000 && all(".bar", "top").size > 1) throw new Error("barres des cadrans décalées");
    const b = $('.desk-dial [data-office="jobs"]'), r = b.getBoundingClientRect();
    if (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== b) throw new Error("bouton des offres caché");
    b.click(); await wait(100); if (document.querySelectorAll(".jobs-dialog[open] .office-offer").length !== 3) throw new Error("fenêtre des offres incomplète");
    $(".jobs-dialog").close(""); s.career.jobOffers = before; renderOffice();`;
  await run("offres de clubs au bureau sur ordinateur", jobOffers);
  await screen(390, 844, true);
  await run("offres de clubs au bureau sur téléphone", jobOffers);
  await run("tous les onglets, sans débordement sur mobile", `for (const b of document.querySelectorAll("#sub-nav [data-tab]")) { b.click(); await wait(60); await closeAll();
      const panel = $('[data-tab-panel="' + b.dataset.tab + '"]');
      if (panel.hidden || !panel.textContent.trim()) throw new Error("onglet vide : " + b.dataset.tab);
      if (document.documentElement.scrollWidth > innerWidth + 1) throw new Error("déborde : " + b.dataset.tab); }`);
  await run("panthéon : joueurs, vos joueurs, coachs, palmarès et frise", `$('#sub-nav [data-tab="records"]').click(); await wait(100);
    for (const v of ["players", "trained", "coaches", "honours", "timeline"]) { $('[data-pantheon="' + v + '"]').click(); await wait(60);
      if (!$("#records").querySelector(".stars, .eras, .honours, .line") && !(v === "trained" && $("#records .hint"))) throw new Error("vue vide : " + v);
      if (document.documentElement.scrollWidth > innerWidth + 1) throw new Error("déborde : " + v); }
    $('[data-hx^="season:real-"]').click(); await wait(60); if (!$(".line-champion .trio")) throw new Error("saison réelle sans champion");
    $('[data-pantheon="club"]').click();`);
  await run("listes déroulantes habillées", `if (CSS.supports("appearance", "base-select")) { $('#sub-nav [data-tab="roster"]').click(); await wait(100); await closeAll();
      if (!$("[data-line-position] selectedcontent") || !$("[data-line-position] option small") || !$('[data-life="captain"] option .face')) throw new Error("liste sans détail ou sans visage"); }`);
  await run("jeune sur le point de quitter l'académie : la saison attend", `const s = (await import("/src/app/state.js")).state, c = await import("/src/app/career.js");
    const { createNormalRegen } = await import("/src/domain/players/regens.js"), { statsForOvr } = await import("/src/domain/players/players.js");
    for (const o of s.career.market.offers) c.refuseTransfer(o.id);
    const kid = (id, age, ovr) => ({ ...createNormalRegen(Math.random, id, "EU"), age, stats: statsForOvr(Math.random, ovr, age), potential: 88, morale: 80, contract: { teamId: null, salary: 5, seasonsLeft: 0 } });
    const before = s.career.academy;
    s.career.academy = { founded: 1, region: "EU", players: [kid("smoke-aged", 19, 60), kid("smoke-strong", 16, 78)] };
    (await import("/src/ui/market/marketView.js")).renderMarket(); $('#sub-nav [data-tab="market"]').click();
    const ask = () => until(() => $("dialog.young-exit-dialog[open]"), "pop-up du jeune"), answer = async (v) => { (await ask()).querySelector('button[value="' + v + '"]').click(); await wait(150); };
    $('[data-market="finish"]').click(); await answer("later");
    if (s.career.market.phase === 3 || s.career.academy.players.length !== 2) throw new Error("le mercato se ferme sans décision");
    $("#sim").click(); await wait(200); (await until(() => $('[data-act="playStep"]'), "début de saison")).click();
    (await until(() => $("dialog.finish-market-dialog[open]"), "fin de mercato")).querySelector('[value="confirm"]').click(); await answer("later");
    if (s.career.currentRun?.view || s.career.market.phase === 3) throw new Error("la saison continue sans décision");
    $('[data-act="playStep"]').click(); (await until(() => $("dialog.finish-market-dialog[open]"), "fin de mercato")).querySelector('[value="cancel"]').click(); await wait(100);
    $('#season-flow [data-act="club"], #f-back')?.click(); await wait(200);
    $('#sub-nav [data-tab="market"]').click(); $('[data-market="finish"]').click(); await answer("release"); await answer("release"); await ask(); /* libérer demande un deuxième clic */
    if (s.career.academy.players.some((p) => p.id === "smoke-aged")) throw new Error("le jeune trop âgé est resté");
    $("dialog.young-exit-dialog").querySelector('[value="later"]').click(); await wait(150); s.career.academy = before;`);
  await run("récapitulatif des transferts en fin de mercato", `const s = (await import("/src/app/state.js")).state, c = await import("/src/app/career.js");
    for (const o of s.career.market.offers) c.refuseTransfer(o.id); (await import("/src/ui/market/marketView.js")).renderMarket();
    $('#sub-nav [data-tab="market"]')?.click(); $('[data-market="finish"]').click();
    (await until(() => $("dialog.transfer-board[open] .tb-actions button"), "récapitulatif")).click(); await wait(100);
    if ($("dialog.transfer-board[open]")) throw new Error("le récapitulatif s'ouvre deux fois");`);
  // Dans la zone : la pop-up tient à l'écran, sur téléphone et sur ordinateur, et ne s'ouvre qu'une fois par événement (28/12/2026).
  const zone = `const s = (await import("/src/app/state.js")).state, { renderFlow } = await import("/src/ui/season/seasonFlow.js"), { run, view } = s.career.currentRun;
    const before = run.hotBoost; run.hotBoost = { [view.eventName]: { [s.career.userTeamId]: 9 } }; delete s.career.zoneSeen; await closeAll(); renderFlow();
    const d = await until(() => $("dialog.zone-dialog[open]"), "pop-up de la zone"); await wait(1000);
    if (d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1) throw new Error("la pop-up défile");
    if (d.querySelectorAll(".zone-trio img").length !== 3 || d.querySelectorAll("li").length !== 3) throw new Error("pop-up incomplète");
    d.querySelector(".btn--primary").click(); renderFlow(); if ($("dialog.zone-dialog[open]")) throw new Error("la pop-up s'ouvre deux fois"); run.hotBoost = before;`;
  await run("début de saison", `const c = await import("/src/app/career.js"); c.finishUserWindow(); $("#sim").click(); await wait(200);
    (await until(() => $('[data-act="playStep"]'), "début de saison")).click(); await until(() => $('[data-act="watch"]'), "match");`);
  await run("dans la zone sur téléphone", zone);
  await screen(1870, 925, false);
  await run("dans la zone sur ordinateur", zone);
  await screen(390, 844, true);
  await run("match en direct et banc", `(await until(() => $('[data-act="watch"]'), "match")).click();
    await wait(300); $('[data-act="skipGame"]').click(); await until(() => !$(".live-bench").hidden, "banc");
    const job = () => $('.live-bench [data-coach-job="bench"]'); job().click(); await wait(100);
    if (!$(".live") || !job()?.checked || $('.live-bench [data-bench="calm"]')) throw new Error("coaching confié pendant le match"); job().click(); await wait(100);
    $('[data-act="skipSeries"]').click();
    await until(() => $(".series-stats"), "statistiques");`);
  await run("saison complète", `const s = (await import("/src/app/state.js")).state, c = await import("/src/app/career.js"), l = await import("/src/app/liveSeason.js");
    l.skipStep(); for (let i = 0; i < 20 && !l.seasonFinished(); i++) { l.playNext(); l.skipStep(); for (const o of s.career.market?.offers ?? []) c.refuseTransfer(o.id); c.finishUserWindow(); }
    (await import("/src/ui/season/seasonFlow.js")).renderFlow(); await closeAll();
    // Un joueur qui attend une réponse bloque la suite ; une fois répondu, elle reprend.
    const box = await import("/src/domain/career/inbox.js"), team = () => s.teams.find((x) => x.id === s.career.userTeamId);
    if (!box.waitingPlayers(s.career, team()).length) box.sendMessage(s.career, { from: "player", step: "Open 6", key: "Thanks for keeping your word. It means a lot to me.", params: {}, topic: "thanks", open: true, playerId: team().playerIds[0] });
    (await import("/src/ui/season/seasonFlow.js")).renderFlow();
    if ($('[data-act="finish"]')) throw new Error("la saison continue sans répondre aux joueurs");
    $('[data-act="replies"]').click(); await wait(200); await closeAll();
    for (let i = 0; i < 40 && box.waitingPlayers(s.career, team()).length; i++) { const choice = $("[data-dilemma]"), form = $("#inbox form[data-free-reply]");
      const next = $(".stage .actions [data-open-mail]");
      if (choice) choice.click(); else if (!form) next.click(); else { form.elements.text.value = "Merci, je compte sur toi"; form.querySelector(".btn--primary").click(); } await wait(150); await closeAll(); }
    (await until(() => $("[data-resume]"), "reprendre la saison")).click(); await wait(300); await closeAll();
    $('[data-act="finish"]').click(); await wait(500); await closeAll();
    if (s.career.season !== 2) throw new Error("saison " + s.career.season);
    if (!$("#overview .off") || !$(".off [data-rewind]")) throw new Error("menu de fin de saison absent après le bilan");`);
  await run("sauvegarde enregistrée", `const a = await import("/src/infra/supabase/auth.js"); if (!(await a.flushSaves())) throw new Error("pas enregistrée");`);
  await send("Page.reload", {}, sessionId);
  await new Promise((r) => setTimeout(r, 1000));
  await run("rechargement", `await until(() => $("#game")?.style.display === "block", "carrière rechargée"); const s = (await import("/src/app/state.js")).state;
    if (s.career.season !== 2) throw new Error("saison " + s.career.season);
    const issues = (await import("/src/domain/career/worldCheck.js")).worldIssues({ ...s, career: s.career }); if (issues.length) throw new Error(issues.join("\\n"));`);
} catch (e) {
  failed = true;
  console.error(`ÉCHEC ${e.message}`);
} finally {
  await Promise.race([send("Browser.close"), new Promise((r) => setTimeout(r, 2000))]);
  browser.kill();
}
process.exit(failed ? 1 : 0);
