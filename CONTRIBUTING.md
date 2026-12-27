# Contributing

## Reporting a bug

Open an [issue](https://github.com/KuroNeko87/zomboid-scripting/issues) with a short script that shows the problem, what the extension says, and what the game does. Please include the game build.

A report on a script that works in the game is a bug too.

## Working on the code

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm test
npm run package
```

To try a change, install the new `.vsix` file, or open the folder in Visual Studio Code and press `F5`.

| File | Content |
|---|---|
| `src/parser.js` | Reads a script like the game does |
| `src/checks.js` | Finds mistakes |
| `src/completion.js` | Suggestions |
| `src/extension.js` | Connects these with Visual Studio Code |
| `syntaxes/` | Highlighting |
| `notepad++/` | Files for Notepad++. Made by `tools/notepad++.js`; do not edit by hand |
| `data/scripts.json` | Words of the game. Made by the script below; do not edit by hand |

## After a game update

This needs the installed game and Python 3:

```
python tools/schema.py "<ProjectZomboid>/projectzomboid.jar" 42.23.0 schema.json
node tools/update-data.js "<ProjectZomboid>/media/scripts" schema.json
node tools/notepad++.js
npm test
```
