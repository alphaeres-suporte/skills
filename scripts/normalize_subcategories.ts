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

async function run(): Promise<void> {
  let allQuestions: { subject?: string, subcategory?: string, eap_categories?: string[] }[] = [];
  let from = 0;
  const pageSize = 1000;
  let hasMore = true;

  while (hasMore) {
    const { data, error } = await supabase
      .from('questions')
      .select('subject, subcategory, eap_categories')
      .range(from, from + pageSize - 1);

    if (error) {
       console.error("Error fetching questions:", error);
       return;
    }
    allQuestions = [...allQuestions, ...(data || [])];
    hasMore = (data?.length || 0) === pageSize;
    from += pageSize;
  }

  console.warn(`Fetched ${allQuestions.length} questions.`);
  console.warn("Fetching subjects...");
  const { data: subjects, error: subjError } = await supabase.from('subjects').select('*');
  
  if (subjError) {
    console.error("Error fetching subjects:", subjError);
    return;
  }

  let totalFixes = 0;

  for (const subject of subjects) {
    if (!subject.subcategories || subject.subcategories.length === 0) continue;

    let modified = false;
    const newSubcategories = subject.subcategories.map((sub: { name: string, eap_categories?: string[], [key: string]: unknown }) => {
      // If it already has an explicit array (even empty), respect it?
      // Actually, if it's undefined, we ABSOLUTELY must calculate it.
      // If the user already manually set it (like we just did in the previous script or via the new UI), 
      // we might want to leave it alone OR merge it?
      // Let's just recalculate it for EVERY subcategory to be perfectly in sync with its questions!
      // Wait, if a subcategory has NO questions yet, but the user explicitly restricted it, we don't want to wipe it.
      // So we take its current explicit categories, and UNION with any categories from its questions.

      const currentCats = new Set<string>(sub.eap_categories || []);
      const wasUndefined = sub.eap_categories === undefined;

      // Find all questions for this subcategory
      const qs = allQuestions.filter(q => 
        q.subject?.toLowerCase() === subject.name.toLowerCase() &&
        q.subcategory?.trim().toLowerCase() === sub.name.trim().toLowerCase()
      );

      qs.forEach(q => {
        if (q.eap_categories) {
          q.eap_categories.forEach((cat: string) => currentCats.add(cat));
        }
      });

      const newCatsArray = Array.from(currentCats);

      // Se não havia definido antes, e continua não tendo questões,
      // ele deveria pertencer aos cargos da disciplina pai, para não sumir.
      if (wasUndefined && qs.length === 0) {
          subject.eap_categories?.forEach((cat: string) => newCatsArray.push(cat));
      }

      // Check if we need to update
      // We only update if it was undefined, OR if we found NEW categories from questions that were missing.
      // However, to keep it simple and clean, if it was undefined, we definitely update.
      if (wasUndefined) {
          modified = true;
          console.warn(`- Normalizing "${sub.name}" -> [${newCatsArray.join(', ')}]`);
          return { ...sub, eap_categories: newCatsArray };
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
  
  console.warn(`Done! Fixed ${totalFixes} subjects.`);
}

run();
