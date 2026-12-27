# Changelog

## Unreleased

- Added highlighting and word suggestions for Notepad++.

## 0.3.0

- Added auto-completion, with word lists from build 42.23.
- Error checking now follows the game's parser. Before, `inputs` and `outputs` were only checked when `{` stood on the same line, and flags in `outputs` were reported as errors.
- `//` is no longer treated as a comment, because the game reads it as text. Toggling a comment now writes `/* */`.
- Comments are highlighted.
- Only `.txt` files in `media/scripts` are opened as scripts, instead of every `.txt` file.
- Files that are already open are checked at once, and reports disappear when a file is closed.
- The publisher name is now `KuroNeko87`, because the packaging tool no longer accepts the old one. Uninstall an older version first.
