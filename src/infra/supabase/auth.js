import { sb } from "./client.js";
import { state } from "../../app/state.js";
import { createLocalCopy, createLocalSlots } from "../persistence/localCopy.js";
import { createSaveSlots } from "../persistence/saveSlots.js";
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

/** Panne de réseau (et non une erreur du jeu). */
export const isOffline = (/** @type {any} */ e) => !navigator.onLine || /failed to fetch|networkerror|load failed/i.test(e?.message ?? "");

const sync = createCareerSync({
  remote, local: createLocalCopy(userId), getCareer: () => state.career,
  isOffline, onStatus: (status, error) => onStatus(status, error),
});

/** Table « save_slots » (docs/supabase.sql) : les autres carrières et les copies automatiques. */
export const saveSlots = createSaveSlots({
  local: createLocalSlots(userId),
  remote: {
    list: async () => (unwrap(await sb.from("save_slots").select("info").eq("user_id", userId())) ?? []).map((r) => r.info),
    get: async (slot) => unwrap(await sb.from("save_slots").select("state").eq("user_id", userId()).eq("slot", slot).maybeSingle())?.state ?? null,
    put: async (info, payload) => void unwrap(await sb.from("save_slots").upsert({ user_id: userId(), slot: info.slot, info, state: payload, updated_at: info.at })),
    remove: async (slot) => void unwrap(await sb.from("save_slots").delete().eq("user_id", userId()).eq("slot", slot)),
  },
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
/** Lien de réinitialisation envoyé par e-mail ; il ramène au jeu, qui demande alors le nouveau mot de passe. */
export const askPasswordReset = (email) => sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
export const setPassword = (password) => sb.auth.updateUser({ password });
/** Prévient quand l'utilisateur arrive par le lien de réinitialisation. */
export const onPasswordRecovery = (callback) => void sb.auth.onAuthStateChange((event) => event === "PASSWORD_RECOVERY" && callback());
/** Efface le compte et toutes ses sauvegardes (fonction delete_my_account, docs/supabase.sql). */
export const deleteAccount = async () => void unwrap(await sb.rpc("delete_my_account"));
