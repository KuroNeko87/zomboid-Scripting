<p align="center"><img src="images/icon.png" width="128" alt="Zomboid Scripting"></p>

<h1 align="center">Zomboid Scripting</h1>

<p align="center">Project Zomboid scripts in Visual Studio Code: colors, error checking and auto-completion for Build 42.</p>

The game rarely tells you what is wrong with a script. A forgotten comma makes a property disappear without a message, and a forgotten brace freezes the game while it loads. This extension shows such mistakes while you type.

![A recipe with four mistakes and the list of what is wrong](images/errors.png)

## Features

### Error checking

The checks follow the game's own parser and were compared with it on build 42.23.

| Mistake | What the game does |
|---|---|
| Missing comma between two lines | Reads both lines as one value |
| Missing comma on the last line of a block | Ignores that line |
| Missing `}` | Freezes while loading |
| `}}` without a space or new line between | Skips the second brace, so the next block is lost |
| `// a note` | Reads it as part of the script. Only `/* */` is a comment |
| Unknown flag in `flags[...]` | Does not create the recipe |
| Unknown `craftRecipe` property or script type | Ignores it |
| Item with `Type` but no `ItemType` | Causes an error when the item is created |

### Auto-completion

Suggestions depend on where you type: item tags inside `tags[...]`, flags inside `flags[...]`, skills after `SkillRequired =`, and so on. The lists hold the words of build 42.23, including more than 5,000 items and 460 item tags. Press `Ctrl+Space` to open them.

![Suggestions for item tags](images/suggestions.png)

### Highlighting

Words are colored by their place, so the same word can be an item tag, a recipe tag or a skill. The **Zomboid Scripting Theme** is made for it, and other themes work too.

## Installation

1. Download the `.vsix` file from the [releases](https://github.com/KuroNeko87/zomboid-scripting/releases).
2. In Visual Studio Code, open **Extensions** (`Ctrl+Shift+X`), click **...** and choose **Install from VSIX**.
3. Optional: press `Ctrl+K Ctrl+T` and choose **Zomboid Scripting Theme**.

If you have version 0.2 or older, uninstall it first.

## Notepad++

There is a smaller version for Notepad++ in the folder [notepad++](https://github.com/KuroNeko87/zomboid-scripting/tree/main/notepad%2B%2B). It has highlighting, folding and word suggestions, but no error checking.

## Usage

Open a mod folder. Every `.txt` file inside `media/scripts` is recognized as a script. For a script somewhere else, click **Plain Text** in the status bar and choose **Zomboid Scripting**.

`Ctrl+Shift+M` lists all problems of the open scripts.

### Settings

| Setting | Meaning |
|---|---|
| `zomboidScripting.customItemTags` | Item tags of your mods to suggest, such as `mymod:grinder` |
| `zomboidScripting.customRecipeTags` | Recipe tags of your mods to suggest, such as `MyWorkbench` |

## Limits

- Items and `craftRecipe` are checked most closely. Other script types are checked for commas, braces and comments.
- An item, model or sound that does not exist is not reported.
- Only the game's items are suggested, not those of mods.

## Contributing

Bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Credits

Made by KuroNeko87, with a contribution by [nubowski](https://github.com/nubowski). Some of the code was written with Claude AI.

This is a fan project. It is not made or endorsed by The Indie Stone, the developers of Project Zomboid.

## License

[MIT](LICENSE)
