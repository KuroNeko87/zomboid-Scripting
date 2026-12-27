const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const oniguruma = require("vscode-oniguruma"), { Registry, INITIAL, parseRawGrammar } = require("vscode-textmate");

const file = path.join(__dirname, "../syntaxes/zomboid.tmLanguage.json");
async function scopes(text) {
    await oniguruma.loadWASM(fs.readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm")).buffer).catch(() => {});
    const registry = new Registry({
        onigLib: Promise.resolve({ createOnigScanner: (p) => new oniguruma.OnigScanner(p), createOnigString: (s) => new oniguruma.OnigString(s) }),
        loadGrammar: async () => parseRawGrammar(fs.readFileSync(file, "utf8"), file),
    });
    const grammar = await registry.loadGrammar("source.zomboid");
    let stack = INITIAL;
    const out = {};
    for (const line of text.split("\n")) {
        const r = grammar.tokenizeLine(line, stack);
        for (const t of r.tokens) {
            const word = line.slice(t.startIndex, t.endIndex).trim();
            if (word) (out[word] = out[word] || []).push(t.scopes[t.scopes.length - 1].replace(/\.zomboid$/, "").split(".").pop());
        }
        stack = r.ruleStack;
    }
    return out;
}

test("words are colored by their place", async () => {
    const s = await scopes(`module Base
{
    /* a /* b */ hidden = 1, */
    craftRecipe MakeIt
    {
        timedAction = Making,
        Tags = InHandCraft;Cooking,
        SkillRequired = Woodwork:2,
        NeedToBeLearn = true,
        inputs
        {
            item 1 [Base.Plank] flags[Prop1] mode:keep,
            item 2 tags[base:hammer],
        }
        time = 40,
    }
    item Axe
    {
        Tags = base:axe,
        Icon = Axe, // no
    }
}`);
    const expected = { module: "scripttype", craftRecipe: "scripttype", MakeIt: "type", timedAction: "parameter", Making: "timedAction", InHandCraft: "recipetag", Cooking: "recipetag", Woodwork: "skill",
        true: "boolean", inputs: "scripttype", "Base.Plank": "item", Prop1: "itemflag", keep: "itemmode", "base:hammer": "itemtag", time: "parameter", "40": "numeric", "base:axe": "itemtag", Icon: "parameter", "// no": "comment" };
    for (const [word, scope] of Object.entries(expected)) assert.equal(s[word] && s[word][0], scope, word);
    assert.deepEqual(s.item, ["inputtype", "inputtype", "scripttype"]);
    assert.equal(s["hidden = 1,"][0], "block");
});
