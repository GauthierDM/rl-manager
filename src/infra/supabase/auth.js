import { sb } from "./client.js";
import { state } from "../../app/state.js";
import { createLocalCopy } from "../persistence/localCopy.js";
import { createCareerSync } from "./careerSync.js";

const userId = () => state.user.id;
const saveId = "state->saveMeta->>id";
const row = (payload) => ({ user_id: userId(), state: payload, updated_at: new Date().toISOString() });
const unwrap = ({ data, error }) => {
  if (error) throw error;
  return data;
};

/** Table « saves » : une ligne par compte, la carrière dans la colonne state. */
const remote = {
  read: async () => unwrap(await sb.from("saves").select("state").eq("user_id", userId()).maybeSingle())?.state ?? null,
  async readMeta() {
    const found = unwrap(await sb.from("saves").select("meta:state->saveMeta").eq("user_id", userId()).maybeSingle());
    return found ? found.meta : undefined;
  },
  async replace(payload, baseId) {
    const update = sb.from("saves").update(row(payload)).eq("user_id", userId());
    return unwrap(await (baseId ? update.eq(saveId, baseId) : update.is(saveId, null)).select("user_id")).length > 0;
  },
  overwrite: async (payload) => void unwrap(await sb.from("saves").upsert(row(payload))),
};

let onStatus = () => {};
/** Écran prévenu à chaque changement d'état de la sauvegarde (ui/components/saveStatus.js). */
export const onSaveStatus = (callback) => (onStatus = callback);

const sync = createCareerSync({
  remote, local: createLocalCopy(userId), getCareer: () => state.career, onStatus: (status, error) => onStatus(status, error),
});

export const loadCareer = (choose) => sync.load(choose);
export const openSaves = () => sync.open();
// Sauvegarde en arrière-plan : rend la main tout de suite, l'envoi part dès que le précédent est fini.
export const saveCareer = () => sync.request();
export const overwriteCareer = () => sync.overwrite();
// Attend la fin des sauvegardes en cours (avant déconnexion). Faux si la carrière n'est pas enregistrée en ligne.
export const flushSaves = () => sync.flush();
export const isSaving = () => sync.busy();

/** Compte connecté sur ce navigateur, ou null. Lève une erreur si la session n'a pas pu être vérifiée (réseau). */
export async function sessionUser() {
  return unwrap(await sb.auth.getSession()).session?.user ?? null;
}

export const signUp = (email, password) => sb.auth.signUp({ email, password });
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signOut = () => sb.auth.signOut();
