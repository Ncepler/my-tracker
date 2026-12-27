// Reads screenshots of a workout app into sets and reps.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-6';
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

const SCHEMA = obj({
  title: nullable({ type: 'string' }),
  date: nullable({ type: 'string', description: 'YYYY-MM-DD, only if a date is shown' }),
  duration_minutes: nullable({ type: 'number' }),
  bodyweight: nullable({ type: 'number' }),
  exercises: { type: 'array', items: obj({ name: { type: 'string' }, sets: { type: 'array', items: obj({ weight: { type: 'number', description: '0 for bodyweight' }, reps: { type: 'integer' } }) } }) },
});

export async function readWorkout({ apiKey, images, today, unit, client }) {
  const anthropic = client || new Anthropic({ apiKey });
  const content = images.map((url) => {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(url));
    if (!match) throw new Error('That file is not a picture.');
    return { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } };
  });
  content.push({ type: 'text', text: `These are screenshots of one workout from a lifting app such as Liftoff, possibly overlapping. List each exercise once, in order, with every set that was done. Read only what is shown: do not invent sets or fill in numbers you cannot see. The PREV column is an earlier workout, so ignore it. If the app marks sets as done with a check, leave out unchecked ones when other sets are checked. Weights are in ${unit === 'kg' ? 'kg' : 'lbs'}. Today is ${today}. If these are not workout screenshots, return an empty exercises list.` });

  const message = await anthropic.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  }).finalMessage();

  if (message.stop_reason !== 'end_turn') throw new Error('Couldn’t read those screenshots. Try again.');
  const workout = JSON.parse(message.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  workout.exercises = workout.exercises.filter((e) => e.name.trim() && e.sets.some((s) => s.reps > 0)).map((e) => ({ name: e.name.trim().slice(0, 60), sets: e.sets.filter((s) => s.reps > 0) }));
  if (!workout.exercises.length) throw new Error('No sets found. Screenshot the screen that lists your sets.');
  return workout;
}
