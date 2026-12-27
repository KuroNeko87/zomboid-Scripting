#!/usr/bin/env python3
"""Derive the script schema of the installed game build from its own parsing code.

Reads projectzomboid.jar, finds the property names that the Load/DoParam methods compare against, and
records how each value is converted. No game code is run and nothing is written to the game folder.
"""
import json, struct, sys, zipfile
from pathlib import Path

SIZES = {**{x: 2 for x in (16, 18, 21, 22, 23, 24, 25, 54, 55, 56, 57, 58, 169, 188)},
         **{x: 3 for x in (17, 19, 20, 132, *range(153, 169), 178, 179, 180, 181, 182, 183, 184, 187, 189, 192, 193, 198, 199)},
         185: 5, 186: 5, 197: 4, 200: 5, 201: 5}

class Klass:
    """Just enough of the class file format to list methods, constants and instructions."""
    def __init__(self, data):
        self.d, self.cp, p = data, [None], 10
        n = struct.unpack(">H", data[8:10])[0]
        while len(self.cp) < n:
            t = data[p]
            if t == 1:
                k = struct.unpack(">H", data[p + 1:p + 3])[0]
                self.cp.append(("utf", data[p + 3:p + 3 + k].decode("utf-8", "replace")))
                p += 3 + k
            elif t in (5, 6):
                self.cp += [("num",), None]
                p += 9
            elif t in (7, 8, 16, 19, 20):
                self.cp.append(({7: "class", 8: "str"}.get(t, "x"), struct.unpack(">H", data[p + 1:p + 3])[0]))
                p += 3
            elif t == 15:
                self.cp.append(("x",))
                p += 4
            else:
                self.cp.append(({9: "ref", 10: "ref", 11: "ref", 12: "nt"}.get(t, "x"), *struct.unpack(">HH", data[p + 1:p + 5])))
                p += 5
        p += 6
        p += 2 + 2 * struct.unpack(">H", data[p:p + 2])[0]
        self.fields, p = self._members(p)
        self.methods, p = self._members(p)

    def _u(self, i):
        return self.cp[i][1] if self.cp[i][0] == "utf" else self._u(self.cp[i][1])

    def _members(self, p):
        out, n = [], struct.unpack(">H", self.d[p:p + 2])[0]
        p += 2
        for _ in range(n):
            flags, name, desc, na = struct.unpack(">HHHH", self.d[p:p + 8])
            p, code = p + 8, None
            for _ in range(na):
                an, ln = struct.unpack(">HI", self.d[p:p + 6])
                if self._u(an) == "Code":
                    cl = struct.unpack(">I", self.d[p + 10:p + 14])[0]
                    code = (p + 14, cl)
                p += 6 + ln
            out.append((flags, self._u(name), self._u(desc), code))
        return out, p

    def ops(self, code):
        """Yield (opcode, detail). detail: string constant, 'Class.member' or a local variable number."""
        start, n = code
        p, d = start, self.d
        while p < start + n:
            o = d[p]
            if o in (170, 171):
                q = p + 1 + (3 - (p - start) % 4)
                lo, hi = struct.unpack(">ii", d[q + 4:q + 12])
                size = q - p + (12 + 4 * (hi - lo + 1) if o == 170 else 8 + 8 * lo)
            elif o == 196:
                size = 6 if d[p + 1] == 132 else 4
            else:
                size = SIZES.get(o, 1)
            v = None
            if o in (18, 19):
                c = self.cp[d[p + 1] if o == 18 else struct.unpack(">H", d[p + 1:p + 3])[0]]
                v = self._u(c[1]) if c and c[0] == "str" else None
            elif 178 <= o <= 185:
                c = self.cp[struct.unpack(">H", d[p + 1:p + 3])[0]]
                nt = self.cp[c[2]]
                v = self._u(c[1]).rsplit("/", 1)[-1] + "." + self._u(nt[1])
            elif o == 25:
                v = d[p + 1]
            elif 42 <= o <= 45:
                v = o - 42
            yield o, v
            p += size

    def constants(self):
        """Names of public static final fields whose type is this class: enum values and registry entries."""
        return [n for f, n, t, _ in self.fields if f & 0x19 == 0x19]

KIND = [("Integer.parseInt", "integer"), ("PZMath.tryParseInt", "integer (invalid value becomes a default)"), ("Float.parseFloat", "number"),
        ("Double.parseDouble", "number"), ("PZMath.tryParseFloat", "number (invalid value becomes a default)"), ("Boolean.parseBoolean", "boolean (anything but true is false)"),
        ("PerkFactory$Perks.FromString", "skill"), ("ResourceLocation.of", "registry id"), (".valueOf", "enumeration"), (".fromString", "enumeration"), (".FromString", "enumeration")]

