# Zombie Run!

A three-lane 3D endless runner built with JavaScript and Three.js. Play as a zombie escaping a moonlit garden. Jump over rolling potatoes, slide under leaping squash, and dodge ice peas while collecting brains.

[Play the browser demo](https://raw.githack.com/Shahzod1602/zombie-run/main/index.html) · Choose **Open the page** on the raw.githack.com notice. Allow a few seconds for the first load.

![Zombie Run character and map selection](docs/menu.jpg)

![The moonlit garden with its greenhouse and cottage](docs/gameplay.jpg)

![Day Garden with a grassy course and flowering planters](docs/day-garden.jpg)

## Run locally

Clone the repository and start a static web server from the project folder.

```sh
git clone https://github.com/Shahzod1602/zombie-run.git
cd zombie-run
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000/) in a browser. The game loads ES modules and 3D models over HTTP. Three.js is included, so there is no build or package installation step.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Switch lanes | ← / → or A / D | Swipe left or right |
| Jump | ↑, W or Space | Swipe up |
| Slide or drop faster | ↓ or S | Swipe down |
| Pause or resume | P or Esc | Tap Pause or Resume |

**Moonlit Mischief** is the original soundtrack. It loops during a run. The **Sound** button controls the music and sound effects.

## Telegram Mini App

Open [Zombie Run in Telegram](https://t.me/ZombieRunArcadeBot?startapp). Swipe left or right to change lanes, up to jump and down to slide. Telegram’s Back button opens the pause screen during a run. Progress is saved in the current device’s browser or Telegram WebView.

The bot serves the [hosted game](https://zombie-run-arcade.vikatoday1.chatgpt.site/) as a static site. Deploy the updated HTML, CSS, JavaScript, `assets/` and `vendor/` to that site to publish future game changes. The Mini App URL is configured in [BotFather](https://t.me/BotFather). The client uses the [official Telegram Mini Apps SDK](https://core.telegram.org/bots/webapps#initializing-mini-apps).

## How to play

- Jump over spikes and rolling potatoes. Switch lanes for giant potatoes and cacti.
- Slide under hanging vines and jumping squash.
- Jump over peas, then move out of the plant’s lane. Ice peas slow you down for two seconds.
- Follow trails of brains to unlock new shirt colors at 150, 400 and 900 total brains.

Use the arrows beside the map name to preview a course before starting. You can run through Night Garden, Day Garden, Snow City, Desert Dash, Ghost Yard and Lava Ridge. The two gardens share a cottage and greenhouse. Day Garden has a sunny lawn and flowering planters, while Night Garden has moonlight, lanterns and fireflies.

Collect gold coins on the road. Your wallet updates when the run ends. In the **Shop**, spend coins on Mint, Bubblegum and Ice outfits. Collect brains to unlock more shirt colors.

Choose **Grin**, **Athlete** or **Football** from the menu.

The game adjusts the pace based on recent runs and gives tips after each attempt. Progress and preferences stay in your browser’s local storage.

## Leaderboard

The Telegram Mini App sends your best distance to the online board automatically. The board shows the top 20 players and their best courses. Open **Leaderboard** to see your rank and change your public nickname. Players start with a generated nickname.

The [score service](server/scores.mjs) verifies Telegram’s signed identity, then stores the best score, its course, and the nickname. Public results omit Telegram profile data. The game client reports distances. Web players can view the board and open Telegram to enter it.

## Project files

- [index.html](index.html), [arcade.css](arcade.css) and [game3d.js](game3d.js) handle the English interface, controls, obstacles and scoring.
- [render3d.js](render3d.js), [plants.js](plants.js) and [runner.js](runner.js) render the garden and animate the models.
- [worlds.js](worlds.js) defines course scenery. [leaderboard.js](leaderboard.js) reads public scores.
- [assets](assets/) contains optimized GLB models and images.
- [2d.html](2d.html) and [game.js](game.js) provide the original Uzbek 2D fallback when WebGL is unavailable.
- [vendor](vendor/) contains Three.js r187 and its utilities under the [MIT license](vendor/LICENSE).
