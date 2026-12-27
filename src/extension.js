const vscode = require("vscode");
const { check } = require("./checks");
const { complete } = require("./completion");
const data = require("../data/scripts.json");

const LANGUAGE = "zomboid";
const SEVERITY = { error: vscode.DiagnosticSeverity.Error, warning: vscode.DiagnosticSeverity.Warning, information: vscode.DiagnosticSeverity.Information };
const KIND = { block: "Class", property: "Property", keyword: "Keyword", value: "Value", tag: "Constant", flag: "EnumMember", item: "Reference" };

function activate(context) {
    const collection = vscode.languages.createDiagnosticCollection(LANGUAGE);
    const waiting = new Map();

    function checkNow(document) {
        cancel(document);
        if (document.languageId !== LANGUAGE || document.isClosed) return;
        collection.set(document.uri, check(document.getText(), data).map((x) => {
            const range = new vscode.Range(document.positionAt(x.start), document.positionAt(x.end));
            const diagnostic = new vscode.Diagnostic(range, x.message, SEVERITY[x.severity]);
            diagnostic.source = "Zomboid Scripting";
            return diagnostic;
        }));
    }
    function cancel(document) {
        clearTimeout(waiting.get(document.uri.toString()));
        waiting.delete(document.uri.toString());
    }
    function checkSoon(document) {
        if (document.languageId !== LANGUAGE) return;
        cancel(document);
        waiting.set(document.uri.toString(), setTimeout(() => checkNow(document), 300));
    }

    context.subscriptions.push(
        collection,
        { dispose: () => waiting.forEach(clearTimeout) },
        vscode.workspace.onDidOpenTextDocument(checkNow),
        vscode.workspace.onDidChangeTextDocument((event) => checkSoon(event.document)),
        vscode.workspace.onDidCloseTextDocument((document) => { cancel(document); collection.delete(document.uri); }),
        vscode.languages.registerCompletionItemProvider(LANGUAGE, {
            provideCompletionItems(document, position) {
                const settings = vscode.workspace.getConfiguration("zomboidScripting", document.uri);
                const extra = { itemTags: settings.get("customItemTags", []), recipeTags: settings.get("customRecipeTags", []) };
                const { start, items } = complete(document.getText(), document.offsetAt(position), data, extra);
                const range = new vscode.Range(document.positionAt(start), position);
                return items.map((x) => {
                    const item = new vscode.CompletionItem(x.label, vscode.CompletionItemKind[KIND[x.kind]]);
                    item.range = range;
                    if (x.insert) item.insertText = new vscode.SnippetString(x.insert);
                    if (x.again) item.command = { command: "editor.action.triggerSuggest", title: "Suggest" };
                    return item;
                });
            },
        }, "=", "[", ";", ":", ".", " ")
    );
    // Files that were open before the extension started
    vscode.workspace.textDocuments.forEach(checkNow);
}

module.exports = { activate };