def properties(k, method, desc_part):
    """Property name -> how its value is read, from comparisons of one local variable with string constants."""
    seq = []
    for f, n, t, code in k.methods:
        if n == method and desc_part in t and code:
            seq += list(k.ops(code)) + [(0, None)]
    hits = []
    for i, (o, v) in enumerate(seq):
        if o in (18, 19) and v and i + 1 < len(seq) and seq[i + 1][1] in ("String.equalsIgnoreCase", "String.equals"):
            j = i - 1
            while j >= 0 and seq[j][1] == "String.trim":
                j -= 1
            hits.append((i, v, seq[j][1] if j >= 0 and isinstance(seq[j][1], int) else None, seq[i + 1][1] == "String.equals"))
    count = {}
    for h in hits:
        count[h[2]] = count.get(h[2], 0) + 1
    if not count:
        return {}
    key = max((x for x in count if x is not None), key=count.get)
    hits = [h for h in hits if h[2] == key]
    out = {}
    for a, (i, name, _, exact) in enumerate(hits):
        body = seq[i + 2:hits[a + 1][0] if a + 1 < len(hits) else i + 60]
        if a + 1 == len(hits):  # the last property: stop where its branch ends
            body = body[:next((x for x, (o, _) in enumerate(body) if o in (167, 177)), len(body))]
        calls = [v for o, v in body if o in (182, 183, 184, 185) and isinstance(v, str)]
        kinds = [t for c, t in KIND if any(x.endswith(c) if c[0] == "." else x == c for x in calls)]
        strs = [v for o, v in body if o in (18, 19) and v]
        if not kinds:
            kinds = ["boolean (only true counts)"] if any(x.lower() == "true" for x in strs) else ["text"]
        out[name] = dict(value=kinds[0], case_sensitive=exact, list_separator=next((x for x in strs if x in (";", ",", "/", ":")), None) if "String.split" in calls else None,
                         field=next((v for o, v in body if o == 181), None),
                         type=next((x.split(".")[0] for x in calls if x.endswith((".valueOf", ".fromString", ".FromString", ".get")) and x.split(".")[0] not in ("Integer", "Float", "Double", "Boolean", "String", "HashMap", "ArrayList", "Registry", "Map", "List")), None))
    return out

def derive(jar, build):
    with zipfile.ZipFile(jar) as z:
        k = lambda n: Klass(z.read(n + ".class"))
        S, C = "zombie/scripting/", "zombie/scripting/entity/components/crafting/"
        base = properties(k(S + "objects/BaseScriptObject"), "LoadCommonBlock", "ScriptParser$Block")
        item, rec = k(S + "objects/Item"), k(C + "CraftRecipe")
        types = {"item": {**base, **properties(item, "DoParam", "(Ljava/lang/String;Ljava/lang/String;)V")},
                 "craftRecipe": {**base, **properties(rec, "Load", "ScriptParser$Block")},
                 "fluid": {**base, **properties(k(S + "objects/FluidDefinitionScript"), "Load", "")},
                 "evolvedrecipe": {**base, **properties(k(S + "objects/EvolvedRecipe"), "Load", "")},
                 "timedAction": {**base, **properties(k(S + "objects/TimedActionScript"), "Load", "")}}
        attr = [x for x in k("zombie/entity/components/attributes/Attribute").constants() if x[0].isupper()]
        enums = {n: k(p).constants() for n, p in (("InputFlag", "zombie/entity/components/crafting/InputFlag"), ("OutputFlag", "zombie/entity/components/crafting/OutputFlag"), ("ScriptType", S + "ScriptType")) if p + ".class" in z.namelist()}
        java = {}  # recipe callbacks written in Java and visible to scripts, such as RecipeCodeOnCreate.makeJar
        for n in z.namelist():
            short = n.rsplit("/", 1)[-1][:-6]
            if short.startswith("RecipeCode") and "$" not in short:
                java[short] = sorted({m for f, m, _, c in Klass(z.read(n)).methods if f & 9 == 9})
        reg = {}
        for n in ("ItemTag", "ItemBodyLocation", "ItemType", "AmmoType", "WeaponCategory"):
            q = k(S + f"objects/{n}")
            init = next((c for f, m, t, c in q.methods if m == "<clinit>" and c), None)
            reg[n] = sorted({"base:" + v.lower() if ":" not in v else v.lower() for o, v in q.ops(init) if o in (18, 19) and v}) if init else []
    return dict(build=build, source="derived from projectzomboid.jar", types=types, item_attributes=attr, enumerations=enums, registries=reg, java_callbacks=java)

if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("usage: python schema.py <ProjectZomboid/projectzomboid.jar> <build> <schema.json>")
    Path(sys.argv[3]).write_text(json.dumps(derive(sys.argv[1], sys.argv[2]), indent=1), encoding="utf-8")
