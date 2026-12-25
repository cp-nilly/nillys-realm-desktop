# Nilly's Realm for desktop

An optional window for playing [Nilly's Realm](https://nillysrealm.com) outside the browser.
It opens the live website, so it's the same game, accounts and servers, and the game is
always up to date. There is no game code here: [src/main.js](src/main.js) is all of it.

## What it adds to a browser tab

- Ctrl+W, Ctrl+T and Ctrl+N go to the game instead of closing it or opening a tab.
- No browser extensions, mouse gestures or other tabs in the way.
- On laptops with two graphics cards, it asks for the fast one.

F5 reloads the game, F11 is fullscreen and F12 opens the developer tools. It opens the way
you last closed it.

## Download

Get it only from [nillysrealm.com](https://nillysrealm.com) or this repository's
[releases](https://github.com/cp-nilly/nillys-realm-desktop/releases): a copy from anywhere
else could be made to steal your account.

| File | For |
| --- | --- |
| `NillysRealm-Setup.exe` | Windows. It isn't signed, so Windows warns about it: "More info", then "Run anyway". |
| `NillysRealm-Windows.zip` | Windows, without installing: unzip it all, then run `Nilly's Realm.exe`. It doesn't update itself. |
| `NillysRealm.AppImage` | Linux. Make it executable, then run it. |

The installer's copy and the AppImage look for a new version of the window when they start,
and put it in place when you quit. It uses its own login, separate from your browser's.

## Building it

Needs Node 22.12 or newer.

- `npm install`, then `npm start` runs it (`npm start -- --url=http://localhost:5173` for another server).
- `npm run dist` builds the downloads into `dist/`.

To release: raise the version (`npm version patch`) and push its tag. The
[workflow](.github/workflows/release.yml) builds that tag and drafts a release, which
players get once the draft is published.

## License

The code is under the [MIT license](LICENSE). The Nilly's Realm name and logo
(`src/icon.png`) are not included, and may not be used for other projects or modified
versions. The game itself isn't part of this repository, and this license doesn't cover it.
