// Makes the two files for Notepad++ in notepad++/ from data/scripts.json:
//   node tools/notepad++.js
const fs = require("fs"), path = require("path");
const data = require("../data/scripts.json");

const NAME = "Zomboid Scripting";
const folder = path.join(__dirname, "../notepad++");
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unique = (list) => [...new Set(list)];

// Notepad++ knows words, not places, so every word gets one color. The first group that has it wins
const types = unique([...data.scriptTypes.filter((t) => t !== "timedAction"), "module", "imports", "inputs", "outputs", "itemMapper", "overlayMapper", "component", "attachment", "part", "area", "passenger", "wheel", "table", "container", "Fluids",
    "Properties", "Poison", "Categories", "BlendWhiteList", "face", "layer"]);
const properties = unique(Object.values(data.blocks).flatMap((b) => b.properties));
const otherCase = (w) => (w[0] === w[0].toLowerCase() ? w[0].toUpperCase() : w[0].toLowerCase()) + w.slice(1);
const used = new Set();
const group = (words) => unique(words).filter((w) => !used.has(w) && used.add(w)).join(" ");
const keywords = [
    group([...types, "categories", "fluid", "-fluid", "+fluid"]),
    group(["tags", "flags", "mode:", "mapper:", "mappers"]), // before the properties, because of "Tags" and "tags"
    group([...properties, ...properties.map(otherCase)]),
    group(["base:"]),
    group([...data.inputFlags, ...data.outputFlags, "true", "false", "TRUE", "FALSE", "True", "False"]),
    group(data.skills.map((s) => s + ":")),
    group([...data.timedActions, ...data.recipeTags, ...data.recipeCategories]),
    group(["Base."]),
];
const PREFIX = [2, 4, 6, 8]; // groups that also color what follows, such as base:hammer and Carving:1

const list = (name, words = "") => `            <Keywords name="${name}">${xml(words)}</Keywords>`;
const empty = (names) => names.map((n) => list(n));
// Colors that can be read on a white and on a dark background; the background is the one of the theme
const style = (name, color, font = 0) => `            <WordsStyle name="${name}" fgColor="${color || "808080"}" bgColor="FFFFFF" colorStyle="${color ? 1 : 0}" fontName="" fontStyle="${font}" nesting="0" />`;
const BOLD = 1, ITALIC = 2, UNDERLINE = 4;

const delimiters = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
delimiters[0] += "//"; // not a comment in the game: shown as a mistake up to the end of the line
delimiters[2] += "((EOL))";

fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(path.join(folder, NAME + ".udl.xml"), `<NotepadPlus>
    <UserLang name="${NAME}" ext="" udlVersion="2.1">
        <Settings>
            <Global caseIgnored="no" allowFoldOfComments="yes" foldCompact="no" forcePureLC="0" decimalSeparator="0" />
            <Prefix ${keywords.map((_, i) => `Keywords${i + 1}="${PREFIX.includes(i + 1) ? "yes" : "no"}"`).join(" ")} />
        </Settings>
        <KeywordLists>
${[
    list("Comments", "00 01 02 03/* 04*/"),
    ...empty(["Numbers, prefix1", "Numbers, prefix2", "Numbers, extras1", "Numbers, extras2", "Numbers, suffix1", "Numbers, suffix2", "Numbers, range"]),
    list("Operators1", "= , ; [ ]"),
    list("Operators2"),
    list("Folders in code1, open", "{"), list("Folders in code1, middle"), list("Folders in code1, close", "}"),
    ...empty(["Folders in code2, open", "Folders in code2, middle", "Folders in code2, close", "Folders in comment, open", "Folders in comment, middle", "Folders in comment, close"]),
    ...keywords.map((words, i) => list("Keywords" + (i + 1), words)),
    list("Delimiters", delimiters.join(" ")),
].join("\n")}
        </KeywordLists>
        <Styles>
${[
    style("DEFAULT"),
    style("COMMENTS", "7A828E", ITALIC),
    style("LINE COMMENTS", "7A828E", ITALIC),
    style("NUMBERS", "C2702E"),
    style("KEYWORDS1", "A87D00", BOLD),
    style("KEYWORDS2", "D6455D", BOLD),
    style("KEYWORDS3", "C2702E"),
    style("KEYWORDS4", "1E8E9E", ITALIC),
    style("KEYWORDS5", "3B82D0"),
    style("KEYWORDS6", "5A9430", BOLD),
    style("KEYWORDS7", "A65FC9", ITALIC),
    style("KEYWORDS8", "4F8F7A"),
    style("OPERATORS"),
    style("FOLDER IN CODE1"),
    style("FOLDER IN CODE2"),
    style("FOLDER IN COMMENT"),
    style("DELIMITERS1", "F03A3A", UNDERLINE),
    ...[2, 3, 4, 5, 6, 7, 8].map((n) => style("DELIMITERS" + n)),
].join("\n")}
        </Styles>
    </UserLang>
</NotepadPlus>
`);

// Words can only hold letters, digits and _, so base:hammer and Base.Hammer are listed as "hammer" and "Hammer"
const bare = (words) => words.map((w) => w.replace(/^.*[:.]/, ""));
const suggestions = new Map();
for (const w of [...types, "tags", "flags", "mode", "mapper", "mappers", "categories", ...data.modes, ...data.skills, ...data.inputFlags, ...data.outputFlags, ...properties, ...data.timedActions,
    ...data.recipeTags, ...data.recipeCategories, ...data.fluids, ...data.displayCategories, ...bare([...data.items, ...data.itemTags, ...data.itemTypes, ...data.bodyLocations, ...data.ammoTypes])]) {
    if (/^\w{2,}$/.test(w) && !suggestions.has(w)) suggestions.set(w, w.toUpperCase());
}
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = [...suggestions].sort((a, b) => order(a[1], b[1]) || order(a[0], b[0])).map((x) => x[0]);
fs.writeFileSync(path.join(folder, NAME + ".xml"), `<?xml version="1.0" encoding="UTF-8" ?>
<NotepadPlus>
    <AutoComplete language="${NAME}">
        <Environment ignoreCase="yes" startFunc="(" stopFunc=")" paramSeparator="," terminal=";" additionalWordChar="" />
${sorted.map((w) => `        <KeyWord name="${w}" />`).join("\n")}
    </AutoComplete>
</NotepadPlus>
`);
console.log(`${sorted.length} suggestions; longest keyword list ${Math.max(...keywords.map((k) => k.length))} characters.`);
