import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const { count } = await db.from("textbook_materials").select("id", { count: "exact", head: true });
const { count: b } = await db.from("textbooks").select("id", { count: "exact", head: true }).not("catalog_key", "is", null);
console.log("자료", count, "교재", b);
