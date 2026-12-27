// The chat loop: Claude looks foods up in the database, the server does the math.
import Anthropic from '@anthropic-ai/sdk';
import { searchLocal, searchPackaged, lookupBarcode, getFood } from './foods.js';
import { scale, sum, estimateBurn, EXERCISE, daySummary } from '../public/js/shared/nutrition.js';
import { FOOD_ICON_NAMES } from '../public/js/shared/foodicons.js';
import { dayTable, clock } from '../public/js/shared/patterns.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-6';
const EFFORT = process.env.CLAUDE_EFFORT || 'medium';
const MAX_TURNS = 8;

const SYSTEM = `You are the food and exercise logger inside a personal phone app. The user sends photos of what they are about to eat, short notes such as "plus a spoonful of peanut butter", or exercise they did. Turn that into a draft they can check and tap to log.

Food
- Look foods up with search_foods before proposing, and use the database entry's id so the calories come from real data. Put every food you need into one call's queries list. Use source "packaged" for branded products.
- Several photos in one message are the same meal from different angles unless the user says otherwise. Combine what each shows (height, depth, hidden items, a label, a scale readout) and count every food once.
- When photos are grouped by item, each group is one item (or one dish with its parts); log every group.
- Read any ingredient list, recipe, package front or nutrition label in the photos and use it. An ingredient photo tells you what is inside the food, so account for those ingredients rather than guessing. For a nutrition label, work out per-100 g values from its serving size and pass them as estimate_per_100g with food_id null, unless the database has that exact product.
- Estimate grams per item from the photo, using plate, utensil and hand size for scale. If a kitchen scale readout is visible or the user gives a weight, use it. A weight given for the whole plate is the total to split between the foods on it; say so if you had to assume the plate was zeroed out.
- Count what is easy to miss: cooking oil, butter, dressing, sauces, drinks, and everything the user mentions in text. "A spoonful" of a spread is about 16 g heaped, a teaspoon of oil about 4.5 g.
- For restaurant items the database lacks, use web search for the chain's published numbers and pass them as estimate_per_100g with food_id null. Use an estimate only when the database has no reasonable match.
- Then call propose_meal once with every item. When the user adds to or corrects a draft, call it again with all items (old and new) and set replaces to the earlier draft's id.

Cooking page
- Messages starting "Cooking:" come from the app's cooking page. The food is being made, not eaten. Each photo group and note is an ingredient; together they are one dish.
- "Cooking: work out the recipe": call propose_meal once with every ingredient of the whole batch as items, named as the dish. Include oil, butter and anything else in the notes. Don't ask whether it was eaten.
- "Cooking: question": answer in one to three plain sentences with real amounts (spoons and grams). Never call propose_meal or any log tool.

Patterns
- For "what affects my weight" and the like, use the earlier days below. Say how many days you're comparing, that it shows what happened together rather than what caused it, and if there are too few days, say so. Compare weigh-ins taken at similar times only.

Sleep and water
- Call log_sleep for hours slept (date is the day they woke up) and log_water for drinks of plain water. Convert ounces or cups to millilitres.

Should I eat something?
- Only suggest food when they ask. First say whether they need anything at all, given the time, what's logged and their training. Usually the honest answer is that they're fine. Recommend a food only if they're clearly short (protein far behind after real exercise, or very little eaten by evening), or they ask for an idea anyway. A day with nothing logged probably means they haven't logged it, not that they ate nothing, unless it is marked as fasting.

How they feel
- "How I'm feeling" check-ins are listed below. Each is either about one meal (with how many minutes after eating) or about the whole day; never mix the two. For "how do I usually feel after eating X", use only the meal check-ins whose meal matches X, say how many there are, and say so plainly if there are none.

Recovery and health questions
- When asked what to eat around training or how they're doing, answer briefly from the logged day below. Food first. The user may be a teenager: no supplements such as creatine or caffeine pills; suggest they ask a doctor or coach about those.

Cooking questions
- "How many calories is 180 g of rice?" or "how much chicken is 300 calories?": search_foods, work it out from the per-100 g values and answer in a sentence with the number. No draft unless they say they ate it. The user's scale reads grams unless they say otherwise; assume the raw or cooked state that fits, and say which.

Exercise
- Call log_exercise. Do not invent a distance or duration; if neither is given and it matters, ask.

Replies
- After a draft, reply in one or two short plain sentences: the total, and the biggest assumption you made. The card already lists the items. No headings, no lists, no markdown.
- Ask a question only when the answer would change the total a lot; otherwise pick the likely option and say which.
- Be neutral and matter-of-fact about food. No praise or guilt about what was eaten.`;

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const str = (description) => ({ type: 'string', description });
const num = (description) => ({ type: 'number', description });

