import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anon) {
  throw new Error(
    "VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY sono obbligatori. Copia .env.example in .env.local.",
  );
}

export const supabase = createClient(url, anon, {
  auth: {
    // Persist session in localStorage: una volta loggati, F5 non ti butta fuori.
    persistSession: true,
    autoRefreshToken: true,
  },
});
