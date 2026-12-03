// message-composer.js — PORTADO A ANI_MX_SCANS-MD
// Origen: ReyEndymion/BotService, rama master (también idéntico — mismo blob SHA
//   64a299efab67c9b0c3ea4db37806a01199191bad — en ajuste-estados-botones y
//   ajuste-botservice-base; rama main no existe), ruta lib/Socket/message-composer.js,
//   453 líneas / 14.277 bytes, único commit que lo toca: 0cbf284 (2026-11-27, "actualizacion").
// Destino en ANI: lib/Socket/message-composer.js (misma ruta relativa que en BotService,
//   por eso los imports de interactive-handler no cambian de ruta).
// Sin credenciales ni sesiones: solo construcción de mensajes richResponse (tablas,
//   código, LaTeX, respuestas unificadas). No se tocó el Baileys oficial.
//
// ADAPTACIONES RESPECTO AL ORIGINAL (ver REPORTE para el detalle):
//  A1. Import: se quita `proto` (importado pero jamás usado en el archivo) y la
//      línea comentada `//import { } from "./generics.js"` (generics.js no existe
//      en ANI; era código muerto). Solo queda `generateMessageIDV2`, público en
//      la raíz de @whiskeysockets/baileys y ya usado por simple.js de ANI.
//  A2. botJid parametrizado: buildRichContextInfo() traía HARCODEADO el botJid de
//      BotService ("867051314767696@bot"). Ahora es parámetro `botJid = null` y
//      `forwardedAiBotMessageInfo` solo se incluye si se pasa. Los wrappers de
//      simple.js lo pasan como `${connUserLid.split('@')[0]}@bot` (igual que
//      sendCodeMsg en simple.js:3290). Sin botJid el mensaje se construye igual,
//      sin ese campo.
//  A3. `options = {}` por defecto en generateLatexContent / generateLatexImageContent /
//      generateLatexInlineImageContent (en BotService `options` sin defecto rompía
//      con TypeError si el llamador no lo pasaba; interactive-handler sendLatex
//      tampoco tenía defecto). Resto de funciones ya tenían `options = {}`.
//  A4. generateUnifiedResponseContent() y generateRichMessageContent() aceptan un
//      tercer parámetro opcional `botJid = null` (antes no podían recibirlo).
//  A5. tokenizeCode() se conserva TAL CUAL de BotService: NO es el tokenizeCode de
//      ANI (lib/functions.js:1647, firma (language, line), por línea). Son dos
//      funciones distintas con el mismo nombre y distinta firma; los wrappers
//      importan esta desde ./message-composer.js, no desde functions.js.
//  A6. generateMessageIDV2() sin argumentos: válido en Baileys 7 (userId opcional,
//      lib/Utils/generics.js:134); se mantiene como en BotService.
//  NO CAMBIADO: lógica de construcción de mensajes, tipos RichSubMessageType /
//  CodeHighlightType, sets de keywords, firmas (salvo los defaults/params de A2-A4).
//
import { generateMessageIDV2 } from "@whiskeysockets/baileys";
export const JS_KEYWORDS = new Set([
    "import",
    "export",
    "from",
    "default",
    "as",
    "const",
    "let",
    "var",
    "function",
    "class",
    "extends",
    "new",
    "return",
    "if",
    "else",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "break",
    "continue",
    "try",
    "catch",
    "finally",
    "throw",
    "async",
    "await",
    "yield",
    "typeof",
    "instanceof",
    "in",
    "of",
    "delete",
    "void",
    "true",
    "false",
    "null",
    "undefined",
    "NaN",
    "Infinity",
    "this",
    "super",
    "static",
    "get",
    "set",
    "debugger",
    "with",
]);
export const PYTHON_KEYWORDS = new Set([
    "import",
    "from",
    "as",
    "def",
    "class",
    "return",
    "if",
    "elif",
    "else",
    "for",
    "while",
    "break",
    "continue",
    "try",
    "except",
    "finally",
    "raise",
    "with",
    "yield",
    "lambda",
    "pass",
    "del",
    "global",
    "nonlocal",
    "assert",
    "True",
    "False",
    "None",
    "and",
    "or",
    "not",
    "in",
    "is",
    "async",
    "await",
    "self",
    "print",
]);
export const LANGUAGE_KEYWORDS = {
    javascript: JS_KEYWORDS,
    typescript: JS_KEYWORDS,
    js: JS_KEYWORDS,
    ts: JS_KEYWORDS,
    python: PYTHON_KEYWORDS,
    py: PYTHON_KEYWORDS,
};
export var CodeHighlightType;
(function (CodeHighlightType) {
    CodeHighlightType[CodeHighlightType["DEFAULT"] = 0] = "DEFAULT";
    CodeHighlightType[CodeHighlightType["KEYWORD"] = 1] = "KEYWORD";
    CodeHighlightType[CodeHighlightType["METHOD"] = 2] = "METHOD";
    CodeHighlightType[CodeHighlightType["STRING"] = 3] = "STRING";
    CodeHighlightType[CodeHighlightType["NUMBER"] = 4] = "NUMBER";
    CodeHighlightType[CodeHighlightType["COMMENT"] = 5] = "COMMENT";
})(CodeHighlightType || (CodeHighlightType = {}));
export var RichSubMessageType;
(function (RichSubMessageType) {
    RichSubMessageType[RichSubMessageType["UNKNOWN"] = 0] = "UNKNOWN";
    RichSubMessageType[RichSubMessageType["GRID_IMAGE"] = 1] = "GRID_IMAGE";
    RichSubMessageType[RichSubMessageType["TEXT"] = 2] = "TEXT";
    RichSubMessageType[RichSubMessageType["INLINE_IMAGE"] = 3] = "INLINE_IMAGE";
    RichSubMessageType[RichSubMessageType["TABLE"] = 4] = "TABLE";
    RichSubMessageType[RichSubMessageType["CODE"] = 5] = "CODE";
    RichSubMessageType[RichSubMessageType["DYNAMIC"] = 6] = "DYNAMIC";
    RichSubMessageType[RichSubMessageType["MAP"] = 7] = "MAP";
    RichSubMessageType[RichSubMessageType["LATEX"] = 8] = "LATEX";
    RichSubMessageType[RichSubMessageType["CONTENT_ITEMS"] = 9] = "CONTENT_ITEMS";
})(RichSubMessageType || (RichSubMessageType = {}));
export const tokenizeCode = (codeStr, language = "javascript") => {
    const keywords = LANGUAGE_KEYWORDS[language] || JS_KEYWORDS;
    const blocks = [];
    const lines = codeStr.split("\n");
    for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const isLast = li === lines.length - 1;
        const nl = isLast ? "" : "\n";
        if (!line.trim()) {
            blocks.push({
                highlightType: CodeHighlightType.DEFAULT,
                codeContent: line + nl,
            });
            continue;
        }
        if (line.trim().startsWith("//") || line.trim().startsWith("#")) {
            blocks.push({
                highlightType: CodeHighlightType.COMMENT,
                codeContent: line + nl,
            });
            continue;
        }
        const regex = /(\/\/.*$|#.*$)|(["'`](?:[^"'`\\]|\\.)*["'`])|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_$][\w$]*\b)|([^\s\w$"'`]+)|(\s+)/g;
        let match;
        const tokens = [];
        while ((match = regex.exec(line)) !== null) {
            const val = match[0];
            if (match[1]) {
                tokens.push({
                    highlightType: CodeHighlightType.COMMENT,
                    codeContent: val,
                });
            }
            else if (match[2]) {
                tokens.push({
                    highlightType: CodeHighlightType.STRING,
                    codeContent: val,
                });
            }
            else if (match[3]) {
                tokens.push({
                    highlightType: CodeHighlightType.NUMBER,
                    codeContent: val,
                });
            }
            else if (match[4]) {
                if (keywords.has(val)) {
                    tokens.push({
                        highlightType: CodeHighlightType.KEYWORD,
                        codeContent: val,
                    });
                }
                else {
                    const after = line.slice(regex.lastIndex).trimStart();
                    if (after.startsWith("(")) {
                        tokens.push({
                            highlightType: CodeHighlightType.METHOD,
                            codeContent: val,
                        });
                    }
                    else {
                        tokens.push({
                            highlightType: CodeHighlightType.DEFAULT,
                            codeContent: val,
                        });
                    }
                }
            }
            else {
                tokens.push({
                    highlightType: CodeHighlightType.DEFAULT,
                    codeContent: val,
                });
            }
        }
        if (tokens.length === 0) {
            blocks.push({
                highlightType: CodeHighlightType.DEFAULT,
                codeContent: line + nl,
            });
            continue;
        }
        const merged = [];
        for (const t of tokens) {
            const prev = merged.length > 0 ? merged[merged.length - 1] : undefined;
            if (prev && prev.highlightType === t.highlightType) {
                prev.codeContent += t.codeContent;
            }
            else {
                merged.push({ ...t });
            }
        }
        if (merged.length > 0) {
            merged[merged.length - 1].codeContent += nl;
        }
        blocks.push(...merged);
    }
    return blocks;
};
export const buildRichContextInfo = (quoted, botJid = null) => {
    const ctxInfo = {
        forwardingScore: 1,
        isForwarded: true,
        forwardOrigin: 4,
    };
    if (botJid) {
        ctxInfo.forwardedAiBotMessageInfo = { botJid };
    }
    if (quoted?.key) {
        ctxInfo.stanzaId = quoted.key.id;
        ctxInfo.participant =
            quoted.key.participant || quoted.sender || quoted.key.remoteJid;
        ctxInfo.quotedMessage = quoted.message;
    }
    return ctxInfo;
};
export const buildBotForwardedMessage = (submessages, contextInfo, unifiedResponse) => {
    const richResponse = {
        messageType: 1,
        submessages,
        contextInfo,
    };
    if (unifiedResponse) {
        richResponse.unifiedResponse = unifiedResponse;
    }
    return {
        botForwardedMessage: {
            message: {
                richResponseMessage: richResponse,
            },
        },
    };
};
export const generateTableContent = (title, headers, rows, quoted, options = {}) => {
    const { footer, headerText, botJid } = options;
    const tableRows = [
        { items: headers, isHeading: true },
        ...rows.map((row) => ({ items: row.map(String) })),
    ];
    const submessages = [];
    if (headerText) {
        submessages.push({ messageType: 2, messageText: headerText });
    }
    submessages.push({
        messageType: 4,
        tableMetadata: { title, rows: tableRows },
    });
    if (footer) {
        submessages.push({ messageType: 2, messageText: footer });
    }
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};
export const generateListContent = (title, items, quoted, options = {}) => {
    const { footer, headerText, botJid } = options;
    const tableRows = items.map((item) => ({
        items: Array.isArray(item) ? item.map(String) : [String(item)],
    }));
    const submessages = [];
    if (headerText) {
        submessages.push({ messageType: 2, messageText: headerText });
    }
    submessages.push({
        messageType: 4,
        tableMetadata: { title, rows: tableRows },
    });
    if (footer) {
        submessages.push({ messageType: 2, messageText: footer });
    }
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};
export const generateCodeBlockContent = (code, quoted, options = {}) => {
    const { title, footer, language = "javascript", botJid } = options;
    const submessages = [];
    if (title) {
        submessages.push({ messageType: 2, messageText: title });
    }
    submessages.push({
        messageType: 5,
        codeMetadata: {
            codeLanguage: language,
            codeBlocks: tokenizeCode(code, language),
        },
    });
    if (footer) {
        submessages.push({ messageType: 2, messageText: footer });
    }
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};
export const generateLatexContent = (quoted, options = {}) => {
    const { text, expressions, headerText, footer, botJid } = options;
    const submessages = [];
    if (headerText) {
        submessages.push({ messageType: 2, messageText: headerText });
    }
    const latexExpressions = expressions.map((expr) => {
        const entry = {
            latexExpression: expr.latexExpression,
            url: expr.url,
            width: expr.width,
            height: expr.height,
        };
        if (expr.fontHeight !== undefined)
            entry.fontHeight = expr.fontHeight;
        if (expr.imageTopPadding !== undefined)
            entry.imageTopPadding = expr.imageTopPadding;
        if (expr.imageLeadingPadding !== undefined)
            entry.imageLeadingPadding = expr.imageLeadingPadding;
        if (expr.imageBottomPadding !== undefined)
            entry.imageBottomPadding = expr.imageBottomPadding;
        if (expr.imageTrailingPadding !== undefined)
            entry.imageTrailingPadding = expr.imageTrailingPadding;
        return entry;
    });
    submessages.push({
        messageType: 8,
        latexMetadata: {
            text: text || "",
            expressions: latexExpressions,
        },
    });
    if (footer) {
        submessages.push({ messageType: 2, messageText: footer });
    }
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};
export const generateLatexImageContent = async (quoted, options = {}, uploadFn, renderLatexToPng) => {
    const { text, expressions, headerText, footer, botJid } = options;
    const submessages = [];
    if (headerText) {
        submessages.push({ messageType: 2, messageText: headerText });
    }
    const latexExpressions = await Promise.all(expressions.map(async (expr) => {
        const { buffer, width, height } = await renderLatexToPng(expr.latexExpression);
        const uploadResult = await uploadFn(buffer, "image");
        const imageUrl = uploadResult.url || uploadResult.directPath;
        return {
            latexExpression: expr.latexExpression,
            url: imageUrl,
            width,
            height,
        };
    }));
    submessages.push({
        messageType: 8,
        latexMetadata: {
            text: text || "",
            expressions: latexExpressions,
        },
    });
    if (footer) {
        submessages.push({ messageType: 2, messageText: footer });
    }
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};
export const generateLatexInlineImageContent = async (quoted, options = {}, uploadFn, renderLatexToPng) => {
    const { text, expressions, headerText, footer, botJid } = options;
    const submessages = [];
    if (headerText) {
        submessages.push({ messageType: 2, messageText: headerText });
    }
    if (text) {
        submessages.push({ messageType: 2, messageText: text });
    }
    for (const expr of expressions) {
        const { buffer, width, height } = await renderLatexToPng(expr.latexExpression);
        const uploadResult = await uploadFn(buffer, "image");
        const imageUrl = uploadResult.url || uploadResult.directPath;
        submessages.push({
            messageType: 3,
            imageMetadata: {
                imageUrl: {
                    imagePreviewUrl: imageUrl,
                    imageHighResUrl: imageUrl,
                },
                imageText: expr.latexExpression,
                alignment: 2,
            },
        });
    }
    if (footer) {
        submessages.push({ messageType: 2, messageText: footer });
    }
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};
export const captureUnifiedResponse = (msg) => {
    const botFwd = msg?.botForwardedMessage?.message;
    if (!botFwd)
        return null;
    const rich = botFwd.richResponseMessage;
    if (!rich?.unifiedResponse?.data)
        return null;
    return {
        unifiedResponse: { data: rich.unifiedResponse.data },
        submessages: rich.submessages || [],
        contextInfo: rich.contextInfo || {},
    };
};
export const generateUnifiedResponseContent = (quoted, captured, botJid = null) => {
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(captured.submessages, ctxInfo, captured.unifiedResponse),
        messageId: generateMessageIDV2(),
    };
};
export const generateRichMessageContent = (submessages, quoted, botJid = null) => {
    const ctxInfo = buildRichContextInfo(quoted, botJid);
    return {
        message: buildBotForwardedMessage(submessages, ctxInfo),
        messageId: generateMessageIDV2(),
    };
};