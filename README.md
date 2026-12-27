# Bird Is the Word (working title)

A party word game for everyone's own phone. Two players each type a word, both are revealed, and they try to say the same thing next. Everyone else bets from the side.

## Play on home wifi

Needs [Node.js](https://nodejs.org) 18 or newer. Nothing to install.

    node server.js

Open the "on this computer" address, create the game, and have each player scan their code. Everyone must be on the same wifi.

## Put it online

Any host that keeps one Node process running works. Start command: `node server.js`. It listens on `PORT`.
Games are saved to `games.json` (or `DATA_FILE`) and deleted after 24 hours without activity. Run a single instance, because live games are held in memory. Serverless hosts won't work.

`render.yaml` sets this up on [Render](https://render.com)'s free plan. A free service sleeps after 15 quiet minutes, takes about a minute to wake, and forgets saved games when it does.

## Where things are

- `public/engine.js`: rules, scoring and the game's name (`NAME`)
- `server.js`: links, live updates, saving
- `public/home.html`, `home.css`, `home.js`: the front page at `/`. **Create game** goes to `/new`. Its text states the default rules, so update it if those change
- `public/ui.js`, `public/style.css`: screens
- The judge, moods and bird antics are in `public/ui.js` (`ANTICS`) and `public/style.css`
- `npm test`: rule tests

`public/qrcode.js` is qrcode-generator 1.4.4 by Kazuhiko Arase (MIT).
