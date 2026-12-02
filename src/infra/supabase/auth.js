import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { state } from "../../app/state.js";
import { createSaveQueue } from "./saveQueue.js";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Envoie la carrière de l'utilisateur connecté dans Supabase (état lu au moment de l'envoi).
async function writeCareer() {
  if (!state.user) return;
  const { error } = await sb.from("saves").upsert({
    user_id: state.user.id,
    state: state.career ?? {},
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

const saves = createSaveQueue(writeCareer);

// Sauvegarde en arrière-plan : rend la main tout de suite, l'envoi part dès que le précédent est fini.
export const saveCareer = () => saves.request();
// Attend la fin des sauvegardes en cours (avant déconnexion ou rechargement).
export const flushSaves = () => saves.flush();
export const isSaving = () => saves.busy();

export const signUp = (email, password) => sb.auth.signUp({ email, password });
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signOut = () => sb.auth.signOut();
