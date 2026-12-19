// Pure ESTree + Luau lexical utilities with zero external dependencies.
// Safe to import from both ESLint v9 and oxlint JS plugins.

export const LUAU_RESERVED_KEYWORDS = new Set([
	"and",
	"break",
	"do",
	"else",
	"elseif",
	"end",
	"false",
	"for",
	"function",
	"if",
	"in",
	"local",
	"nil",
	"not",
	"or",
	"repeat",
	"return",
	"then",
	"true",
	"until",
	"while",
]);

// Matches @roblox-ts/luau-ast globals reserved by the compiler.
export const COMPILER_RESERVED_GLOBALS = new Set([
	"_G",
	"TS",
	"assert",
	"bit32",
	"coroutine",
	"error",
	"exports",
	"getmetatable",
	"ipairs",
	"next",
	"pairs",
	"pcall",
	"require",
	"script",
	"select",
	"self",
	"setmetatable",
	"string",
	"super",
	"table",
	"utf8",
	"math",
	"tostring",
	"type",
	"typeof",
	"unpack",
	"game",
]);

export const LUAU_IDENTIFIER_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Luau function attributes honored by rtsgo in --output-mode=native
// (see internal/compiler/native_directive.go).
export const LUAU_FUNCTION_ATTRIBUTES = new Set(["native", "noinline", "checked"]);

export function getSourceCode(context) {
	return context.sourceCode ?? context.getSourceCode();
}

/**
 * Collects all binding Identifier nodes from a pattern (Identifier,
 * ArrayPattern, ObjectPattern, AssignmentPattern, RestElement,
 * TSParameterProperty).
 */
export function collectBindingIdentifiers(pattern, out = []) {
	if (!pattern) return out;
	switch (pattern.type) {
		case "Identifier":
			out.push(pattern);
			break;
		case "AssignmentPattern":
			collectBindingIdentifiers(pattern.left, out);
			break;
		case "RestElement":
			collectBindingIdentifiers(pattern.argument, out);
			break;
		case "ArrayPattern":
			for (const element of pattern.elements) {
				if (element) collectBindingIdentifiers(element, out);
			}
			break;
		case "ObjectPattern":
			for (const prop of pattern.properties) {
				if (prop.type === "RestElement") {
					collectBindingIdentifiers(prop.argument, out);
				} else if (prop.type === "Property") {
					collectBindingIdentifiers(prop.value, out);
				}
			}
			break;
		case "TSParameterProperty":
			collectBindingIdentifiers(pattern.parameter, out);
			break;
	}
	return out;
}

/**
 * Extracts Luau function attributes (`@native`, `@noinline`, `@checked`) from a
 * comment's value text, mirroring internal/compiler/native_directive.go.
 */
export function extractLuauAttributesFromComment(comment) {
	const found = [];
	const body = comment.value;
	for (const field of body.split(/\s+/)) {
		if (!field) continue;
		const stripped = field.startsWith("*") ? field.slice(1) : field;
		if (!stripped.startsWith("@")) continue;
		const name = stripped.slice(1);
		if (LUAU_FUNCTION_ATTRIBUTES.has(name)) {
			found.push(name);
		}
	}
	return found;
}

/**
 * Returns comments directly leading `node` (handling ExportNamedDeclaration /
 * ExportDefaultDeclaration wrappers transparently).
 */
export function getLeadingComments(sourceCode, node) {
	if (typeof sourceCode.getCommentsBefore === "function") {
		return sourceCode.getCommentsBefore(node);
	}
	const all = sourceCode.getAllComments?.() ?? [];
	const start = node.range?.[0] ?? 0;
	return all.filter((c) => c.range && c.range[1] <= start);
}

export function isFunctionNode(node) {
	return (
		node !== null &&
		node !== undefined &&
		(node.type === "FunctionDeclaration" ||
			node.type === "FunctionExpression" ||
			node.type === "ArrowFunctionExpression")
	);
}

/**
 * Unwraps transparent TypeScript expression wrappers (TSAsExpression,
 * TSSatisfiesExpression, TSNonNullExpression, TSTypeAssertion).
 */
export function unwrapExpression(node) {
	let current = node;
	while (
		current &&
		(current.type === "TSAsExpression" ||
			current.type === "TSSatisfiesExpression" ||
			current.type === "TSNonNullExpression" ||
			current.type === "TSTypeAssertion")
	) {
		current = current.expression;
	}
	return current;
}
