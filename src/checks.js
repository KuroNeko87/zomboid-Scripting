const { parse } = require("./parser");

// These are read with other code, which accepts a last value without a comma
const NO_COMMA_NEEDED = new Set(["imports", "fixing", "uniquerecipe", "evolvedrecipe"]);
const INGREDIENT = /^[+-]?(item|fluid|energy)\s/i;

/** Returns [{ start, end, severity: "error" | "warning" | "information", message }]. */
function check(source, data) {
    const lower = (list) => new Set(list.map((x) => x.toLowerCase()));
    const scriptTypes = lower([...data.scriptTypes, "imports", "template"]);
    const recipeWords = lower([...data.blocks.craftRecipe.properties, ...data.blocks.craftRecipe.children]);
    const flags = { inputs: lower(data.inputFlags), outputs: lower(data.outputFlags) };
    const modes = lower(data.modes);

    const found = [];
    const add = (severity, start, end, message) => found.push({ severity, start, end, message });
    const doc = parse(source);

    if (doc.unclosedComment >= 0) add("error", doc.unclosedComment, doc.unclosedComment + 2, "This comment is never closed with */.");
    for (const at of doc.extraClosings) add("error", at, at + 1, "Unmatched '}'. The game may ignore everything after it.");
    if (/^\s*module\b/i.test(doc.text) || doc.root.children.length) {
        const end = doc.root.close, last = doc.root.values.concat(doc.root.rest || []).find((v) => v.text);
        if (last && last.end <= end) add("warning", last.start, last.end, "This text is outside of any block.");
    }

    /** Lines of a statement, as absolute positions. */
    function linesOf(part) {
        const out = [];
        let at = part.start;
        for (const line of part.text.split("\n")) {
            const t = line.trim();
            if (t) { const start = at + line.indexOf(t); out.push({ start, end: start + t.length, text: t }); }
            at += line.length + 1;
        }
        return out;
    }

    /** A new property or ingredient starts here, so the line above needed a comma. */
    function startsStatement(line, block) {
        const type = block.type.toLowerCase();
        return type === "inputs" || type === "outputs" ? INGREDIENT.test(line) : /^[\w.:]+\s*=/.test(line);
    }

    /** Problems inside one statement. True if something was reported. */
    function statement(part, block, before) {
        const lines = linesOf(part);
        let bad = false;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.text.startsWith("//")) {
                const next = lines[i + 1];
                const header = before === "block";
                const swallows = next || header;
                const breaksItem = before === "comma" && block.type.toLowerCase() === "item" && !part.text.includes("=");
                add(swallows || breaksItem ? "error" : "information", line.start, line.end, "The game has no // comments. " +
                    (header ? "This becomes part of the next block, which is then not read." : next ? "This becomes part of the next line, which is then not read."
                        : breaksItem ? "Text without = stops the item from being created." : "It reads this as a value.") + " Use /* */.");
                bad = true;
                continue;
            }
            const isLast = i === lines.length - 1;
            if (i > 0 && !lines[i - 1].text.startsWith("//") && startsStatement(line.text, block) && startsStatement(lines[i - 1].text, block)) {
                add("error", lines[i - 1].start, lines[i - 1].end, "Missing comma. The game reads this line and the next one as one value.");
                bad = true;
            } else if (isLast && before === "block" && i > 0 && !lines[i - 1].text.startsWith("//") && startsStatement(lines[i - 1].text, block)) {
                add("error", lines[i - 1].start, lines[i - 1].end, "Missing comma. The game reads this line as part of the block below.");
                bad = true;
            }
        }
        return bad;
    }

    function ingredient(part, side) {
        for (const m of part.text.matchAll(/\bflags\s*\[([^\]]*)\]/gi)) {
            let at = part.start + m.index + m[0].indexOf("[") + 1;
            for (const raw of m[1].split(";")) {
                const flag = raw.trim(), start = at + raw.indexOf(flag);
                if (flag && !flags[side].has(flag.toLowerCase())) {
                    const other = flags[side === "inputs" ? "outputs" : "inputs"].has(flag.toLowerCase());
                    add("error", start, start + flag.length, `'${flag}' is not a flag${other ? " for " + side : ""}. The game does not create a recipe with an unknown flag.`);
                }
                at += raw.length + 1;
            }
        }
        for (const m of part.text.matchAll(/\bmode:(\w+)/gi)) {
            if (!modes.has(m[1].toLowerCase())) add("error", part.start + m.index, part.start + m.index + m[0].length, `'${m[1]}' is not a mode. Use ${data.modes.slice(0, 3).join(", ")}.`);
        }
        const opened = (part.text.match(/\[/g) || []).length, closed = (part.text.match(/\]/g) || []).length;
        if (opened !== closed) add("error", part.start, part.end, opened > closed ? "Missing ']'. Separate the entries in [ ] with ; and not with a comma." : "Unmatched ']'.");
    }

    function visit(block) {
        const type = block.type.toLowerCase(), parent = block.parent && block.parent.type.toLowerCase();
        if (block.parent) {
            const bad = statement(block.header, block.parent, "block");
            const label = [block.header.end > block.header.start ? block.header.start : block.open, block.header.end > block.header.start ? block.header.end : block.open + 1];
            if (!bad) {
                if (!block.type) add("error", ...label, "This block has no type.");
                else if (parent === "module" && !scriptTypes.has(type)) add("error", ...label, `The game has no script type '${block.type}' and ignores this block.`);
                else if (parent === "craftrecipe" && !recipeWords.has(type)) add("warning", ...label, `'${block.type}' is not a block of a craftRecipe. The game ignores it.`);
            }
        }

        const isRecipe = type === "craftrecipe" && parent === "module", isItem = type === "item" && parent === "module";
        const side = (type === "inputs" || type === "outputs") && type;
        const keys = new Map();
        for (const value of block.parent ? block.values : []) {
            const bad = statement(value, block, "comma");
            if (bad || !value.text) continue;
            const key = value.text.split("=")[0].trim();
            if (value.text.includes("=")) keys.set(key.toLowerCase(), value);
            if (side) ingredient(value, side);
            else if (isItem && !value.text.includes("=")) add("error", value.start, value.end, "Text without = stops the item from being created. Values cannot contain commas, not even in quotes.");
            else if (isRecipe && value.text.includes("=") && !recipeWords.has(key.toLowerCase())) add("warning", value.start, value.start + key.length, `'${key}' is not a property of a craftRecipe. The game ignores it.`);
        }
        if (isItem && keys.has("type") && !keys.has("itemtype")) {
            const v = keys.get("type");
            add("warning", v.start, v.end, `Build ${data.build} reads ItemType (such as ItemType = base:normal), not Type. An item without ItemType causes an error when it is created.`);
        }
        if (block.parent && block.close >= 0 && block.rest.text && !NO_COMMA_NEEDED.has(type)) {
            const all = linesOf(block.rest), real = all.filter((l) => !l.text.startsWith("//"));
            if (!statement(block.rest, block, "end") || (real.length && !all.some((l) => l.text.startsWith("//")))) {
                const last = real[real.length - 1];
                if (last) add("warning", last.start, last.end, "Missing comma. The game ignores the last line of a block if it does not end with a comma.");
            }
        }
        // The game does not look at the character right after a }. It only matters inside of one item, recipe, entity, ...
        if (parent && parent !== "module" && block.close >= 0) {
            const next = doc.text[block.close + 1], owner = next === "}" ? block.parent.parent : block.parent;
            if ((next === "}" && owner.type.toLowerCase() !== "module" && contentAfter(owner, block.close + 2)) || (next === "," && contentAfter(owner, block.close + 2))) {
                add("error", block.close, block.close + 2, next === "}" ? "Put a space or a new line between these braces. The game skips the second one and loses the next block or value."
                    : "Remove this comma. The game reads it as part of the next block or value, which is then lost.");
            }
        }
        block.children.forEach(visit);
    }
    const contentAfter = (block, at) => [...block.children.map((c) => c.open), ...block.values.map((v) => v.end)].some((x) => x >= at);
    visit(doc.root);

    // The innermost brace whose partner stands in another column is the likely place of the mistake
    if (doc.current !== doc.root) {
        const column = (at) => at - (doc.text.lastIndexOf("\n", at - 1) + 1);
        const alone = (at) => !doc.text.slice(at - column(at), at).trim();
        let culprit = null;
        (function look(block) {
            for (const child of block.children) {
                if (!culprit || child.open > culprit.open) {
                    if (child.close >= 0 && alone(child.open) && alone(child.close) && column(child.open) > column(child.close)) culprit = child;
                }
                look(child);
            }
        })(doc.root);
        const block = culprit || doc.current;
        add("error", block.header.end > block.header.start ? block.header.start : block.open, block.header.end > block.header.start ? block.header.end : block.open + 1,
            `'${block.type}' has no closing '}'. The game freezes while loading a script like this.`);
    }
    return found;
}

module.exports = { check };