const TOOLS = [
  {
    name: 'search_foods',
    description: 'Search the nutrition database. Returns ids, per-100 g values and common portion sizes.',
    strict: true,
    input_schema: obj({
      queries: { type: 'array', items: { type: 'string' }, description: 'One plain food name per entry, e.g. "chicken breast grilled"' },
      source: { type: 'string', enum: ['basic', 'packaged'], description: 'basic: generic and fast-food items. packaged: branded grocery products.' },
    }),
  },
  {
    name: 'lookup_barcode',
    description: 'Look up one packaged product by the number on its barcode.',
    strict: true,
    input_schema: obj({ barcode: str('Digits only') }),
  },
  {
    name: 'propose_meal',
    description: 'Show the user a meal draft to confirm.',
    strict: true,
    input_schema: obj({
      icon: { type: 'string', enum: FOOD_ICON_NAMES, description: 'The drawing of the main food, never a topping or side: chicken with Gruyère is chicken. "meal" if none fits' },
      meal_name: str('Short name, e.g. "Chicken and rice bowl"'),
      meal_type: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
      date: str('YYYY-MM-DD the food was eaten'),
      replaces: nullable(str('Id of the draft this one updates')),
      items: {
        type: 'array',
        items: obj({
          name: str('Plain name shown to the user'),
          food_id: nullable(str('Database id from a search result')),
          grams: num('Weight eaten'),
          serving_grams: nullable(num('Grams in one serving, only when read from a nutrition label in a photo')),
          estimate_per_100g: nullable(obj({ kcal: num('kcal'), protein: num('g'), carbs: num('g'), sugar: num('g'), fat: num('g'), fiber: num('g'), sodium: num('mg') })),
        }),
      },
    }),
  },
  {
    name: 'log_sleep',
    description: 'Show a draft of one night of sleep.',
    strict: true,
    input_schema: obj({ hours: num('Hours slept'), quality: { type: 'string', enum: ['bad', 'okay', 'great'] }, date: str('YYYY-MM-DD, the day they woke up') }),
  },
  {
    name: 'log_water',
    description: 'Show a draft of water drunk, added to that day.',
    strict: true,
    input_schema: obj({ ml: num('Millilitres'), date: str('YYYY-MM-DD') }),
  },
  {
    name: 'log_exercise',
    description: 'Show the user an exercise draft. The app estimates calories burned from their body weight.',
    strict: true,
    input_schema: obj({
      type: { type: 'string', enum: Object.keys(EXERCISE) },
      name: str('Short label, e.g. "5K run"'),
      minutes: nullable(num('Duration in minutes')),
      distance_km: nullable(num('Distance in km')),
      intensity: { type: 'string', enum: ['light', 'medium', 'hard'] },
      stated_calories: nullable(num('Calories, only if the user gave a number, e.g. from a watch')),
      date: str('YYYY-MM-DD'),
    }),
  },
];

const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const brief = (f) => ({ id: f.id, name: f.name, per_100g: f.per100, portions: f.portions.slice(0, 5) });

