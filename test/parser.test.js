const test = require("node:test"), assert = require("node:assert");
const { parse } = require("../src/parser");
const { check } = require("../src/checks");
const { complete } = require("../src/completion");
const data = require("../data/scripts.json");

const messages = (text) => check(text, data).map((x) => `${x.severity}: ${text.slice(x.start, x.end)}`);
const labels = (text, extra) => complete(text, text.length, data, extra).items.map((x) => x.label);
const item = (body) => `module Base\n{\n\titem A\n\t{\n${body}\n\t}\n}`;
const recipe = (body) => `module Base\n{\n\tcraftRecipe A\n\t{\n${body}\n\t}\n}`;

test("reads values, blocks and nested comments like the game", () => {
    const [a] = parse('item A { X = 1, /* a /* b */ c */ Y = "p, q", }').root.children;
    assert.deepEqual([a.type, a.name, a.values.map((v) => v.text)], ["item", "A", ["X = 1", 'Y = "p', 'q"']]);
});

test("a correct script has no reports", () => {
    assert.deepEqual(messages(recipe("time = 40,\nTags = InHandCraft,\nSkillRequired = Cooking:1,\ninputs\n{\nitem 1 tags[base:hammer] mode:keep flags[Prop1;MayDegradeLight],\n" +
        "item 2 [Base.Plank;Base.Log] mappers[m],\n-fluid 0.25 categories[Water] mode:mixture,\n}\noutputs\n{\nitem 1 mapper:m,\n}\nitemMapper m\n{\nBase.A = Base.B,\ndefault = Base.A,\n}")), []);
    assert.deepEqual(messages("module Base { imports { Base } fixing Fix A { Require : Axe, Fixer : Tape } item B { ItemType = base:normal, } }"), []);
});

test("missing commas", () => {
    assert.deepEqual(messages(item("X = 1\nY = 2,")), ["error: X = 1"]);
    assert.deepEqual(messages(item("X = 1,\nY = 2")), ["warning: Y = 2"]);
    assert.deepEqual(messages(recipe("time = 5\ninputs\n{\nitem 1 [Base.Axe]\nitem 1 [Base.Saw],\n}")), ["error: time = 5", "error: item 1 [Base.Axe]"]);
    assert.deepEqual(messages(recipe("time = 5, /* a */\nTags = InHandCraft;\nCooking,")), []);
});

test("// is not a comment", () => {
    assert.deepEqual(messages(item("X = 1, // note\nY = 2,")), ["error: // note"]);
    assert.deepEqual(messages(item("// X = 1,\nY = 2,")), ["information: // X = 1"]);
    assert.deepEqual(messages(item("// text,\nY = 2,")), ["error: // text"]);
    assert.deepEqual(messages("// text\n" + item("Y = 2,")), ["error: // text"]);
    assert.deepEqual(messages(item("Y = 2, // text")), ["information: // text"]);
});

test("braces and comments", () => {
    assert.deepEqual(messages(item("X = 1,\n}")), ["error: }"]);
    assert.deepEqual(messages("module Base\n{\n\titem A\n\t{\n\t\tX = 1,\n\n\titem B\n\t{\n\t\tY = 1,\n\t}\n}\n"), ["error: item A"]);
    assert.deepEqual(messages(item("X = 1,\n/* open")), ["error: /*", "warning: /* open"]);
    assert.deepEqual(messages("module Base { entity A { component B { face C { x = 1, }} component D { y = 2, } } }"), ["error: }}"]);
    assert.deepEqual(messages("module Base { entity A { component B { face C { x = 1, }}} }"), []);
});

test("names the game does not know", () => {
    assert.deepEqual(messages("module Base { itm A { X = 1, } }"), ["error: itm A"]);
    assert.deepEqual(messages(recipe("tme = 5,\ninput\n{\n}")), ["warning: tme", "warning: input"]);
    assert.deepEqual(messages(recipe("inputs\n{\nitem 1 [Base.Axe] flags[Prop1;Prop3] mode:kep,\n}\noutputs\n{\nitem 1 Base.Axe flags[Prop1],\n}")), ["error: Prop3", "error: mode:kep", "error: Prop1"]);
    assert.deepEqual(messages(recipe("inputs\n{\nitem 1 [Base.Axe,Base.Saw],\n}")), ["error: item 1 [Base.Axe", "error: Base.Saw]"]);
    assert.deepEqual(messages(item("Type = Normal,")), ["warning: Type = Normal"]);
    assert.deepEqual(messages(item("Tooltip = a, b,")), ["error: b"]);
});

test("suggestions fit the place", () => {
    const inputs = "module Base { craftRecipe A { itemMapper m { } inputs { item 1 ";
    assert.deepEqual(labels(""), ["module"]);
    assert.ok(labels("module Base { cra").includes("craftRecipe"));
    assert.ok(labels("module Base { item A { Wei").includes("Weight"));
    assert.ok(labels("module Base { item A { X = 1,\n").includes("Weight"));
    assert.ok(labels("module Base { item A { ItemType = ").includes("base:food"));
    assert.ok(labels("module Base { item A { Tags = base:axe;mymod", { itemTags: ["mymod:x"] }).includes("mymod:x"));
    assert.ok(labels("module Base { craftRecipe A { Tags = ").includes("InHandCraft"));
    assert.ok(labels("module Base { craftRecipe A { SkillRequired = ").includes("Woodwork"));
    assert.deepEqual(labels("module Base { craftRecipe A { NeedToBeLearn = "), ["true", "false"]);
    assert.ok(labels(inputs + "tags[base:axe;").includes("base:saw"));
    assert.ok(labels(inputs + "[Base.Axe;Base.").includes("Base.Saw"));
    assert.ok(labels(inputs + "[Base.Axe] flags[Pro").includes("Prop1"));
    assert.deepEqual(labels(inputs + "[Base.Axe] mode:").slice(0, 3), ["keep", "destroy", "use"]);
    assert.deepEqual(labels("module Base { craftRecipe A { itemMapper m { } outputs { item 1 mapper:"), ["m"]);
    assert.ok(!labels("module Base { craftRecipe A { outputs { item 1 Base.Axe flags[").includes("Prop1"));
    assert.deepEqual(labels("module Base { item A { /* Wei"), []);
});
