// Connexion à Supabase, seule dans son fichier : le reste du jeu s'essaie en local avec un faux client.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