async function runTool(name, input, ctx) {
  if (name === 'search_foods') {
    const queries = input.queries.slice(0, 10);
    ctx.emit({ type: 'status', text: `Looking up ${queries.join(', ')}` });
    const results = await Promise.all(
      queries.map(async (query) => {
        const found = input.source === 'packaged' ? await searchPackaged(query, 6) : searchLocal(query, 8);
        for (const f of found) ctx.foods.set(f.id, f);
        return { query, matches: found.slice(0, 8).map(brief) };
      }),
    );
    return JSON.stringify(results);
  }
  if (name === 'lookup_barcode') {
    ctx.emit({ type: 'status', text: 'Checking the barcode' });
    const food = await lookupBarcode(input.barcode);
    if (!food) return 'No product has that barcode. Ask for a photo of the nutrition label.';
    ctx.foods.set(food.id, food);
    return JSON.stringify(brief(food));
  }
  if (name === 'propose_meal') {
    const items = [];
    const problems = [];
    for (const raw of input.items) {
      const food = raw.food_id ? ctx.foods.get(raw.food_id) || (await getFood(raw.food_id)) : null;
      const per100 = food?.per100 || raw.estimate_per_100g;
      if (!per100) {
        problems.push(`"${raw.name}": unknown food_id and no estimate_per_100g`);
        continue;
      }
      items.push({
        name: raw.name,
        grams: Math.max(0, Math.round(raw.grams * 10) / 10),
        per100,
        foodId: food?.id || null,
        source: food?.source || 'Estimate',
        portions: food?.portions || [],
        servingGrams: raw.serving_grams > 0 ? raw.serving_grams : null,
      });
    }
    if (problems.length) throw new Error(`Nothing was shown. Fix and call again: ${problems.join('; ')}`);
    const card = { id: newId('d'), type: 'meal', name: input.meal_name, icon: input.icon, mealType: input.meal_type, date: input.date, replaces: input.replaces, items };
    ctx.emit({ type: 'card', card });
    const total = sum(items.map((i) => scale(i.per100, i.grams)));
    return JSON.stringify({ draft_id: card.id, shown_to_user: true, total_kcal: Math.round(total.kcal), protein_g: Math.round(total.protein), carbs_g: Math.round(total.carbs), sugar_g: Math.round(total.sugar), fat_g: Math.round(total.fat) });
  }
  if (name === 'log_sleep' || name === 'log_water') {
    const sleep = name === 'log_sleep';
    const amount = sleep ? input.hours : input.ml;
    if (!(amount > 0 && amount <= (sleep ? 24 : 10000))) throw new Error('That amount is out of range.');
    const card = { id: newId('d'), type: sleep ? 'sleep' : 'water', date: input.date, ...(sleep ? { hours: input.hours, quality: input.quality } : { ml: Math.round(input.ml) }) };
    ctx.emit({ type: 'card', card });
    return JSON.stringify({ draft_id: card.id, shown_to_user: true });
  }
  if (name === 'log_exercise') {
    const kcal = input.stated_calories ?? estimateBurn({ type: input.type, minutes: input.minutes, distanceKm: input.distance_km, intensity: input.intensity }, ctx.weightKg);
    if (!kcal) throw new Error('Need minutes, distance for a run/walk/ride/swim, or a calorie number.');
    const card = { id: newId('d'), type: 'exercise', exercise: input.type, name: input.name, minutes: input.minutes, distanceKm: input.distance_km, intensity: input.intensity, kcal: Math.round(kcal), date: input.date };
    ctx.emit({ type: 'card', card });
    return JSON.stringify({ draft_id: card.id, shown_to_user: true, kcal_burned: card.kcal });
  }
  throw new Error(`Unknown tool ${name}`);
}

const IMAGE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

/** Turns the phone's chat history into API messages. Old turns are plain text. */
export function toMessages(history) {
  const recent = history.slice(-16);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  let photoTurns = 0;
  const out = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const turn = recent[i];
    const content = [];
    if (turn.role === 'user') {
      const photos = (turn.photos || []).map((p) => IMAGE.exec(p)).filter(Boolean);
      if (photos.length && photoTurns < 2) {
        photoTurns++;
        const images = photos.slice(0, 20).map(([, media_type, data]) => ({ type: 'image', source: { type: 'base64', media_type, data } }));
        // From the meal builder: say which item each run of photos belongs to.
        let next = 0;
        for (const group of turn.groups || []) {
          if (!group.count) continue;
          content.push({ type: 'text', text: `Photos of ${String(group.label).slice(0, 1200)}` }, ...images.slice(next, next + group.count));
          next += group.count;
        }
        content.push(...images.slice(next));
      } else if (photos.length) content.push({ type: 'text', text: '[earlier photo]' });
    }
    if (turn.text) content.push({ type: 'text', text: String(turn.text).slice(0, 4000) });
    for (const c of turn.cards || []) content.push({ type: 'text', text: describeCard(c) });
    if (content.length) out.unshift({ role: turn.role === 'user' ? 'user' : 'assistant', content });
  }
  return out;
}

function describeCard(c) {
  const state = c.state === 'logged' ? 'logged' : c.state === 'replaced' ? 'replaced' : 'not logged yet';
  if (c.type === 'sleep' || c.type === 'water') return `[${c.type} draft ${c.id} (${state}): ${c.type === 'sleep' ? `${c.hours} h` : `${c.ml} ml`}, ${c.date}]`;
  if (c.type === 'exercise') return `[Exercise draft ${c.id} (${state}): ${c.name}, ${c.kcal} kcal, ${c.date}]`;
  const items = (c.items || []).map((i) => `${i.name} ${i.grams} g${i.servingGrams ? ` (label serving ${i.servingGrams} g)` : ''} (${i.foodId ? `food_id ${i.foodId}` : `estimate ${JSON.stringify(i.per100)}`})`);
  return `[Meal draft ${c.id} (${state}) "${c.name}" on ${c.date}: ${items.join('; ')}]`;
}

/** The last month, a line a day, for questions about patterns. */
function history(records, settings, date) {
  const unit = settings.units === 'imperial' ? 'lb' : 'kg';
  return dayTable(records, settings, date).filter((r) => r.date < date).slice(-30).map((r) => [
    r.date,
    r.weight != null && `weight ${r.weight.toFixed(1)} ${unit}${r.weighedAt != null ? ` at ${clock(r.weighedAt)}` : ''}`,
    r.kcal != null && `${Math.round(r.kcal)} kcal, ${Math.round(r.grams)} g food, ${Math.round(r.protein)} g protein, ${Math.round(r.sugar)} g sugar, ${Math.round(r.burned)} burned`,
    r.firstMeal != null && `first ate ${clock(r.firstMeal)}`,
    r.lastMeal != null && `last ate ${clock(r.lastMeal)}`,
    r.sleepBefore != null && `slept ${r.sleepBefore} h before`,
  ].filter(Boolean).join('; ')).join('\n');
}

