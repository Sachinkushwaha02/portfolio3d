# Sachin — 3D Portfolio (Pico the travel-partner bot)

A Three.js canyon. Each page is a ledge: **Pico** climbs down a ladder, explains the page, and when you
change page he climbs back up and crosses an old rope-and-bamboo bridge to the next one.

## Run it

```bash
cd portfolio3d
cp .env.example .env        # then put your Anthropic API key inside
node server.js              # Node 18+, no npm install needed
# open http://localhost:3000
```

Without an API key the chat still works in "offline mode" (keyword answers).
(Don't open index.html by double-click — browsers block ES modules on file://. Use the server.)

## Edit your content

`public/js/content.js` — name, links, pages text, projects, and what the AI bot knows (`knowledge`).

## Controls

- Top menu, or ← → keys, to travel between pages
- Hold **Space** (or the ⏩ button) to speed up walking
- 💬 Ask Pico — real AI chat

## Deploy (free) on Vercel

1. Push the folder to GitHub.
2. Import the repo on vercel.com, set **Output Directory** to `public`.
3. Add environment variable `ANTHROPIC_API_KEY`.
4. `api/chat.js` becomes the chat endpoint automatically. The key never reaches the browser.

## Next upgrades (using GitHub resources)

- **Better character**: replace the primitive robot with the `RobotExpressive.glb` model from the three.js repo
  (`examples/models/gltf/RobotExpressive`) — it has Idle / Walking / Wave animations. Load it with `GLTFLoader`
  and swap it in for the `hero` group in `public/js/main.js`.
- **Sound**: add footsteps / rope creak with `THREE.Audio`.
- **Post-processing**: bloom for the lanterns (`UnrealBloomPass` from three/examples).
- **Real voice**: use the browser Web Speech API so Pico speaks his lines.
