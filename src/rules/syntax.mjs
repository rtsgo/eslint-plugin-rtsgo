// Zero-dependency syntax rules shared by both ESLint v9 and oxlint JS plugins.

import {
	COMPILER_RESERVED_GLOBALS,
	LUAU_IDENTIFIER_REGEX,
	LUAU_RESERVED_KEYWORDS,
	collectBindingIdentifiers,
	extractLuauAttributesFromComment,
	getLeadingComments,
	getSourceCode,
	isFunctionNode,
	unwrapExpression,
} from "../utils/ast.mjs";

// ---------------------------------------------------------------------------
// 1. no-any
// ---------------------------------------------------------------------------

export const noAny = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow values of type `any`. Use `unknown` instead",
			recommended: true,
		},
		fixable: "code",
		hasSuggestions: true,
		schema: [
			{
				type: "object",
				additionalProperties: false,
				properties: {
					fixToUnknown: {
						type: "boolean",
						description: "Auto-fix `any` to `unknown`.",
					},
				},
			},
		],
		messages: {
			"any-violation": "Type 'any' is not supported in roblox-ts.",
			"suggest-unknown":
				"Use `unknown` instead, this will force you to explicitly, and safely assert the type is correct.",
		},
	},
	create(context) {
		const { fixToUnknown = true } = context.options?.[0] ?? {};
		return {
			TSAnyKeyword(node) {
				if (node.parent?.type === "TSTypeOperator" && node.parent.operator === "keyof") {
					return;
				}
				context.report({
					node,
					messageId: "any-violation",
					fix: fixToUnknown ? (fixer) => fixer.replaceText(node, "unknown") : null,
					suggest: [
						{
							messageId: "suggest-unknown",
							fix: (fixer) => fixer.replaceText(node, "unknown"),
						},
					],
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 2. no-null
// ---------------------------------------------------------------------------

export const noNull = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow usage of the `null` keyword",
			recommended: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"null-violation": "Usage of 'null' is not allowed. Use 'undefined' instead.",
		},
	},
	create(context) {
		function reportNull(node) {
			context.report({
				node,
				messageId: "null-violation",
				fix: (fixer) => fixer.replaceText(node, "undefined"),
			});
		}
		return {
			Literal(node) {
				if (node.value === null && !node.regex && !node.bigint) {
					reportNull(node);
				}
			},
			TSNullKeyword(node) {
				reportNull(node);
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 3. no-for-in
// ---------------------------------------------------------------------------

export const noForIn = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow iterating with a for-in loop",
			recommended: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"for-in-violation":
				"For-in loops are forbidden because it always types the iterator variable as `string`. Use for-of or array.forEach instead.",
		},
	},
	create(context) {
		return {
			ForInStatement(node) {
				context.report({
					node,
					messageId: "for-in-violation",
					fix: (fixer) => fixer.replaceTextRange([node.left.range[1], node.right.range[0]], " of "),
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 4. no-get-set
// ---------------------------------------------------------------------------

export const noGetSet = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow getters and setters",
			recommended: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"get-set-violation":
				"Getters and Setters are not supported for performance reasons. Please use a normal method instead.",
		},
	},
	create(context) {
		function checkMembers(nodes) {
			for (const node of nodes) {
				if (
					(node.type === "MethodDefinition" || node.type === "Property") &&
					(node.kind === "get" || node.kind === "set")
				) {
					context.report({
						node,
						messageId: "get-set-violation",
						fix: (fixer) => fixer.removeRange([node.key.range[0] - 1, node.key.range[0]]),
					});
				}
			}
		}
		return {
			ClassBody(node) {
				checkMembers(node.body);
			},
			ObjectExpression(node) {
				checkMembers(node.properties);
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 5. no-private-identifier
// ---------------------------------------------------------------------------

export const noPrivateIdentifier = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow the use of private identifiers (`#`)",
			recommended: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"private-identifier-violation":
				"Private identifiers (`#`) are not supported in roblox-ts. Use the 'private' access modifier instead.",
		},
	},
	create(context) {
		return {
			PrivateIdentifier(node) {
				context.report({
					node,
					messageId: "private-identifier-violation",
					fix: (fixer) => fixer.replaceText(node, `private ${node.name}`),
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 6. no-value-typeof
// ---------------------------------------------------------------------------

export const noValueTypeof = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow using `typeof` to check for value types",
			recommended: true,
		},
		schema: [],
		messages: {
			"typeof-value-violation":
				"'typeof' operator is not supported! Use `typeIs(value, type)` or `typeOf(value)` instead.",
		},
	},
	create(context) {
		return {
			UnaryExpression(node) {
				if (node.operator === "typeof") {
					context.report({
						node,
						messageId: "typeof-value-violation",
					});
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 7. no-preceding-spread-element (pure ESTree — works in oxlint too!)
// ---------------------------------------------------------------------------

export const noPrecedingSpreadElement = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow spread elements not last in a list of arguments",
			recommended: true,
		},
		schema: [],
		messages: {
			"preceding-rest-violation": "Spread element must come last in a list of arguments!",
		},
	},
	create(context) {
		return {
			SpreadElement(node) {
				const parent = node.parent;
				if (!parent) return;
				if (parent.type === "ArrayExpression" || parent.type === "ObjectExpression") return;
				if (
					(parent.type === "CallExpression" || parent.type === "NewExpression") &&
					Array.isArray(parent.arguments) &&
					parent.arguments[parent.arguments.length - 1] !== node
				) {
					context.report({
						node,
						messageId: "preceding-rest-violation",
					});
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 8. no-unsupported-syntax
// ---------------------------------------------------------------------------

export const noUnsupportedSyntax = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow unsupported syntax in roblox-ts",
			recommended: true,
		},
		schema: [],
		messages: {
			"global-this-violation": "`globalThis` is not supported in roblox-ts.",
			"label-violation": "`label` is not supported in roblox-ts.",
			"prototype-violation": "`.prototype` is not supported in roblox-ts.",
			"regex-literal-violation": "Regex literals are not supported in roblox-ts",
			"spread-destructuring-violation": "Operator `...` is not supported for destructuring!",
		},
	},
	create(context) {
		function checkPattern(node) {
			const members = node.type === "ArrayPattern" ? node.elements : node.properties;
			for (const member of members) {
				if (member?.type === "RestElement") {
					context.report({
						node: member,
						messageId: "spread-destructuring-violation",
					});
				}
			}
		}
		return {
			ArrayPattern: checkPattern,
			ObjectPattern: checkPattern,
			Identifier(node) {
				if (node.name === "globalThis") {
					context.report({
						node,
						messageId: "global-this-violation",
					});
				}
			},
			LabeledStatement(node) {
				context.report({
					node,
					messageId: "label-violation",
				});
			},
			Literal(node) {
				if (node.regex) {
					context.report({
						node,
						messageId: "regex-literal-violation",
					});
				}
			},
			MemberExpression(node) {
				if (node.property?.type === "Identifier" && node.property.name === "prototype" && !node.computed) {
					context.report({
						node: node.property,
						messageId: "prototype-violation",
					});
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 9. no-implicit-self
// ---------------------------------------------------------------------------

export const noImplicitSelf = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce the use of `.` instead of `:` for method calls",
			recommended: false,
		},
		fixable: "code",
		schema: [],
		messages: {
			violation: "Enforce the use of `.` instead of `:` for method calls",
		},
	},
	create(context) {
		const sourceCode = getSourceCode(context);
		return {
			LabeledStatement(node) {
				if (
					node.body?.type !== "ExpressionStatement" ||
					(node.body.expression?.type !== "CallExpression" &&
						node.body.expression?.type !== "MemberExpression")
				) {
					return;
				}
				const between = sourceCode.text.slice(node.label.range[1], node.body.range[0]);
				if (/^:\s/.test(between)) return;
				const labelText = sourceCode.getText(node.label);
				const bodyText = sourceCode.getText(node.body);
				context.report({
					node,
					messageId: "violation",
					fix: (fixer) => fixer.replaceText(node, `${labelText}.${bodyText}`),
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 10. no-invalid-identifier
// ---------------------------------------------------------------------------

export const noInvalidIdentifier = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow the use of Luau reserved keywords as identifiers",
			recommended: true,
		},
		schema: [],
		messages: {
			"invalid-characters":
				"Identifier '{{ identifier }}' contains invalid characters. Only letters, digits, and underscores are allowed.",
			"invalid-identifier":
				"Avoid using '{{ identifier }}' as an identifier, as it is a reserved keyword in Luau.",
			"reserved-identifier":
				"Avoid using '{{ identifier }}' as an identifier, as it is a reserved for usage by the roblox-ts compiler.",
		},
	},
	create(context) {
		function validate(reportNode, name) {
			if (!name) return;
			let messageId = null;
			if (LUAU_RESERVED_KEYWORDS.has(name)) {
				messageId = "invalid-identifier";
			} else if (COMPILER_RESERVED_GLOBALS.has(name)) {
				messageId = "reserved-identifier";
			} else if (!LUAU_IDENTIFIER_REGEX.test(name)) {
				messageId = "invalid-characters";
			}
			if (messageId) {
				context.report({
					node: reportNode,
					messageId,
					data: { identifier: name },
				});
			}
		}

		function checkPattern(reportNode, pattern) {
			for (const id of collectBindingIdentifiers(pattern)) {
				validate(reportNode, id.name);
			}
		}

		function checkFunction(node) {
			if (node.id?.type === "Identifier") {
				validate(node, node.id.name);
			}
			for (const param of node.params ?? []) {
				checkPattern(node, param);
			}
		}

		return {
			VariableDeclaration(node) {
				if (node.declare) return;
				for (const decl of node.declarations) {
					checkPattern(node, decl.id);
				}
			},
			FunctionDeclaration(node) {
				if (node.declare) return;
				checkFunction(node);
			},
			FunctionExpression: checkFunction,
			ArrowFunctionExpression: checkFunction,
			CatchClause(node) {
				if (node.param) checkPattern(node, node.param);
			},
			TSEnumDeclaration(node) {
				if (node.declare) return;
				if (node.id?.type === "Identifier") validate(node, node.id.name);
			},
			TSModuleDeclaration(node) {
				if (node.declare || node.global) return;
				if (node.id?.type === "Identifier") validate(node, node.id.name);
			},
			ClassDeclaration(node) {
				if (node.declare) return;
				if (node.id?.type === "Identifier") validate(node, node.id.name);
			},
			ClassExpression(node) {
				if (node.id?.type === "Identifier") validate(node, node.id.name);
			},
			ImportDeclaration(node) {
				if (node.importKind === "type") return;
				for (const spec of node.specifiers ?? []) {
					if (spec.importKind === "type") continue;
					// Match eslint-plugin-roblox-ts: only flag aliased named imports
					// (`import { a as end }`), since unaliased imports may refer to
					// library exports named after Luau globals (e.g. `math`, `table`).
					if (
						spec.type === "ImportSpecifier" &&
						spec.imported?.type === "Identifier" &&
						spec.local?.name !== spec.imported.name
					) {
						validate(node, spec.local.name);
					}
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 11. no-enum-merging (pure AST per-block tracking)
// ---------------------------------------------------------------------------

function unwrapExport(stmt) {
	if (stmt?.type === "ExportNamedDeclaration" && stmt.declaration) {
		return stmt.declaration;
	}
	return stmt;
}

export const noEnumMerging = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow merging enum declarations",
			recommended: true,
		},
		schema: [],
		messages: {
			"enum-merging-violation":
				"Enum merging is not supported in roblox-ts. Declare all members in a single enum.",
		},
	},
	create(context) {
		function checkStatements(statements) {
			if (!Array.isArray(statements)) return;
			const byName = new Map();
			for (const raw of statements) {
				const stmt = unwrapExport(raw);
				if (stmt?.type !== "TSEnumDeclaration" || !stmt.id?.name) continue;
				const list = byName.get(stmt.id.name);
				if (list) list.push(stmt);
				else byName.set(stmt.id.name, [stmt]);
			}
			for (const list of byName.values()) {
				if (list.length <= 1) continue;
				for (const decl of list) {
					context.report({
						node: decl.id,
						messageId: "enum-merging-violation",
					});
				}
			}
		}
		return {
			Program(node) {
				checkStatements(node.body);
			},
			BlockStatement(node) {
				checkStatements(node.body);
			},
			TSModuleBlock(node) {
				checkStatements(node.body);
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 12. no-namespace-merging (pure AST per-block tracking)
// ---------------------------------------------------------------------------

function isTypeOnlyNamespace(node) {
	if (!node.body) return true;
	if (node.body.type === "TSModuleDeclaration") {
		return isTypeOnlyNamespace(node.body);
	}
	const statements = node.body.body ?? [];
	return statements.every((stmt) => {
		const inner = unwrapExport(stmt);
		if (!inner) return false;
		if (inner.type === "TSTypeAliasDeclaration" || inner.type === "TSInterfaceDeclaration") {
			return true;
		}
		if (inner.type === "TSModuleDeclaration") {
			return isTypeOnlyNamespace(inner);
		}
		return false;
	});
}

export const noNamespaceMerging = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow merging namespace declarations",
			recommended: true,
		},
		schema: [],
		messages: {
			"namespace-merging-violation":
				"Namespace merging is not supported in roblox-ts. Declare all members in a single namespace.",
		},
	},
	create(context) {
		function checkStatements(statements) {
			if (!Array.isArray(statements)) return;
			const byName = new Map();
			for (const raw of statements) {
				const stmt = unwrapExport(raw);
				if (
					stmt?.type !== "TSModuleDeclaration" ||
					stmt.global ||
					stmt.id?.type !== "Identifier"
				) {
					continue;
				}
				const list = byName.get(stmt.id.name);
				if (list) list.push(stmt);
				else byName.set(stmt.id.name, [stmt]);
			}
			for (const list of byName.values()) {
				if (list.length <= 1) continue;
				if (list.every((decl) => isTypeOnlyNamespace(decl))) continue;
				for (const decl of list) {
					context.report({
						node: decl.id,
						messageId: "namespace-merging-violation",
					});
				}
			}
		}
		return {
			Program(node) {
				checkStatements(node.body);
			},
			BlockStatement(node) {
				checkStatements(node.body);
			},
			TSModuleBlock(node) {
				checkStatements(node.body);
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 13. no-export-assignment-let (pure AST)
// ---------------------------------------------------------------------------

export const noExportAssignmentLet = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow using `export =` on a let variable",
			recommended: true,
		},
		schema: [],
		messages: {
			"export-violation": "Cannot use `export =` on a `let` variable!",
		},
	},
	create(context) {
		function checkStatements(statements) {
			if (!Array.isArray(statements)) return;
			const letNames = new Set();
			for (const stmt of statements) {
				if (stmt?.type === "VariableDeclaration" && stmt.kind === "let") {
					for (const decl of stmt.declarations) {
						for (const id of collectBindingIdentifiers(decl.id)) {
							letNames.add(id.name);
						}
					}
				}
			}
			for (const stmt of statements) {
				if (
					stmt?.type === "TSExportAssignment" &&
					stmt.expression?.type === "Identifier" &&
					letNames.has(stmt.expression.name)
				) {
					context.report({
						node: stmt,
						messageId: "export-violation",
					});
				}
			}
		}
		return {
			Program(node) {
				checkStatements(node.body);
			},
			TSModuleBlock(node) {
				checkStatements(node.body);
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 14. no-function-expression-name (pure AST self-reference check)
// ---------------------------------------------------------------------------

function bodyReferencesName(fnNode, targetName) {
	// Check if any parameter shadows the function name.
	for (const param of fnNode.params ?? []) {
		for (const id of collectBindingIdentifiers(param)) {
			if (id.name === targetName) return false;
		}
	}
	const visited = new Set();
	function walk(node, parentKey, parentNode) {
		if (!node || typeof node !== "object" || visited.has(node)) return false;
		visited.add(node);
		if (Array.isArray(node)) {
			for (const item of node) {
				if (walk(item, parentKey, parentNode)) return true;
			}
			return false;
		}
		if (typeof node.type !== "string") return false;
		// Skip type-only nodes.
		if (node.type.startsWith("TS") && node.type !== "TSAsExpression" && node.type !== "TSNonNullExpression" && node.type !== "TSSatisfiesExpression" && node.type !== "TSTypeAssertion") {
			return false;
		}
		if (node.type === "Identifier" && node.name === targetName) {
			// Ignore non-computed property keys and member property names.
			if (
				parentNode?.type === "MemberExpression" &&
				parentKey === "property" &&
				!parentNode.computed
			) {
				return false;
			}
			if (
				(parentNode?.type === "Property" || parentNode?.type === "MethodDefinition" || parentNode?.type === "PropertyDefinition") &&
				parentKey === "key" &&
				!parentNode.computed
			) {
				return false;
			}
			if (parentNode?.type === "LabeledStatement" && parentKey === "label") {
				return false;
			}
			return true;
		}
		// Nested function with matching id or param shadows targetName.
		if (
			node !== fnNode &&
			(node.type === "FunctionDeclaration" ||
				node.type === "FunctionExpression" ||
				node.type === "ArrowFunctionExpression")
		) {
			if (node.id?.name === targetName) return false;
			for (const param of node.params ?? []) {
				for (const id of collectBindingIdentifiers(param)) {
					if (id.name === targetName) return false;
				}
			}
		}
		for (const [key, value] of Object.entries(node)) {
			if (key === "parent" || key === "loc" || key === "range" || key === "tokens" || key === "comments") {
				continue;
			}
			if (walk(value, key, node)) return true;
		}
		return false;
	}
	return walk(fnNode.body, "body", fnNode);
}

export const noFunctionExpressionName = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow the use of function expression names",
			recommended: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"function-expression-violation": "Function expression names are not supported!",
		},
	},
	create(context) {
		return {
			FunctionExpression(node) {
				const { id } = node;
				if (!id) return;
				const referenced = bodyReferencesName(node, id.name);
				context.report({
					node: id,
					messageId: "function-expression-violation",
					fix: referenced ? null : (fixer) => fixer.removeRange([id.range[0] - 1, id.range[1]]),
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 15. no-user-defined-lua-tuple
// ---------------------------------------------------------------------------

const DECLARE_CONTEXTS = new Set([
	"TSCallSignatureDeclaration",
	"TSDeclareFunction",
	"TSInterfaceDeclaration",
	"TSMethodSignature",
	"TSPropertySignature",
]);

function isInDeclareContext(node) {
	let current = node.parent;
	while (current) {
		if (DECLARE_CONTEXTS.has(current.type)) return true;
		if (
			(current.type === "VariableDeclaration" ||
				current.type === "FunctionDeclaration" ||
				current.type === "ClassDeclaration" ||
				current.type === "TSModuleDeclaration") &&
			current.declare
		) {
			return true;
		}
		current = current.parent;
	}
	return false;
}

export const noUserDefinedLuaTuple = {
	meta: {
		type: "suggestion",
		docs: {
			description: "Disallow usage of LuaTuple type keyword and $tuple() calls",
			recommended: true,
		},
		fixable: "code",
		schema: [
			{
				type: "object",
				additionalProperties: false,
				properties: {
					allowTupleMacro: { type: "boolean", default: false },
					shouldFix: { type: "boolean", default: true },
				},
			},
		],
		messages: {
			"lua-tuple-violation": "Disallow usage of the LuaTuple type keyword",
			"tuple-macro-violation": "Disallow usage of the $tuple(...) call",
		},
	},
	create(context) {
		const sourceCode = getSourceCode(context);
		const { allowTupleMacro = false, shouldFix = true } = context.options?.[0] ?? {};

		function fixLuaTupleType(node, fixer) {
			const typeArg = (node.typeArguments ?? node.typeParameters)?.params?.[0];
			if (!typeArg) return null;
			const text = sourceCode.getText(typeArg);
			if (node.parent?.type === "TSAsExpression" && node.parent.typeAnnotation === node) {
				return fixer.replaceTextRange([node.parent.expression.range[1], node.parent.range[1]], "");
			}
			return fixer.replaceText(node, text);
		}

		function fixTupleMacroCall(node, fixer) {
			const args = node.arguments ?? [];
			if (args.length === 0) return fixer.replaceText(node, "[]");
			return fixer.replaceText(node, `[${args.map((a) => sourceCode.getText(a)).join(", ")}]`);
		}

		return {
			...(!allowTupleMacro && {
				CallExpression(node) {
					if (node.callee?.type === "Identifier" && node.callee.name === "$tuple") {
						context.report({
							node: node.callee,
							messageId: "tuple-macro-violation",
							fix: (fixer) => fixTupleMacroCall(node, fixer),
						});
					}
				},
			}),
			TSInterfaceDeclaration(node) {
				if (node.id?.name === "LuaTuple") {
					context.report({ node: node.id, messageId: "lua-tuple-violation" });
				}
			},
			TSTypeAliasDeclaration(node) {
				if (node.id?.name === "LuaTuple") {
					context.report({ node: node.id, messageId: "lua-tuple-violation" });
				}
			},
			TSTypeReference(node) {
				if (node.typeName?.type !== "Identifier" || node.typeName.name !== "LuaTuple") return;
				if (isInDeclareContext(node)) return;
				context.report({
					node: node.typeName,
					messageId: "lua-tuple-violation",
					fix: shouldFix ? (fixer) => fixLuaTupleType(node, fixer) : null,
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 16. prefer-get-players (syntax-only default; ESLint wrapper adds optional type validation)
// ---------------------------------------------------------------------------

export const preferGetPlayersSyntax = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforces the use of Players.GetPlayers() instead of Players.GetChildren()",
			recommended: false,
		},
		fixable: "code",
		schema: [
			{
				type: "object",
				additionalProperties: false,
				properties: {
					validateType: { type: "boolean", default: false },
				},
			},
		],
		messages: {
			"get-players-children-violation":
				"Use Players.GetPlayers() instead of Players.GetChildren() for more accurate types.",
		},
	},
	create(context) {
		return {
			CallExpression(node) {
				const { callee } = node;
				if (
					callee?.type !== "MemberExpression" ||
					callee.computed ||
					callee.property?.type !== "Identifier" ||
					callee.property.name !== "GetChildren"
				) {
					return;
				}
				if (callee.object?.type === "Identifier" && callee.object.name === "Players") {
					context.report({
						node,
						messageId: "get-players-children-violation",
						fix: (fixer) => fixer.replaceText(callee.property, "GetPlayers"),
					});
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 17. prefer-task-library
// ---------------------------------------------------------------------------

const LEGACY_TASK_FUNCTIONS = new Set(["delay", "spawn", "wait"]);

export const preferTaskLibrary = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce use of task library alternatives",
			recommended: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"prefer-task-library": "Use task.{{fn}}() instead of {{fn}}() for better performance.",
		},
	},
	create(context) {
		return {
			CallExpression(node) {
				if (node.callee?.type !== "Identifier" || !LEGACY_TASK_FUNCTIONS.has(node.callee.name)) {
					return;
				}
				context.report({
					node: node.callee,
					messageId: "prefer-task-library",
					data: { fn: node.callee.name },
					fix: (fixer) => fixer.replaceText(node.callee, `task.${node.callee.name}`),
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 18. valid-native-attribute (rtsgo native vs rbxts mode rule)
// ---------------------------------------------------------------------------

function canReceiveNativeAttribute(node) {
	if (!node) return false;
	if (node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration") {
		return canReceiveNativeAttribute(node.declaration);
	}
	if (isFunctionNode(node)) return true;
	if (node.type === "MethodDefinition") return true;
	if (node.type === "Property" && isFunctionNode(unwrapExpression(node.value))) return true;
	if (node.type === "PropertyDefinition" && isFunctionNode(unwrapExpression(node.value))) return true;
	if (node.type === "VariableDeclaration") {
		// rtsgo's native_directive.go checks VariableStatement leading comments
		// when a variable declaration's initializer is a function.
		return node.declarations.some((d) => isFunctionNode(unwrapExpression(d.init)));
	}
	return false;
}

export const validNativeAttribute = {
	meta: {
		type: "problem",
		docs: {
			description:
				"Validate Luau function attribute comments (`@native`, `@noinline`, `@checked`) for rtsgo",
			recommended: true,
		},
		schema: [
			{
				type: "object",
				additionalProperties: false,
				properties: {
					mode: {
						enum: ["rbxts", "native"],
						default: "rbxts",
					},
				},
			},
		],
		messages: {
			"ignored-in-rbxts":
				"Luau attribute `@{{attr}}` is ignored in rbxts mode; build with `--output-mode=native` to emit it.",
			"misplaced-attribute":
				"Luau attribute `@{{attr}}` only applies to functions (or variable declarations initialized to a function).",
			"duplicate-attribute": "Duplicate Luau attribute `@{{attr}}` on the same function.",
		},
	},
	create(context) {
		const sourceCode = getSourceCode(context);
		const { mode = "rbxts" } = context.options?.[0] ?? {};
		const checkedComments = new Set();

		function checkNode(node) {
			const comments = getLeadingComments(sourceCode, node);
			if (!comments || comments.length === 0) return;

			const seenOnNode = new Set();
			const validTarget = canReceiveNativeAttribute(node);

			for (const comment of comments) {
				if (checkedComments.has(comment)) continue;
				const attrs = extractLuauAttributesFromComment(comment);
				if (attrs.length === 0) continue;
				checkedComments.add(comment);

				for (const attr of attrs) {
					if (mode === "rbxts") {
						context.report({
							loc: comment.loc,
							messageId: "ignored-in-rbxts",
							data: { attr },
						});
						continue;
					}
					if (!validTarget) {
						context.report({
							loc: comment.loc,
							messageId: "misplaced-attribute",
							data: { attr },
						});
						continue;
					}
					if (seenOnNode.has(attr)) {
						context.report({
							loc: comment.loc,
							messageId: "duplicate-attribute",
							data: { attr },
						});
					} else {
						seenOnNode.add(attr);
					}
				}
			}
		}

		// Check top-level/block statements and class/object members.
		return {
			"Program > *": checkNode,
			"BlockStatement > *": checkNode,
			"TSModuleBlock > *": checkNode,
			"ClassBody > *": checkNode,
			"ObjectExpression > Property": checkNode,
		};
	},
};

// ---------------------------------------------------------------------------
// 19. no-untyped-native-params (rtsgo native mode NCG performance rule)
// ---------------------------------------------------------------------------

function hasNativeAttribute(sourceCode, fnNode) {
	const candidates = [fnNode];
	const parent = fnNode.parent;
	if (parent) {
		if (parent.type === "ExportNamedDeclaration" || parent.type === "ExportDefaultDeclaration") {
			candidates.push(parent);
		} else if (parent.type === "MethodDefinition" || parent.type === "Property" || parent.type === "PropertyDefinition") {
			candidates.push(parent);
		} else if (parent.type === "VariableDeclarator") {
			const varDecl = parent.parent;
			if (varDecl?.type === "VariableDeclaration") {
				candidates.push(varDecl);
				if (
					varDecl.parent?.type === "ExportNamedDeclaration" ||
					varDecl.parent?.type === "ExportDefaultDeclaration"
				) {
					candidates.push(varDecl.parent);
				}
			}
		}
	}
	for (const candidate of candidates) {
		for (const comment of getLeadingComments(sourceCode, candidate)) {
			if (extractLuauAttributesFromComment(comment).includes("native")) {
				return true;
			}
		}
	}
	return false;
}

function getParamAnnotationNode(param) {
	switch (param.type) {
		case "Identifier":
			return param.typeAnnotation;
		case "AssignmentPattern":
			return param.left?.typeAnnotation;
		case "RestElement":
			return param.typeAnnotation;
		case "TSParameterProperty":
			return getParamAnnotationNode(param.parameter);
		default:
			return param.typeAnnotation;
	}
}

export const noUntypedNativeParams = {
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Require explicit parameter type annotations on `@native` functions so Luau NCG can specialize tag checks",
			recommended: false,
		},
		schema: [],
		messages: {
			"missing-type-annotation":
				"Parameter in `@native` function lacks a type annotation; Luau native code generation skips tag checks only on typed primitive parameters.",
		},
	},
	create(context) {
		const sourceCode = getSourceCode(context);
		function checkFunction(node) {
			if (!hasNativeAttribute(sourceCode, node)) return;
			for (const param of node.params ?? []) {
				// `this` pseudo-parameter is erased in Luau.
				if (param.type === "Identifier" && param.name === "this") continue;
				if (!getParamAnnotationNode(param)) {
					context.report({
						node: param,
						messageId: "missing-type-annotation",
					});
				}
			}
		}
		return {
			FunctionDeclaration: checkFunction,
			FunctionExpression: checkFunction,
			ArrowFunctionExpression: checkFunction,
		};
	},
};

export const syntaxRules = {
	"no-any": noAny,
	"no-enum-merging": noEnumMerging,
	"no-export-assignment-let": noExportAssignmentLet,
	"no-for-in": noForIn,
	"no-function-expression-name": noFunctionExpressionName,
	"no-get-set": noGetSet,
	"no-implicit-self": noImplicitSelf,
	"no-invalid-identifier": noInvalidIdentifier,
	"no-namespace-merging": noNamespaceMerging,
	"no-null": noNull,
	"no-preceding-spread-element": noPrecedingSpreadElement,
	"no-private-identifier": noPrivateIdentifier,
	"no-unsupported-syntax": noUnsupportedSyntax,
	"no-untyped-native-params": noUntypedNativeParams,
	"no-user-defined-lua-tuple": noUserDefinedLuaTuple,
	"no-value-typeof": noValueTypeof,
	"prefer-get-players": preferGetPlayersSyntax,
	"prefer-task-library": preferTaskLibrary,
	"valid-native-attribute": validNativeAttribute,
};
