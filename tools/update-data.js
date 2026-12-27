// Rebuilds data/scripts.json for a new game build:
//   python tools/schema.py "<ProjectZomboid>/projectzomboid.jar" 42.23.0 schema.json
//   node tools/update-data.js "<ProjectZomboid>/media/scripts" schema.json
// The schema holds what only the game's code knows: flags, tags and properties.
const fs = require("fs"), path = require("path");
const { parse } = require("../src/parser");

const [, , scripts, schemaFile] = process.argv;
if (!schemaFile) { console.error("Usage: node tools/update-data.js <media/scripts folder> <schema.json>"); process.exit(1); }
const schema = JSON.parse(fs.readFileSync(schemaFile, "utf8"));

const files = [];
(function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p); else if (e.name.endsWith(".txt")) files.push(p);
    }
})(scripts);

const seen = {}; // lower-case block type -> how it is written, its properties and child blocks
const sets = {};
const put = (set, value) => value && (sets[set] = sets[set] || new Set()).add(value);
const count = (map, key) => map.set(key, (map.get(key) || 0) + 1);

function visit(block, module) {
    const type = block.type.toLowerCase(), parent = block.parent.type.toLowerCase();
    const s = (seen[type] = seen[type] || { spelling: new Map(), properties: new Map(), children: new Map(), named: new Set() });
    count(s.spelling, block.type);
    for (const child of block.children) {
        count(s.children, child.type);
        if (child.name) s.named.add(child.type);
        visit(child, type === "module" ? block.name : module);
    }
    if (parent === "module") {
        if (type === "item") put("items", module + "." + block.name);
        if (type === "timedaction") put("timedActions", block.name);
        if (type === "fluid") put("fluids", block.name);
    }
    if (type === "categories") for (const v of block.values) if (/^\w+$/.test(v.text)) put("fluidCategories", v.text);
    const recipe = type === "craftrecipe" || (type === "component" && /^craftrecipe$/i.test(block.name));
    for (const v of block.values) {
        const at = v.text.indexOf("=");
        if (at < 0) continue;
        const key = v.text.slice(0, at).trim(), value = v.text.slice(at + 1).trim();
        if (/^[A-Za-z_]\w*$/.test(key)) { count(s.properties, key); if (/^(true|false)$/i.test(value)) put("bool:" + type, key.toLowerCase()); }
        if (recipe && key.toLowerCase() === "tags") value.split(";").forEach((x) => put("recipeTags", x.trim()));
        if (recipe && key.toLowerCase() === "category") put("recipeCategories", value);
        if (type === "item" && key === "DisplayCategory") put("displayCategories", value);
    }
}
for (const f of files) parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")).root.children.forEach((b) => visit(b, "Base"));

const sort = (x) => [...x].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
/** One spelling per word: the game does not care, so the most common one is suggested. */
function words(map) {
    const best = new Map();
    for (const [w, n] of map) { const k = w.toLowerCase(); if (!best.has(k) || best.get(k)[1] < n) best.set(k, [w, n]); }
    return best;
}
const blocks = {};
for (const [type, s] of Object.entries(seen)) {
    // Blocks of the interface skins and lists by number are left out
    if (/^(module|inputs|outputs|itemmapper|overlaymapper|is\w+|\d+)$/.test(type) || /^(string|double|boolean|color|colors|texture|fonttype|translatestring|xuiconfig|categories|es_\w*)$/.test(type)) continue;
    const name = [...words(s.spelling).values()][0][0], known = schema.types[name] || {};
    const properties = words(s.properties);
    for (const p of Object.keys(known)) if (!properties.has(p.toLowerCase())) properties.set(p.toLowerCase(), [p, 0]);
    const booleans = new Set(sets["bool:" + type] || []);
    for (const [p, v] of Object.entries(known)) if (v.value.startsWith("boolean")) booleans.add(p.toLowerCase());
    const children = [...words(s.children).values()].map((x) => x[0]).filter((x) => /^[A-Za-z]\w*$/.test(x));
    blocks[name] = { properties: sort([...properties.values()].map((x) => x[0])), booleans: sort(booleans), children: sort(children), named: sort([...s.named].filter((x) => children.includes(x))) };
}

const out = {
    build: schema.build,
    scriptTypes: ["animation", "animationsMesh", "character_profession_definition", "character_trait_definition", "clock", "craftRecipe", "energy", "entity", "evolvedrecipe", "fixing", "fluid",
        "fluidFilter", "item", "itemConfig", "itemFilter", "mannequin", "model", "physicsHitReaction", "physicsShape", "ragdoll", "recipe", "sound", "soundTimeline", "spriteModel", "stringList",
        "template", "timedAction", "uniquerecipe", "vehicle", "vehicleEngineRPM", "xuiConfig", "xuiDefaultStyle", "xuiGlobalColors", "xuiLayout", "xuiSkin", "xuiStyle"],
    modes: ["keep", "destroy", "use", "exact", "mixture", "primary", "anything", "something", "keepprop1", "keepprop2", "useprop1", "useprop2"],
    skills: ["Aiming", "Axe", "Blacksmith", "Blunt", "Butchering", "Carving", "Cooking", "Doctor", "Electricity", "Farming", "Fishing", "Fitness", "FlintKnapping", "Glassmaking", "Husbandry", "Lightfoot",
        "LongBlade", "Maintenance", "Masonry", "Mechanics", "MetalWelding", "Nimble", "PlantScavenging", "Pottery", "Reloading", "SmallBlade", "SmallBlunt", "Sneak", "Spear", "Sprinting", "Strength",
        "Tailoring", "Tracking", "Trapping", "Woodwork"],
    inputFlags: sort(schema.enumerations.InputFlag),
    outputFlags: sort(schema.enumerations.OutputFlag),
    itemTags: sort(schema.registries.ItemTag),
    itemTypes: sort(schema.registries.ItemType),
    bodyLocations: sort(schema.registries.ItemBodyLocation),
    ammoTypes: sort(schema.registries.AmmoType),
    ...Object.fromEntries(["recipeTags", "recipeCategories", "timedActions", "fluids", "fluidCategories", "displayCategories", "items"].map((k) => [k, sort(sets[k] || [])])),
    blocks: Object.fromEntries(sort(Object.keys(blocks)).map((k) => [k, blocks[k]])),
};
// One list per line keeps changes between builds readable
const lines = (o, pad) => Object.entries(o).map(([k, v]) => pad + JSON.stringify(k) + ": " + JSON.stringify(v)).join(",\n");
const { blocks: b, ...rest } = out;
fs.writeFileSync(path.join(__dirname, "../data/scripts.json"), "{\n" + lines(rest, "    ") + ',\n    "blocks": {\n' + lines(b, "        ") + "\n    }\n}\n");
console.log(`Build ${out.build}: ${files.length} files, ${out.items.length} items, ${Object.keys(b).length} block types.`);
