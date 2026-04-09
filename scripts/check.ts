import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function run(): Promise<void> {
  const { data, error } = await supabase.from('subjects').select('name, subcategories').eq('name', 'Legislação Jurídica').single();
  if (error) return console.error(error);
  
  data.subcategories.forEach((sub: { name: string, eap_categories?: string[] | null }) => {
    console.warn(`${sub.name}: ${JSON.stringify(sub.eap_categories)}`);
  });
}
run();
