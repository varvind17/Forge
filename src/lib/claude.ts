// Calls the Claude API directly from the app with the key saved in Settings.
import { getSecrets, getDB } from './store';

export const hasKey = () => !!getSecrets().claudeKey;

export async function ask(prompt: string, opts: { system?: string; image?: { data: string; type: string }; images?: { data: string; type: string }[]; max?: number } = {}) {
  const key = getSecrets().claudeKey;
  if (!key) throw new Error('Add your Claude API key in Settings to use this.');
  const content: any[] = [];
  for (const im of [...(opts.image ? [opts.image] : []), ...(opts.images || [])]) content.push({ type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } });
  content.push({ type: 'text', text: prompt });
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: getDB().settings.ai.model, max_tokens: opts.max || 1024, system: opts.system, messages: [{ role: 'user', content }] }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j?.error?.message || `Claude API error ${res.status}`);
  return (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n');
}
export function jsonFrom(text: string) {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = m ? m[1] : text;
  const a = body.indexOf('{'), b = body.lastIndexOf('}');
  const a2 = body.indexOf('['), b2 = body.lastIndexOf(']');
  const useArr = a2 >= 0 && (a < 0 || a2 < a);
  return JSON.parse(useArr ? body.slice(a2, b2 + 1) : body.slice(a, b + 1));
}
export async function testKey() { const t = await ask('Reply with the single word: ok', { max: 10 }); return t.trim().length > 0; }

const DIET_NOTE = () => {
  const d = getDB().settings.diet;
  return { all: 'no restrictions', pesc: 'pescatarian', veg: 'vegetarian (eats eggs and dairy, no meat or fish)', lacto: 'lacto-vegetarian (dairy, no eggs, meat or fish)', vegan: 'vegan' }[d.type] + (d.avoid.length ? `; avoids ${d.avoid.join(', ')}` : '');
};

export type FoodItem = { name: string; serving: string; qty: number; kcal: number; p: number; c: number; f: number; fib: number };
export async function estimateFood(text: string, image?: { data: string; type: string }): Promise<FoodItem[]> {
  const out = await ask(
    `Estimate nutrition for this ${image ? 'meal photo' : 'meal description'}${text ? `: "${text}"` : ''}.
Return only JSON: {"items":[{"name":"","serving":"","qty":1,"kcal":0,"p":0,"c":0,"f":0,"fib":0}]} where kcal/p(protein g)/c(carbs g)/f(fat g)/fib(fiber g) are per serving and qty is the number of servings eaten. Use typical US portion sizes when unclear. Be realistic, not optimistic.`,
    { image, system: 'You are a careful nutrition estimator. Output JSON only.', max: 1200 });
  const j = jsonFrom(out);
  return (j.items || j || []).map((x: any) => ({ name: String(x.name || 'Food'), serving: String(x.serving || '1 serving'), qty: +x.qty || 1, kcal: +x.kcal || 0, p: +x.p || 0, c: +x.c || 0, f: +x.f || 0, fib: +x.fib || 0 }));
}
export async function suggestMealAI(remaining: { kcal: number; p: number; fib: number }, meal: string) {
  return ask(`Suggest 3 ${meal} ideas for someone whose diet is ${DIET_NOTE()}. They have about ${Math.round(remaining.kcal)} kcal, ${Math.round(remaining.p)} g protein and ${Math.round(remaining.fib)} g fiber left for today. Favour high protein and fiber, simple to make. One line each with rough protein, fiber and calories. No preamble.`, { max: 500 });
}
// Turn a spoken or typed command during a workout into an action.
export async function parseWorkoutCommand(text: string, current: string[]) {
  const out = await ask(`A lifter said during a workout: "${text}". Current exercises: ${current.join('; ')}.
Return only JSON: {"action":"add"|"swap"|"note","exercise":"exercise name in standard gym terms","replace":"name of current exercise to replace, if swap","sets":3,"reps":"10" or "8-12"}`,
    { system: 'Output JSON only.', max: 300 });
  return jsonFrom(out);
}
export async function exercisesForEquipment(item: string) {
  const out = await ask(`List up to 6 strength exercises that use "${item}". Return only JSON: {"exercises":[{"name":"","primary":["one of: chest, lats, middle back, shoulders, quadriceps, hamstrings, glutes, biceps, triceps, abdominals, lower back, calves, traps, forearms, adductors, abductors"],"secondary":[],"compound":true,"how":"2-3 sentence how-to"}]}`,
    { system: 'Output JSON only.', max: 1500 });
  return jsonFrom(out).exercises || [];
}
export async function weeklyCheckin(summary: string) {
  return ask(`Here is my last 7 days of training, cardio, yoga, nutrition and weight data:\n${summary}\nGive me a short weekly check-in: 3 things going well or not, and 2 specific adjustments for next week. Be evidence-based and concise. Plain text, no headings.`, { max: 600 });
}