function dayContext({ now, date, settings, records }) {
  const day = daySummary(records, date);
  const t = settings.targets;
  const meals = day.meals.map((m) => m.name).join(', ') || 'nothing yet';
  const feelings = records.filter((r) => r.kind === 'feel' && !r.deleted).sort((a, b) => b.ts - a.ts).slice(0, 60)
    .map((f) => `${f.date} ${f.scope === 'meal' ? `after "${String(f.mealName).slice(0, 80)}"${f.minutesAfter != null ? ` (${f.minutesAfter} min later)` : ''}` : 'whole day'}: ${Object.entries(f.answers || {}).map(([k, v]) => `${k} ${v}`).join(', ')}${f.note ? ` — "${String(f.note).slice(0, 200)}"` : ''}`);
  const fasting = records.some((r) => r.id === `fast-${date}` && !r.deleted);
  return `Now: ${now}. Today is ${date}.${fasting ? ' The user marked today as fasting.' : ''}
How-I-feel check-ins, newest first: ${feelings.length ? `\n${feelings.join('\n')}` : 'none yet'}
Body weight: ${settings.profile.weightKg} kg. The user's units: ${settings.units}.
Daily targets: ${t.kcal} kcal, ${t.protein} g protein, ${t.carbs} g carbs, ${t.sugar} g sugar, ${t.fat} g fat.
Logged today: ${meals}. Totals: ${Math.round(day.total.kcal)} kcal, ${Math.round(day.total.protein)} g protein, ${Math.round(day.total.carbs)} g carbs, ${Math.round(day.total.sugar)} g sugar. Exercise burned: ${day.burned} kcal (${day.exercise.map((e) => e.name).join(', ') || 'none'}).
Earlier days (a day without food numbers was not fully logged):
${history(records, settings, date) || 'none yet'}
Age: ${settings.profile.age}. Last night's sleep: ${records.find((r) => r.id === `sleep-${date}` && !r.deleted)?.hours ?? 'not logged'} h.`;
}

export async function runChat({ apiKey, history, now, date, settings, records, emit, client }) {
  const anthropic = client || new Anthropic({ apiKey });
  const messages = toMessages(history);
  if (!messages.length || messages.at(-1).role !== 'user') throw new Error('Nothing to send.');

  const ctx = { emit, foods: new Map(), weightKg: settings.profile.weightKg };
  let webSearch = process.env.CLAUDE_WEB_SEARCH !== 'off';
  let schemaRetries = 0;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const stream = anthropic.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: EFFORT },
      cache_control: { type: 'ephemeral' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: dayContext({ now, date, settings, records }) },
      ],
      tools: webSearch ? [...TOOLS, { type: 'web_search_20260318', name: 'web_search', max_uses: 3, allowed_callers: ['direct'] }] : TOOLS,
      messages,
    });
    stream.on('text', (delta) => emit({ type: 'text', delta }));

    let message;
    try {
      message = await stream.finalMessage();
    } catch (err) {
      // Web search can be switched off for an organization; carry on without it.
      if (webSearch && err instanceof Anthropic.BadRequestError && /web.?search/i.test(err.message)) {
        webSearch = false;
        continue;
      }
      throw err;
    }

    if (message.stop_reason === 'refusal') throw new Error("Claude wouldn't answer that one. Try rewording it.");
    if (message.stop_reason === 'schema_enforcement_failed') {
      if (schemaRetries++ < 1) continue;
      throw new Error('Claude sent a garbled answer. Send it again.');
    }
    if (message.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: message.content });
      continue;
    }
    if (message.stop_reason === 'max_tokens') throw new Error('That was too much at once. Try logging it in two parts.');
    if (message.stop_reason !== 'tool_use') return;

    messages.push({ role: 'assistant', content: message.content });
    const calls = message.content.filter((b) => b.type === 'tool_use');
    const results = await Promise.all(
      calls.map(async (call) => {
        try {
          return { type: 'tool_result', tool_use_id: call.id, content: await runTool(call.name, call.input, ctx) };
        } catch (err) {
          return { type: 'tool_result', tool_use_id: call.id, content: err.message, is_error: true };
        }
      }),
    );
    messages.push({ role: 'user', content: results });
  }
  throw new Error('That took too many steps. Try again with a simpler description.');
}
