import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://iyetedxrwcjwwesgdogd.supabase.co";
const supabaseAnonKey =
  "sb_publishable_pXnvXK736yz7Gope7f45vg_GrnZp-8y";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type { Session, User } from "@supabase/supabase-js";
