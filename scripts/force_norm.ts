import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

const ALL_CARGOS = [
  '1TEN_QOS',
  '1TEN_QOPM_QOC_QOE',
  '1SGT_QPPM_QPE',
  '3SGT_QPPM_QPE'
];

async function run(): Promise<void> {
  const { data: subjects, error } = await supabase.from('subjects').select('*');
  if (error) return console.error(error);

  for (const subject of subjects) {
    if (!subject.subcategories || subject.subcategories.length === 0) continue;
    let modified = false;

    const newSubs = subject.subcategories.map((sub: { name: string, eap_categories?: string[] | null, [key: string]: unknown }) => {
      const isUndef = sub.eap_categories === undefined || sub.eap_categories === null;
      if (subject.name === 'Legislação Jurídica') {
        let newCats = sub.eap_categories || [...(subject.eap_categories || ALL_CARGOS)];
        const isCodigoPenalMilitar = sub.name.includes('Código Penal Militar');
        const isLei8429 = sub.name.includes('Lei Federal nº 8.429');
        
        if (!isCodigoPenalMilitar && !isLei8429) {
            newCats = newCats.filter((c: string) => c !== '1TEN_QOS');
        } else {
            if (!newCats.includes('1TEN_QOS')) newCats.push('1TEN_QOS');
        }

        if (JSON.stringify(newCats) !== JSON.stringify(sub.eap_categories)) {
           modified = true;
           console.warn(`Setting ${sub.name} to`, newCats);
           return { ...sub, eap_categories: newCats };
        }
      } else if (isUndef) {
        const parentCats = subject.eap_categories || ALL_CARGOS;
        modified = true;
        return { ...sub, eap_categories: parentCats };
      }
      return sub;
    });

    if (modified) {
       console.warn("Activating update for:", subject.name);
       const {data: updatedData, error: updateError} = await supabase
         .from('subjects')
         .update({ subcategories: newSubs })
         .eq('id', subject.id)
         .select(); // force return
       if (updateError) console.error("Update failed:", updateError);
       else console.warn("Rows returned:", updatedData?.length);
    }
  }
}
run();
