# Silver City Drive 🏙️🚗

An **original** top-down open-world driving mini-game built with plain
HTML, CSS and JavaScript (Canvas). No libraries, no images, no external
assets — every road, building, car and coin is drawn with code.

> Not affiliated with any existing game franchise. All names, art and
> gameplay here are original.

## How to play

Open `index.html` in a browser (or serve the folder, see below), then
press **Start driving**.

| Control | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Space` | Handbrake |
| `N` | Day / night toggle |
| `P` or `Esc` | Pause |
| `R` | Restart |
| On-screen buttons | Touch driving on mobile |

### Gameplay

- **City:** a 2400×1800 world of grid roads, buildings and trees; the
  camera follows your silver car.
- **Coins:** grab gold coins for +25 points; they respawn around the city.
- **Delivery missions:** follow the yellow arrow to pick up a package 📦,
  then deliver it to the green marker 🏁 for bonus points (reward grows
  with each delivery).
- **Traffic:** NPC cars drive the roads. Hitting them damages your car
  and raises your **wanted level** ⭐.
- **Police chase:** one police car per wanted star, with flashing lights.
  More stars = faster police. If they pin you while stopped, you get
  busted. Drive clean for a while and stars decay.
- **HUD:** score, coins, speed (km/h), car health, wanted stars, mission
  bar, and a **minimap** (you = white dot, police = red, mission = gold/green).
- **Day/night:** toggle for lit windows, headlights and a darker city.
- **Game over** when your car is wrecked or you are busted — then restart.

## Run locally

```bash
cd silver-city-drive
python3 -m http.server 8000
# open http://localhost:8000
```

Or just double-click `index.html` — it works from the file system too.

## Files

- `index.html` — page, HUD, overlay, touch controls
- `styles.css` — layout and styling (mobile-first)
- `app.js` — the whole game, with beginner-friendly comments:
  city generation, driving physics, traffic AI, police chase,
  missions, collisions, camera, minimap, day/night rendering

## Ideas to extend (good practice projects)

1. Sound effects with the Web Audio API (engine hum, coin chime, siren).
2. A timer on delivery missions for bonus points.
3. Different car colours / garage upgrades bought with coins.
4. Save best score in `localStorage`.
5. Pedestrians, traffic lights, or a second city layout.
