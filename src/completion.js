const { parse } = require("./parser");

const BOOLEANS = ["true", "false"];

/** Suggestions at a position: { start, items: [{ label, kind, insert, detail }] }. `start` is where the typed word begins. */
function complete(source, offset, data, extra = {}) {
    const { current, statement } = parse(source, offset);
    if (/\/\*(?!.*\*\/)[^\n]*$/.test(source.slice(source.lastIndexOf("\n", offset - 1) + 1, offset))) return { start: offset, items: [] };
    const type = current.type.toLowerCase(), parent = current.parent ? current.parent.type.toLowerCase() : "";
    const word = /[\w.:-]*$/.exec(statement)[0];
    const start = offset - word.length;
    const before = statement.slice(0, statement.length - word.length);
    const list = (words, kind, more) => words.map((label) => ({ label, kind, ...more }));
    const result = (items) => ({ start, items });

    if (!current.parent) return result(/\S/.test(before) ? [] : [{ label: "module", kind: "block", insert: "module ${1:Base}\n{\n\t$0\n}" }]);

    const itemTags = [...data.itemTags, ...(extra.itemTags || [])];
    if (type === "inputs" || type === "outputs") {
        const open = /(\w*)\s*\[[^\]]*$/.exec(before);
        if (open) {
            const what = open[1].toLowerCase();
            if (what === "flags") return result(list(type === "inputs" ? data.inputFlags : data.outputFlags, "flag"));
            if (what === "tags") return result(list(itemTags, "tag"));
            if (what === "categories") return result(list(data.fluidCategories, "value"));
            if (what === "mappers") return result(list(mapperNames(current.parent), "value"));
            return result(list(/^\s*[+-]?fluid\b/i.test(before) ? data.fluids : data.items, "item"));
        }
        // "mode:" is part of the word
        if (/^mode:/i.test(word)) return { start: start + 5, items: list(data.modes, "value") };
        if (/^mapper:/i.test(word)) return { start: start + 7, items: list(mapperNames(current.parent), "value") };
        if (!/\S/.test(before)) return result(list(type === "inputs" ? ["item", "-fluid", "fluid", "energy"] : ["item", "+fluid", "fluid", "energy"], "keyword"));
        const parts = type === "inputs" ? ["tags", "flags", "mappers"] : ["flags"];
        const items = parts.map((label) => ({ label, kind: "keyword", insert: label + "[$1]$0", again: true })).concat({ label: "mode:", kind: "keyword", again: true });
        if (type === "outputs" && /^\s*item\s+[\d.]+\s+$/i.test(before)) items.push({ label: "mapper:", kind: "keyword", again: true }, ...list(data.items, "item"));
        return result(items);
    }

    const values = /^\s*([\w.]+)\s*=/.exec(before.slice(lastStatement(before)));
    const name = Object.keys(data.blocks).find((x) => x.toLowerCase() === type);
    if (values) {
        const key = values[1].toLowerCase();
        const recipe = type === "craftrecipe" || (type === "component" && /^craftrecipe$/i.test(current.name));
        if (recipe) {
            if (["skillrequired", "xpaward", "autolearnall", "autolearnany", "researchall", "researchany"].includes(key)) {
                return result(/:$/.test(word) ? [] : data.skills.map((label) => ({ label, kind: "value", insert: key.startsWith("research") ? label : label + ":${1:1}" })));
            }
            if (key === "tags") return result(list([...data.recipeTags, ...(extra.recipeTags || [])], "tag"));
            if (key === "timedaction") return result(list(data.timedActions, "value"));
            if (key === "category") return result(list(data.recipeCategories, "value"));
        }
        if (type === "item") {
            if (key === "tags") return result(list(itemTags, "tag"));
            if (key === "itemtype") return result(list(data.itemTypes, "value"));
            if (key === "bodylocation" || key === "canbeequipped") return result(list(data.bodyLocations, "value"));
            if (key === "ammotype") return result(list(data.ammoTypes, "value"));
            if (key === "displaycategory") return result(list(data.displayCategories, "value"));
        }
        return result(name && data.blocks[name].booleans.some((x) => x.toLowerCase() === key) ? list(BOOLEANS, "value") : []);
    }
    if (type === "itemmapper" || type === "overlaymapper") return result([{ label: "default", kind: "property", insert: "default = $0," }, ...list(data.items, "item")]);
    if (/\S/.test(before.slice(lastStatement(before)))) return result([]);

    if (type === "module") {
        return result(data.scriptTypes.map((label) => ({ label, kind: "block", insert: label === "craftRecipe" ? RECIPE : label === "item" ? ITEM : label + " ${1:Name}\n{\n\t$0\n}" })));
    }
    if (!name) return result([]);
    const block = data.blocks[name];
    return result([
        ...block.children.map((label) => ({ label, kind: "block", insert: label + (block.named.includes(label) ? " ${1:Name}" : "") + "\n{\n\t$0\n}" })),
        ...block.properties.map((label) => ({ label, kind: "property", insert: label + " = $0,", again: true })),
    ]);
}

const ITEM = "item ${1:Name}\n{\n\tItemType = ${2:base:normal},\n\tDisplayCategory = ${3:Material},\n\tWeight = ${4:0.1},\n\tIcon = ${5:Icon},\n\t$0\n}";
const RECIPE = "craftRecipe ${1:Name}\n{\n\ttimedAction = ${2:Making},\n\ttime = ${3:50},\n\tcategory = ${4:Miscellaneous},\n\tTags = ${5:InHandCraft},\n\tinputs\n\t{\n\t\titem 1 [${6:Base.Plank}],\n\t}\n\toutputs\n\t{\n\t\titem 1 ${7:Base.Splinters},\n\t}\n}";

const mapperNames = (recipe) => (recipe ? recipe.children.filter((c) => /mapper$/i.test(c.type)).map((c) => c.name).filter(Boolean) : []);

/** Without a comma the text above still belongs to the statement; suggest for the line being typed anyway. */
function lastStatement(text) {
    const at = text.lastIndexOf("\n") + 1;
    return /^\s*[\w.]+\s*=/.test(text.slice(at)) || !text.slice(at).trim() ? at : 0;
}

module.exports = { complete };
