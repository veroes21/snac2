# snac2

This repo holds our snac2 Docker image (`ghcr.io/veroes21/snac2`) and two
optional browser add-ons that give snac2 a Sharkey / Misskey look and feel:

- `snac-misskey.user.css` - a Stylus userstyle (CSS only).
- `snac-sharkey.user.js` - a Tampermonkey userscript. Its behaviour is
  written in **AiScript** (`snac-sharkey.aiscript`).

## Tampermonkey userscript (AiScript)

`snac-sharkey.user.js` works on `https://snac.veroes.eu/*`. It has the
AiScript interpreter and the AiScript script inside the file, so it needs
no CDN and no other downloads. Install `snac-misskey.user.css` too: the
theme button sets `data-snac-theme` on `<html>`, and the style reads it.

### Install

1. Install the Tampermonkey extension in your browser.
2. Open the Tampermonkey dashboard, go to the **Utilities** tab and choose
   **Import from URL** (or open the raw link below; Tampermonkey asks to
   install it).
3. Use this raw link:
   `https://raw.githubusercontent.com/veroes21/snac2/main/snac-sharkey.user.js`
4. Open `https://snac.veroes.eu`, log in, and reload the page.

### What it does

- Marks the active top-nav item for the current path.
- Turns like, unlike, boost, unboost, bookmark, unbookmark, follow and
  unfollow into small icon buttons with labels (aria-label and title). The
  real snac2 inputs stay in their forms, so the same form submit happens.
  The Reply summary gets an icon too and keeps its native open/close.
- Adds a theme button (follow system, light, dark). The choice is saved in
  local storage as `snac-ux-theme`, and the Stylus style reads it.
- Shows a live character count under the "New Post..." box and under reply
  and edit boxes.
- Sends like, boost, bookmark and follow in the background, so the scroll
  position stays. If the background send fails, it clicks the real input
  and does the normal submit.
- Double-click a post body to like or unlike it. Each post also gets a
  "Copy link" button that copies `/admin/p/<id>` (your actor name) to the
  clipboard.

The page keeps working if the script fails: every action is wrapped, and
errors only go to the browser console with the prefix `[snac-sharkey]`.

### Where to edit

- **Behaviour:** `snac-sharkey.aiscript`. This is plain AiScript and is
  commented. Page access goes through the small `Snac:` bridge (query,
  queryAll, click, text, setText, attr, setAttr, on, create, append, place,
  after, prev, closest, submit, observe, onReady, storageRead, storageWrite,
  path, url, pathOf, copy). The bridge is in
  `userscript/snac-sharkey.template.js`.
- **After editing:** run the GitHub Action **Build snac-sharkey userscript**
  (Actions tab, "Run workflow"), or run locally:

  ```sh
  npm install --no-save @syuilo/aiscript@1.3.0 esbuild@0.25.0
  node userscript/build-userscript.mjs
  ```

  The action builds `snac-sharkey.user.js` and commits it to `main`.
  Do not edit `snac-sharkey.user.js` by hand: it is generated.

The interpreter is `@syuilo/aiscript` 1.3.0 (MIT License, syuilo), bundled
inline with esbuild 0.25.0. Its license notice is at the top of the
embedded interpreter.

## Stylus userstyle

`snac-misskey.user.css` applies to `snac.veroes.eu`, `snac.go.altare.global`
and subdomains of `go.altare.global`. Install it in Stylus with **Import
from URL** and this raw link:
`https://raw.githubusercontent.com/veroes21/snac2/main/snac-misskey.user.css`

## Docker image

`Dockerfile` and `docker-entrypoint.sh` build `ghcr.io/veroes21/snac2`. The
entrypoint reads `TZ`, `SNAC_DOMAIN`, `SNAC_ADMIN_USER` and
`SNAC_ADMIN_PASSWORD`, and stores data in `/data`.
