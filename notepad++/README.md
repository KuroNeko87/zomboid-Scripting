# Zomboid Scripting for Notepad++

Highlighting, folding and word suggestions for Project Zomboid scripts, with the words of build 42.23.

## Installation

1. In Notepad++, open **Language > User Defined Language > Define your language...**, click **Import...** and choose `Zomboid Scripting.udl.xml`.
2. For the suggestions, copy `Zomboid Scripting.xml` to the folder `autoCompletion` where Notepad++ is installed, usually `C:\Program Files\Notepad++\autoCompletion`. Windows asks for permission. Keep the file name.
3. Restart Notepad++.

## Usage

Open a script and choose **Language > Zomboid Scripting**. Notepad++ cannot recognize scripts by their folder, so ordinary `.txt` files stay as they are.

- Suggestions appear while you type. `Tab` or `Enter` accepts one, and `Ctrl+Space` opens the list.
- Type `base:` or `Base.` first, then the name. For tags choose the name in lower case.
- `Ctrl+Q` turns a line into a comment with `/* */`.
- `//` is shown in red, because the game does not know it as a comment.

## Limits

- Mistakes are not checked. Use the Visual Studio Code extension for that.
- Every word is suggested everywhere, and a word has the same color in every place.
