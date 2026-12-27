# FoundryOS

A tycoon game about running an independent hardware and operating-system company. Design parts, write the OS, assemble phones, tablets, watches, laptops and PCs, arrange the shop, and sell to the people who walk in.

It is a Progressive Web App: it runs in any modern browser, installs to the iPhone Home Screen, and works offline after the first load. Everything is saved in the browser. There is no server.

Built with React, Vite, TypeScript, Tailwind CSS and Lucide icons. The shop is drawn on a canvas.

## Run it

You need Node 22 or newer.

```
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server at http://localhost:5173 |
| `npm test` | Engine, simulation and save-file tests |
| `npm run typecheck` | Strict TypeScript check |
| `npm run build` | Type check, then production build in `dist/` |
| `npm run preview` | Serve the production build, including the service worker |

The service worker only runs in the production build, so test offline play with `npm run build` and `npm run preview`.

## Deploy to GitHub Pages

1. Create an empty repository at https://github.com/new. Do not add a README, licence or `.gitignore`. On a free GitHub plan it must be public for Pages to work.
2. In this folder, replace `YOUR-NAME` and run:

   ```
   git init -b main
   git add .
   git commit -m "FoundryOS"
   git remote add origin https://github.com/YOUR-NAME/foundryos.git
   git push -u origin main
   ```

3. On GitHub, open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open **Actions**, choose **Deploy to GitHub Pages**, and select **Run workflow**. The first push usually fails to deploy because Pages was not switched on yet.

The game is then at `https://YOUR-NAME.github.io/foundryos/`. Every later push to `main` tests, builds and deploys it.

With the GitHub CLI, steps 1 to 4 become:

```
git init -b main
git add .
git commit -m "FoundryOS"
gh repo create foundryos --public --source=. --remote=origin
gh api -X POST "repos/{owner}/{repo}/pages" -f build_type=workflow
git push -u origin main
```

### Why assets do not 404

GitHub Pages serves a project from `/repo-name/`, so any URL starting with `/` breaks. This project avoids that in four places:

- `vite.config.ts` sets `base: './'`, so the page loads its scripts, styles and fonts by relative path.
- `public/manifest.json` uses `./` for `start_url`, `scope` and every icon.
- The service worker is registered relative to the page and caches relative URLs.
- Screens use hash links such as `#/store`, so refreshing never asks the server for a page that does not exist.

You can rename the repository or move to a custom domain without changing anything. If you need absolute URLs, set `BASE_PATH`, for example `BASE_PATH=/foundryos/ npm run build`.

## Install on iPhone

Open the site in Safari, tap **Share**, then **Add to Home Screen**. The installed app keeps its own save, separate from Safari. To carry a game over, use **Settings > Export backup** in Safari and **Import backup** in the app.

## Project structure

```
foundryos/
├─ .github/workflows/deploy.yml   Test, build and publish on every push to main
├─ index.html                     Viewport, iOS meta tags, theme set before first paint
├─ package.json, package-lock.json
├─ tsconfig.json                  Strict mode, plus noUncheckedIndexedAccess
├─ vite.config.ts                 Relative base path, service worker file list
├─ vitest.config.ts
├─ public/
│  ├─ manifest.json
│  ├─ sw.js                       Offline cache, versioned by content hash
│  └─ icons/                      SVG, 32, 192, 512, maskable 512, Apple touch icon
├─ src/
│  ├─ main.tsx, App.tsx
│  ├─ engine/                     Pure rules. No React, no browser APIs
│  │  ├─ types.ts                 Every shared type
│  │  ├─ categories.ts            Five device classes: slots, power and cooling limits
│  │  ├─ catalog.ts               Stock parts, four tiers for every slot
│  │  ├─ parts.ts                 Custom parts: calculateCustomPart
│  │  ├─ os.ts                    OS features, runOsQa, checkOsCompatibility
│  │  ├─ devices.ts               calculateDeviceStats, validateDevice, runBootTest, suggestPrice
│  │  ├─ npc.ts                   Personas, calculateNpcWillingness, reviews
│  │  ├─ storefront.ts            Furniture, placement rules, calculateStoreAppeal
│  │  ├─ economy.ts               Levels, batches, loan, daily costs, reputation
│  │  ├─ starter.ts               Starter kit and one-tap blueprints
│  │  ├─ advice.ts                "What to do next" on the dashboard
│  │  └─ money.ts, math.ts, index.ts
│  ├─ store/                      State and saving
│  │  ├─ actions.ts               Every change to the game. Returns a new state or a reason
│  │  ├─ persistence.ts           Save versions, migrations, repair, import
│  │  ├─ gameStore.ts             Live state, autosave, export
│  │  └─ bench.ts, createStore.ts, initialState.ts, uiStore.ts
│  ├─ sim/                        The live shop
│  │  ├─ StoreSimulation.ts       Shoppers: walk, browse, react, queue, buy
│  │  ├─ renderer.ts              Isometric canvas drawing
│  │  └─ loop.ts                  One animation loop for both
│  ├─ components/                 Shared interface pieces
│  │  ├─ shell.tsx                Status bar, desktop rail, mobile tabs, drawer
│  │  ├─ ui.tsx, WizardFrame.tsx, BuildUnits.tsx, RevenueChart.tsx, Stars.tsx
│  │  └─ art.tsx, StoreCanvas.tsx
│  ├─ views/                      One file per screen
│  │  ├─ WelcomeView, CompanyView, PartsView, PartWizard, OsView
│  │  └─ BenchView, PortfoliosView, StoreView, ReviewsView, LedgerView, SettingsView
│  ├─ lib/                        cx, hooks, platform, pwa
│  └─ styles/index.css            Colour tokens, light and dark, safe areas
└─ tests/
   ├─ engine.test.ts              Formulas, catalog balance, validation
   └─ game.test.ts                Whole game loop, guardrails, migrations
```

## How it fits together

- **Rules live in `src/engine/`.** Balance changes happen there and nowhere else. All money is stored in US dollars and converted for display at fixed in-game rates.
- **Changes go through `src/store/actions.ts`.** An action takes the state and returns either a new state or the reason it was refused, and the interface shows that reason as written. An impossible device cannot be saved by any route.
- **Saves are versioned.** To change the save format, raise `SCHEMA_VERSION` in `initialState.ts` and add one step to the migrations in `persistence.ts`. A save that cannot be read is copied to `foundryos.save.unreadable` before a new game starts.
- **One in-game day is two real minutes** at normal speed. Time stops while you rearrange the shop, and while the tab is in the background.

## Smoke test

Start a company with the starter kit, then:

1. **Part guide.** Bench > Phone, tap **Fill with: Daily phone**, then SoC > Design your own. Go through the five steps and save. The part appears in the slot you started from.
2. **OS build and flash.** Workshop > Operating systems > Build an OS. Compile, publish, then pick it on the bench. The boot test shows boot time, thermal score and experience.
3. **Portfolio.** Name the device, choose a portfolio, tap Suggest for a price, and release it with 5 units. Portfolios opens on the line you chose.
4. **Display.** Store > On display. Choose the device for an empty stand. Its price tag appears in the room.
5. **Sale and reload.** Run at 2x until someone buys it. Cash, stock, the ledger and reviews change. Reload the page: everything is still there.
