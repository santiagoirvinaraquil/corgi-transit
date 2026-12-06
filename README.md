# 🐶 Corgi Transit (コーギー交通)

A retro Japanese-style pixel corgi Tamagotchi that doubles as a **Winnipeg Transit** web app, designed for iPhone (PWA — completely free, no App Store needed).

## ✨ What's inside

### 🥚 Your Corgi Tamagotchi (Home screen)
- **Cozy care (never dies):** Feed (`ごはん`), give earned treats (`おやつ`), play fetch (`あそぶ`), go for a walk (`さんぽ`), tap the LCD to pet it, and tuck it into bed (`🌙`).
- **Grows up over time:**
  - Lv 1: **こいぬ Puppy**
  - Lv 4: **わんこ Doggo**
  - Lv 10: **おしゃれ Stylish** (red bandana)
  - Lv 20: **えきちょう Station Master** (Japanese station-master cap + bandana!)
- **Transit-connected:** Your corgi watches your favourite stops and announces your next bus right in its speech bubble (with a tiny pixel bus driving across the LCD when your bus is 2 minutes away).
- **Ride check-ins:** Open **ちかく Nearby** when you're at a stop to **Check in** (`+2 🦴` treats & `+10 XP`). Check in again where you get off for a **Ride Complete** bonus (`+5 🦴` & `+25 XP`)!

### 🚌 Winnipeg Transit Features
- **Live arrivals for favourite stops** (auto-refreshes every 30s, shows early/late/on-time tags, bike rack 🚲, Wi-Fi 📶).
- **Favourite destinations** (e.g. `🏠 Home`, `🎓 U of M`) — tap any chip on the home screen for instant A-to-B routing from your current location.
- **Nearby stops via GPS** with walking distance and stop check-in.
- **Trip planner (A → B)** with Leave now / Depart at / Arrive by and expandable step-by-step directions.
- **Stop search** by 5-digit stop number or street name.
- **Interactive route map** showing nearby stops and live bus tracking. *(Note: Winnipeg Transit's public API does not publish raw bus GPS coordinates, so tracked buses are estimated along their route using live per-stop arrival predictions, updated every 20 seconds.)*
- **Service alerts & detours** plus Emergency Service Plan banners.
- **Works in Demo Mode right away** with pretend Winnipeg buses until you paste your free API key.

---

## 🔑 Step 1: Get your free Winnipeg Transit API key

1. Go to [api.winnipegtransit.com/home/users/new](https://api.winnipegtransit.com/home/users/new) and sign up for a free account.
2. Confirm your email and sign in.
3. Copy your **API Key** from your account page.
   - Your key is stored **only on your iPhone** (in `localStorage`) — never committed to GitHub!

---

## 🌐 Step 2: Host it for free on GitHub Pages

You don't even need Git installed — you can upload straight in your browser:

1. Sign in (or create a free account) at [github.com](https://github.com).
2. Click **+** (top right) → **New repository**.
3. Name it something like `corgi-transit`, leave it **Public**, and click **Create repository**.
4. Click **"uploading an existing file"** on the empty repo page.
5. Drag and drop the contents of this folder into GitHub:
   - `index.html`, `manifest.webmanifest`, `sw.js`, `README.md`
   - `css/` folder
   - `js/` folder
   - `icons/` folder
   *(You don't need to upload `tools/`.)*
6. Click **Commit changes**.
7. Go to your repo's **Settings** tab → **Pages** (left sidebar).
8. Under **Build and deployment → Source**, pick **Deploy from a branch**, select **`main`** and **`/ (root)`**, then click **Save**.
9. Wait ~1–2 minutes and refresh the Pages settings screen. GitHub will show your live HTTPS link:
   `https://<your-username>.github.io/corgi-transit/`

*(Why HTTPS matters: iOS Safari requires HTTPS for GPS location and "Add to Home Screen" offline caching, and GitHub Pages gives you HTTPS automatically for free.)*

---

## 📱 Step 3: Install on your iPhone

1. Open your GitHub Pages link in **Safari** on your iPhone (must be Safari, not Chrome).
2. Tap the **Share** button (`⬆️` at the bottom).
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. Open **Corgi Bus** from your Home Screen — it launches full-screen like a native app!
5. Tap **⚙️ Settings** (top right), paste your Winnipeg Transit API key, tap **Test key**, and tap **Save**.
6. Go to **ちかく Nearby** or **けいろ › Find a stop** to star (`☆ Save`) your regular bus stops, and tap **＋ Add place** on Home to add places like `🏠 Home` and `🎓 U of M`.

---

## 💻 Preview on your computer right now

If you want to try it locally in Demo Mode before uploading to GitHub, run this in PowerShell inside this folder:

```powershell
npx --yes serve .
```

Then open the `http://localhost:...` link it prints in your browser.

---

*Transit data © Winnipeg Transit Open Data Web Service (v4). Map tiles © OpenStreetMap & CARTO. Not an official Winnipeg Transit app.*
