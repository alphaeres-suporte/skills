import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const ALL_CARGOS = [
  '1TEN_QOS',
  '1TEN_QOPM_QOC_QOE',
  '1SGT_QPPM_QPE',
  '3SGT_QPPM_QPE'
];

async function run(): Promise<void> {
  console.warn("Fetching subjects...");
  const { data: subjects, error } = await supabase.from('subjects').select('*');
  
  if (error) {
    console.error("Error fetching subjects:", error);
    return;
  }

  let totalFixes = 0;

  for (const subject of subjects) {
    if (!subject.subcategories || subject.subcategories.length === 0) continue;

    let modified = false;
    const newSubcategories = subject.subcategories.map((sub: { name: string, eap_categories?: string[], [key: string]: unknown }) => {
      const isMagef = sub.name.toLowerCase().includes('magef');
      const isInstrucao = sub.name.toLowerCase().includes('instrução conjunta');

      if (isMagef || isInstrucao) {
        let currentCats = sub.eap_categories;
        
        // Se a subcategoria for velha e ainda nao tiver eap_categories
        if (!currentCats) {
            // Assume que ela devia estar visivel para os cargos em que a disciplina está, 
            // mas nós vamos DELETAR o do QOS.
            currentCats = subject.eap_categories || ALL_CARGOS;
        }

        const newCats = (currentCats || []).filter((cat: string) => cat !== '1TEN_QOS');
        
        // Has it changed?
        if (JSON.stringify(currentCats) !== JSON.stringify(newCats)) {
          console.warn(`- Removing QOS from "${sub.name}" in Subject "${subject.name}"`);
          modified = true;
          return { ...sub, eap_categories: newCats };
        }
      }
      return sub;
    });

    if (modified) {
      console.warn(`Updating subject ${subject.name}...`);
      const { error: updateError } = await supabase
        .from('subjects')
        .update({ subcategories: newSubcategories })
        .eq('id', subject.id);
        
      if (updateError) {
        console.error("  -> Failed to update:", updateError);
      } else {
        totalFixes++;
        console.warn("  -> Updated successfully.");
      }
    }
  }
  
  // Vamos revalidar pra ver se tem alguma subcategoria vazia (sem questoes e sem eap_categories) 
  // que ficou pra trás e só queremos resetar para arrumar a sujeira no banco
  console.warn(`Done! Fixed ${totalFixes} subjects.`);
}

run();
