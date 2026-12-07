# Grand Theft Office — Corporate Chaos (`gta office`)

A 3D GTA-inspired corporate sandbox game built with **Three.js + `cannon-es` + Vite + TypeScript**, where **your real managers are the playable main characters**.

## Quick Start

```powershell
cd "d:\hemanth bv\gta office"
npm install
npm run dev
```

Open `http://localhost:5173` in your browser!

## How to Put Your Real Managers in the Game

1. **In-Game Manager Roster Studio (No Code Needed)**
   - Click **🎭 Customize Managers & Photos** on the Title Screen (or press `P` anytime in-game).
   - Rename any of the 4 managers, edit their job titles, suit/tie colors, Ultimate Move name, and spoken catchphrases.
   - Drag-and-drop or upload a real headshot photo — it maps directly onto their **3D head**, **GTA Character Wheel**, and **Dialogue Subtitles**!
   - Click **⬇ Export JSON** to share a pre-made roster file (`gta-office-managers.json`) with coworkers, or **⬆ Import JSON** to load one.

2. **Code Defaults (For Deploying a Pre-Customized Link for the Whole Office)**
   - Edit `DEFAULT_MANAGERS` inside `src/config/managers.ts`, then run `npm run build` and deploy the `dist/` folder to Netlify, Vercel, or any static host.

## Controls

| Key | Action |
| --- | --- |
| `WASD` / `Arrow Keys` | Walk / Run / Steer Vehicle |
| `Shift` | Sprint |
| `Left Click` | Fire Red Stapler Blaster / Paper Bomb / Executive Shove |
| `Q` / `E` / `Mouse Wheel` | Cycle Office Weapon |
| `Space` | Activate Manager Ultimate (or Handbrake Drift in Vehicles) |
| `F` | Hijack / Exit Executive Rolling Chair, Mail Cart, or Parking Lot Car |
| `1` – `4` or `Tab` | **GTA V Sky-Zoom Switch** between the 4 Managers |
| `R` | Speak Catchphrase (on foot) / Honk Horn (in vehicle) |
| `P` | Open Manager Roster Studio |
