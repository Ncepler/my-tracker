# My tracker

A phone-first calorie and exercise tracker. Snap or upload a photo of your food, say what the camera can't see, check the amounts, tap **Log it**.

## Put it online (about 10 minutes, all free except Claude)

1. **Vercel**: Add New → Project → import this repository. Leave the build settings as they are.
2. **Storage**: in the project, Storage → Create → Blob → choose **Private** → connect it to the project.
3. **Environment variables** (Settings → Environment Variables):

   | Name | Value |
   |---|---|
   | `APP_PASSCODE` | The number code you tap in to unlock. Exactly 6 digits. 10 wrong tries locks that phone out for 15 minutes. |
   | `ANTHROPIC_API_KEY` | Your Claude key from platform.claude.com. |
   | `CRON_SECRET` | Any long random text. Needed for the reminders. |

4. **Redeploy** (Deployments → ⋯ → Redeploy) so the variables take effect.

## Put it on your phone

1. Open the Vercel address in **Safari** (iPhone) or **Chrome** (Android).
2. iPhone: Share → **Add to Home Screen**. Android: menu → **Install app**.
3. Open it **from the home screen**, then tap in your code. (iPhone keeps the installed app's data separate from Safari, so set it up there.)
4. Settings → **Daily targets** holds your calorie and macro numbers.
5. Settings → Notifications → **Make one** → copy it → in the ntfy app tap **+** and subscribe to that exact name → **Send a test**.

The ntfy topic works like a password: anyone who knows the name can read your notifications. Use the random one.

## Using it

- **+ → Snap my food** or **From library**. Add up to 5 angles of the same food (**+ angle**, or select several in your library). If the plate is on a kitchen scale, type the number in "On a scale?" (zero the scale with the empty plate first).
- **Icons, not photos**: each meal gets one of 60 animated food drawings. Your photos stay on the phone and are never saved to storage.
- **Meals with several items**: + → **Meal, item by item** (or Snap my food). One card per item: tap it, take or upload up to 8 photos (ingredient lists and labels count), tap **X**, then swipe the card right for the next item. **Analyze** sends the whole meal.
- **While cooking**: + → **Scale calculator**. Pick a food, type a weight to get calories, or type calories to get the weight. Or just ask Chat.
- **Talk**: tap the mic in Chat or on a meal item, speak, tap again. With `GROQ_API_KEY` set in Vercel (free key from console.groq.com) it uses Whisper. Without one it tries the browser's recognition, which is unreliable in iPhone home screen apps; the keyboard's mic always works.
- **Chat**: "plus a spoonful of peanut butter", "ran 5K", "lifted for 40 minutes".
- **+ → Scan barcode**: barcodes and product QR codes.
- **Servings**: under each day, foods with a label serving show how many servings you had, how many more fit, and a red-to-green meter.
- **Snap my food → Eating**: take photos, add notes, then **Upload now** or **Upload later**. Waiting ones sit on Today and don't count until uploaded.
- **Snap my food → Cooking**: add ingredients with photos and notes, ask questions while you cook, save the recipe, and log only the servings you ate.
- **Health → Patterns**: what has tended to go with what (food, timing, sleep, exercise against weight, sleep, energy), after 8 days. Meals and weigh-ins carry a time you can change.
- **Workouts**: Exercise → Start a workout. Sets, reps and weight on a number pad, what you did last time, a rest timer, routines. Finished pushup sets count toward the day's 100. Tap the set number to remove a set.
- **Liftoff screenshots**: Exercise → Upload Liftoff screenshots. Claude reads the sets, you check them and tap Finish. The screenshots aren't stored.
- **Recovery food**: after you log exercise, Today and Health suggest what to eat, each marked with how strong the evidence is.
- **Sleep button** (on Today): tap going to bed and again on waking. Sleep counts from 10 minutes after the first tap to 5 minutes before the second. Tap again within 8 seconds to undo. The links `/#bed` and `/#wake` do the same taps, which is what the Home Screen widget uses.
- **Pushups** (on Today): 100 a day, logged set by set, with a graph of each day's best set. With notifications on, ntfy warns you at 11:30pm if you aren't done.
- **Weight graph**: every weigh-in at its date and time, over 2 weeks, 30 days, 90 days or all time.
- **Sleep and water**: from +, Today, or by telling the chat.
- **Health**: a score from the last 7 days, what's helping, what's hurting, and where your sugar and protein come from. It isn't a medical check. Settings is the gear on Today.
- **Calendar**: calories, protein, carbs or sugar on every day.

## Cost

Hosting and food data are free. Claude is paid per use: expect roughly a few cents per photo with the default `claude-opus-5-6`. Set `CLAUDE_MODEL=claude-sonnet-5-6` to halve it.

## Food data

- USDA FoodData Central (public domain): everyday foods and the full Branded list, built into the app.
- Open Food Facts (ODbL): products the USDA list doesn't have.

To refresh the data, download the JSON and Branded CSV files from fdc.nal.usda.gov and run `scripts/build-foods.py` and `scripts/build-branded.py`.

## Not built yet

**Strava.** Its API now needs a paid Strava subscription and doesn't allow its data to be used with AI. For now, tell Chat what you did.

## Development

```bash
npm install
npm test
npm run dev
```

## To-do list from Claude

Settings → To-do list from Claude → Copy connector link, then add it in Claude as a custom connector (in Claude Code: `claude mcp add --transport http todo "<link>"`). The link reaches only the to-do list. Changing `APP_PASSCODE` makes a new link and kills the old one.
