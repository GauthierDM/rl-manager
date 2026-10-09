import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../config.js";
import { state } from "./state.js";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Sauvegarde la carrière de l'utilisateur connecté dans Supabase.
export async function saveCareer() {
  await sb.from("saves").upsert({
    user_id: state.user.id,
    state: state.career ?? {},
    updated_at: new Date().toISOString(),
  });
}

export const signUp = (email, password) => sb.auth.signUp({ email, password });
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signOut = () => sb.auth.signOut();