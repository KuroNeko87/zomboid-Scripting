// Reads a script the way the game does (zombie.scripting.ScriptParser, build 42.23):
//  - only /* */ is a comment, and comments can be nested; // and quotes have no meaning
//  - a value ends at a comma, a block starts at { and ends at }
//  - text in front of a } without a comma is thrown away

/**
 * Replaces comments with spaces, so that positions stay the same.
 * Works from the end to the start with the same searches as the game, because that decides nested and unusual comments.
 */
function blankComments(text) {
    const parts = [];
    let kept = text.length;
    let end = text.lastIndexOf("*/");
    while (end >= 0) {
        let start = before(text, "/*", end - 1), inner = before(text, "*/", end - 1);
        while (inner > start) {
            const previous = start;
            start = before(text, "/*", start - 2);
            if (start < 0) break;
            inner = before(text, "*/", previous - 2);
        }
        if (start < 0) break;
        parts.push(text.slice(end + 2, kept), text.slice(start, end + 2).replace(/[^\r\n]/g, " "));
        kept = start;
        end = before(text, "*/", start);
    }
    parts.push(text.slice(0, kept));
    return parts.reverse().join("");
}

/** lastIndexOf as in Java: nothing is found from a negative position. */
const before = (text, what, from) => (from < 0 ? -1 : text.lastIndexOf(what, from));

/** A piece of text between delimiters, without the white space around it. */
function trimmed(text, start, end) {
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    return { start, end, text: text.slice(start, end) };
}

/**
 * Blocks are { type, name, header, open, close, parent, children, values, rest }.
 * `values` end with a comma; `rest` is the text left in front of the closing brace.
 * With `until`, reading stops there: then `current` is the block at that place and `statement` the text typed so far.
 */
function parse(source, until = source.length) {
    const text = blankComments(source.slice(0, until));
    const unclosedComment = text.indexOf("/*"); // the game keeps the text of such a comment
    const root = { type: "", name: "", open: -1, close: until, parent: null, children: [], values: [], rest: null };
    const extraClosings = [];
    let block = root, from = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === "{") {
            const header = trimmed(text, from, i);
            // The game takes the first two words. After a missing comma or // they are not the block's, so read the last line instead
            const broken = /\n/.test(header.text) && /^\/\/|=/m.test(header.text);
            const words = (broken ? header.text.slice(header.text.lastIndexOf("\n") + 1).trim() : header.text).split(/\s+/);
            const child = { type: words[0], name: words[1] || "", broken, header, open: i, close: -1, parent: block, children: [], values: [], rest: null };
            block.children.push(child);
            block = child;
        } else if (c === "}") {
            block.rest = trimmed(text, from, i);
            if (block === root) extraClosings.push(i);
            else { block.close = i; block = block.parent; }
        } else if (c === ",") {
            block.values.push(trimmed(text, from, i));
        } else continue;
        from = i + 1;
    }
    return { root, text, extraClosings, unclosedComment, current: block, statement: text.slice(from), statementStart: from };
}

module.exports = { parse, blankComments };
