// Type-aware rules for ESLint v9 (backed by @typescript-eslint/parser + TS 5/6).
// Never imported by src/oxlint.mjs.

import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { getSourceCode } from "../utils/ast.mjs";
import {
	getConstrainedTypeAtLocation,
	getParserServices,
	getRobloxDataTypeNameRecursive,
	isArrayType,
	isBuiltinSymbolLike,
	isEmptyStringType,
	isFunctionType,
	isIterableFunctionType,
	isMapType,
	isNumberLiteralType,
	isPossiblyType,
	isSetType,
	isStringType,
	isTypeReference,
	ts,
} from "../utils/types.mjs";
import { preferGetPlayersSyntax } from "./syntax.mjs";

// ---------------------------------------------------------------------------
// 1. lua-truthiness
// ---------------------------------------------------------------------------

export const luaTruthiness = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforces the use of Luau truthiness (disallow implicit falsy 0, NaN, and empty string checks)",
			recommended: true,
			requiresTypeChecking: true,
		},
		schema: [],
		messages: {
			"falsy-string-number-check":
				'0, NaN, and "" are falsy in TS but truthy in Luau. Use an explicit comparison (`!== 0`, `!== ""`, `!== undefined`) or disable `rtsgo/lua-truthiness` if intentional.',
		},
	},
	create(context) {
		const parserServices = getParserServices(context);

		function checkTruthy(node) {
			const type = getConstrainedTypeAtLocation(parserServices, node);
			const possiblyZero = isPossiblyType(type, (inner) => isNumberLiteralType(inner, 0));
			const possiblyEmptyString = isPossiblyType(type, (inner) => isEmptyStringType(inner));
			if (possiblyZero || possiblyEmptyString) {
				context.report({
					node,
					messageId: "falsy-string-number-check",
				});
			}
		}

		function checkTest({ test }) {
			if (test && test.type !== "LogicalExpression") {
				checkTruthy(test);
			}
		}

		return {
			ConditionalExpression: checkTest,
			DoWhileStatement: checkTest,
			ForStatement: checkTest,
			IfStatement: checkTest,
			WhileStatement: checkTest,
			LogicalExpression({ left, operator, parent, right }) {
				if (operator !== "??") {
					checkTruthy(left);
					return;
				}
				if (parent?.type === "IfStatement") {
					checkTruthy(right);
				}
			},
			'UnaryExpression[operator="!"]'({ argument }) {
				checkTruthy(argument);
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 2. misleading-lua-tuple-checks
// ---------------------------------------------------------------------------

function isLuaTuple(parserServices, node) {
	const { aliasSymbol } = getConstrainedTypeAtLocation(parserServices, node);
	return aliasSymbol?.escapedName?.toString() === "LuaTuple";
}

export const misleadingLuaTupleChecks = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow the use of LuaTuple in conditional expressions and non-destructured bindings",
			recommended: true,
			requiresTypeChecking: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"misleading-lua-tuple-check": "Unexpected LuaTuple in conditional expression. Add [0].",
			"lua-tuple-declaration": "Unexpected LuaTuple in declaration, use array destructuring.",
		},
	},
	create(context) {
		const parserServices = getParserServices(context);
		const sourceCode = getSourceCode(context);

		function checkLuaTupleUsage(node) {
			if (isLuaTuple(parserServices, node)) {
				context.report({
					node,
					messageId: "misleading-lua-tuple-check",
					fix: (fixer) => fixer.insertTextAfter(node, "[0]"),
				});
			}
		}

		function ensureArrayDestructuring(leftNode) {
			const tsNode = parserServices.esTreeNodeToTSNodeMap.get(leftNode);
			if (ts.isArrayBindingPattern(tsNode) || ts.isArrayLiteralExpression(tsNode)) return;
			context.report({
				node: leftNode,
				messageId: "lua-tuple-declaration",
				fix: (fixer) => {
					let replacement = `[${leftNode.name}]`;
					if (leftNode.typeAnnotation) {
						replacement += sourceCode.getText(leftNode.typeAnnotation);
					}
					return fixer.replaceText(leftNode, replacement);
				},
			});
		}

		function checkTest({ test }) {
			if (test && test.type !== "LogicalExpression") {
				checkLuaTupleUsage(test);
			}
		}

		return {
			'AssignmentExpression[operator="="][left.type="Identifier"]'(node) {
				if (!isLuaTuple(parserServices, node.left) && isLuaTuple(parserServices, node.right)) {
					ensureArrayDestructuring(node.left);
				}
			},
			ConditionalExpression: checkTest,
			DoWhileStatement: checkTest,
			IfStatement: checkTest,
			ForStatement: checkTest,
			WhileStatement: checkTest,
			ForOfStatement(node) {
				const rightNode = node.right;
				const type = getConstrainedTypeAtLocation(parserServices, rightNode);
				if (isIterableFunctionType(parserServices.program, type)) {
					if (!isTypeReference(type)) return;
					const checker = parserServices.program.getTypeChecker();
					const aliasSymbol = checker.getTypeArguments(type)[0]?.aliasSymbol;
					if (!aliasSymbol || aliasSymbol.escapedName.toString() !== "LuaTuple") return;
					if (node.left.type === "Identifier") {
						ensureArrayDestructuring(node.left);
						return;
					}
					if (node.left.type === "VariableDeclaration") {
						const decl = node.left.declarations[0];
						if (decl?.id?.type === "Identifier") {
							ensureArrayDestructuring(decl.id);
						}
					}
				} else {
					checkLuaTupleUsage(rightNode);
				}
			},
			LogicalExpression({ left, right }) {
				checkLuaTupleUsage(left);
				checkLuaTupleUsage(right);
			},
			'UnaryExpression[operator="!"]'({ argument }) {
				checkLuaTupleUsage(argument);
			},
			'VariableDeclarator[id.type="Identifier"]'(node) {
				if (node.init && isLuaTuple(parserServices, node.init)) {
					ensureArrayDestructuring(node.id);
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 3. no-array-pairs
// ---------------------------------------------------------------------------

export const noArrayPairs = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow usage of pairs() and ipairs() with Array<T>",
			recommended: true,
			requiresTypeChecking: true,
		},
		schema: [],
		messages: {
			"array-pairs-violation":
				"Do not use Array<T> with pairs(). Key values will not be shifted from 1-indexed to 0-indexed.",
			"array-ipairs-violation":
				"Do not use Array<T> with ipairs(). Key values will not be shifted from 1-indexed to 0-indexed.",
		},
	},
	create(context) {
		const parserServices = getParserServices(context);
		const checker = parserServices.program.getTypeChecker();
		return {
			'CallExpression[callee.name="ipairs"], CallExpression[callee.name="pairs"]'(node) {
				if (node.callee.type !== "Identifier" || !node.arguments[0]) return;
				const argType = getConstrainedTypeAtLocation(parserServices, node.arguments[0]);
				if (!isArrayType(checker, argType)) return;
				context.report({
					node,
					messageId:
						node.callee.name === "pairs" ? "array-pairs-violation" : "array-ipairs-violation",
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 4. no-object-math
// ---------------------------------------------------------------------------

const OPERATION_CONSTRAINTS = new Map([
	[
		"CFrame",
		new Map([
			["add", { acceptedTypes: ["Vector3"], allowSwapped: false }],
			["mul", { acceptedTypes: ["CFrame", "Vector3"], allowSwapped: false }],
			["sub", { acceptedTypes: ["Vector3"], allowSwapped: false }],
		]),
	],
	[
		"UDim2",
		new Map([
			["add", { acceptedTypes: "same", allowSwapped: false }],
			["sub", { acceptedTypes: "same", allowSwapped: false }],
		]),
	],
	[
		"UDim",
		new Map([
			["add", { acceptedTypes: "same", allowSwapped: false }],
			["sub", { acceptedTypes: "same", allowSwapped: false }],
		]),
	],
	[
		"Vector2",
		new Map([
			["add", { acceptedTypes: "same", allowSwapped: false }],
			["div", { acceptedTypes: ["Vector2", "number"], allowSwapped: false }],
			["mul", { acceptedTypes: ["Vector2", "number"], allowSwapped: true }],
			["sub", { acceptedTypes: "same", allowSwapped: false }],
		]),
	],
	[
		"Vector2int16",
		new Map([
			["add", { acceptedTypes: "same", allowSwapped: false }],
			["div", { acceptedTypes: "same", allowSwapped: false }],
			["mul", { acceptedTypes: "same", allowSwapped: false }],
			["sub", { acceptedTypes: "same", allowSwapped: false }],
		]),
	],
	[
		"Vector3",
		new Map([
			["add", { acceptedTypes: "same", allowSwapped: false }],
			["div", { acceptedTypes: ["Vector3", "number"], allowSwapped: false }],
			["mul", { acceptedTypes: ["Vector3", "number"], allowSwapped: true }],
			["sub", { acceptedTypes: "same", allowSwapped: false }],
		]),
	],
	[
		"Vector3int16",
		new Map([
			["add", { acceptedTypes: "same", allowSwapped: false }],
			["div", { acceptedTypes: "same", allowSwapped: false }],
			["mul", { acceptedTypes: "same", allowSwapped: false }],
			["sub", { acceptedTypes: "same", allowSwapped: false }],
		]),
	],
]);

const UNARY_NEGATION_SUPPORT = new Map([
	["CFrame", false],
	["UDim2", true],
	["UDim", true],
	["Vector2", true],
	["Vector2int16", true],
	["Vector3", true],
	["Vector3int16", true],
]);

const OP_TO_METHOD = new Map([
	["*", "mul"],
	["+", "add"],
	["-", "sub"],
	["/", "div"],
]);

const SAFE_OPERATORS = new Set(["===", "!=="]);

function checkMathConstraints(constraints, thisType, otherType, otherNode) {
	if (constraints.acceptedTypes === "same") {
		return otherType === thisType;
	}
	if (Array.isArray(constraints.acceptedTypes)) {
		const isNumericLit = otherNode.type === "Literal" && typeof otherNode.value === "number";
		if (constraints.acceptedTypes.includes("number") && (otherType === undefined || isNumericLit)) {
			return true;
		}
		return otherType !== undefined && constraints.acceptedTypes.includes(otherType);
	}
	return false;
}

function validateMathOperation(leftType, leftNode, operator, rightType, rightNode) {
	const method = OP_TO_METHOD.get(operator);
	if (!method) return { isValid: false };
	if (leftType !== undefined) {
		const constraints = OPERATION_CONSTRAINTS.get(leftType)?.get(method);
		if (constraints && checkMathConstraints(constraints, leftType, rightType, rightNode)) {
			return { dataType: leftType, isValid: true, shouldSwap: false };
		}
	}
	if (rightType !== undefined) {
		const constraints = OPERATION_CONSTRAINTS.get(rightType)?.get(method);
		if (
			constraints?.allowSwapped &&
			checkMathConstraints(constraints, rightType, leftType, leftNode)
		) {
			return { dataType: rightType, isValid: true, shouldSwap: true };
		}
	}
	return { isValid: false };
}

function getRobloxTypeName(node, parserServices) {
	const simple = getRobloxDataTypeNameRecursive(getConstrainedTypeAtLocation(parserServices, node));
	if (simple !== undefined) return simple;
	if (
		node.type === "CallExpression" &&
		node.callee.type === "MemberExpression" &&
		node.callee.property.type === "Identifier"
	) {
		const objType = getRobloxDataTypeNameRecursive(
			getConstrainedTypeAtLocation(parserServices, node.callee.object),
		);
		if (objType !== undefined && OPERATION_CONSTRAINTS.get(objType)?.has(node.callee.property.name)) {
			return objType;
		}
	}
	if (node.type === "BinaryExpression" && OP_TO_METHOD.has(node.operator)) {
		const res = validateMathOperation(
			getRobloxTypeName(node.left, parserServices),
			node.left,
			node.operator,
			getRobloxTypeName(node.right, parserServices),
			node.right,
		);
		if (res.isValid) return res.dataType;
	}
	return undefined;
}

export const noObjectMath = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce DataType math methods over operators",
			recommended: true,
			requiresTypeChecking: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"object-math-violation":
				"'{{operator}}' is not supported for Roblox DataType math operations. Use .{{method}}() instead.",
			"other-violation": "Cannot use {{operator}} on this Roblox Datatype.",
		},
	},
	create(context) {
		const parserServices = getParserServices(context);
		const sourceCode = getSourceCode(context);

		return {
			BinaryExpression(node) {
				const { left, operator, right } = node;
				if (SAFE_OPERATORS.has(operator)) return;
				const leftType = getRobloxTypeName(left, parserServices);
				const rightType = getRobloxTypeName(right, parserServices);
				if (leftType === undefined && rightType === undefined) return;

				const method = OP_TO_METHOD.get(operator);
				if (!method) {
					context.report({
						node,
						messageId: "other-violation",
						data: { operator },
					});
					return;
				}
				const validation = validateMathOperation(leftType, left, operator, rightType, right);
				if (!validation.isValid) {
					context.report({
						node,
						messageId: "other-violation",
						data: { operator },
					});
					return;
				}
				context.report({
					node,
					messageId: "object-math-violation",
					data: { operator, method },
					fix(fixer) {
						if (validation.shouldSwap) {
							return fixer.replaceTextRange(
								[left.range[0], right.range[1]],
								`${sourceCode.getText(right)}.${method}(${sourceCode.getText(left)})`,
							);
						}
						const between = sourceCode.text.slice(left.range[1], right.range[0]);
						if (between.includes(")") && between.includes(operator)) {
							const opIdx = between.indexOf(operator);
							const beforeOp = between.slice(0, opIdx).trimEnd();
							const afterOp = between.slice(opIdx + operator.length).trimStart();
							return [
								fixer.replaceTextRange(
									[left.range[1] + beforeOp.length, right.range[0] - afterOp.length],
									`.${method}(`,
								),
								fixer.insertTextAfter(right, ")"),
							];
						}
						return [
							fixer.replaceTextRange([left.range[1], right.range[0]], `.${method}(`),
							fixer.insertTextAfter(right, ")"),
						];
					},
				});
			},
			'UnaryExpression[operator="-"]'(node) {
				const argType = getRobloxTypeName(node.argument, parserServices);
				if (argType === undefined) return;
				if (UNARY_NEGATION_SUPPORT.get(argType)) {
					context.report({
						node,
						messageId: "object-math-violation",
						data: { operator: "-", method: "mul" },
						fix: (fixer) => fixer.replaceText(node, `${sourceCode.getText(node.argument)}.mul(-1)`),
					});
				} else {
					context.report({
						node,
						messageId: "other-violation",
						data: { operator: "-" },
					});
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 5. no-post-fix-new
// ---------------------------------------------------------------------------

export const noPostFixNew = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow .new() on objects without a .new() method",
			recommended: true,
			requiresTypeChecking: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"new-violation":
				"Calling .new() on objects without a .new() method is probably a mistake. Use `new X()` instead.",
		},
	},
	create(context) {
		const parserServices = getParserServices(context);
		const checker = parserServices.program.getTypeChecker();
		const sourceCode = getSourceCode(context);
		return {
			CallExpression(node) {
				const tsCallee = parserServices.esTreeNodeToTSNodeMap.get(node.callee);
				if (!ts.isPropertyAccessExpression(tsCallee) || tsCallee.name.text !== "new") return;
				const baseType = checker.getTypeAtLocation(tsCallee.expression);
				const newProp = baseType.getProperty("new");
				const hasNewMethod =
					newProp !== undefined &&
					isFunctionType(checker.getTypeOfSymbolAtLocation(newProp, tsCallee.expression));
				if (hasNewMethod) return;

				context.report({
					node,
					messageId: "new-violation",
					fix(fixer) {
						const accessNode = node.callee;
						const exprText = sourceCode.getText(accessNode.object);
						const argsText = sourceCode.text.slice(accessNode.range[1], node.range[1]);
						const simple =
							accessNode.object.type === "Identifier" ||
							(accessNode.object.type === "MemberExpression" && !accessNode.object.computed);
						const replaced = simple ? `new ${exprText}${argsText}` : `new (${exprText})${argsText}`;
						return fixer.replaceText(node, replaced);
					},
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 6. no-undeclared-scope
// ---------------------------------------------------------------------------

function buildAllowedScopes(typeRoots, baseDir) {
	const allowed = new Map();
	if (Array.isArray(typeRoots)) {
		for (const root of typeRoots) {
			const match = root.match(/@([^/\\]+)$/);
			if (match) {
				allowed.set(`@${match[1]}`, resolve(baseDir, root));
			}
		}
	}
	return allowed;
}

export const noUndeclaredScope = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce that only npm scopes listed in typeRoots can be imported",
			recommended: false,
			requiresTypeChecking: true,
		},
		schema: [],
		messages: {
			scopeNotFound: "Scope {{scope}} is declared in typeRoots but was not found at {{path}}.",
			undeclaredScope: "You can only use npm scopes that are listed in your typeRoots.",
		},
	},
	create(context) {
		const parserServices = getParserServices(context);
		const { configFilePath, typeRoots } = parserServices.program.getCompilerOptions();
		const cwd = context.cwd ?? context.getCwd?.() ?? process.cwd();
		const baseDir = typeof configFilePath === "string" ? dirname(configFilePath) : cwd;
		const allowedScopes = buildAllowedScopes(typeRoots, baseDir);

		function checkSource(node, source) {
			if (typeof source !== "string") return;
			const match = source.match(/^(@[^/]+)\//);
			if (!match) return;
			const scope = match[1];
			const scopePath = allowedScopes.get(scope);
			if (scopePath === undefined) {
				context.report({ node, messageId: "undeclaredScope" });
				return;
			}
			if (!existsSync(scopePath)) {
				context.report({
					node,
					messageId: "scopeNotFound",
					data: { scope, path: scopePath },
				});
			}
		}

		return {
			ExportAllDeclaration(node) {
				checkSource(node, node.source?.value);
			},
			ExportNamedDeclaration(node) {
				if (node.source) checkSource(node, node.source.value);
			},
			ImportDeclaration(node) {
				checkSource(node, node.source?.value);
			},
			ImportExpression(node) {
				if (node.source?.type === "Literal") {
					checkSource(node, node.source.value);
				}
			},
		};
	},
};

// ---------------------------------------------------------------------------
// 7. size-method
// ---------------------------------------------------------------------------

export const sizeMethod = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce use of .size() instead of .length or .size property",
			recommended: true,
			requiresTypeChecking: true,
		},
		fixable: "code",
		schema: [],
		messages: {
			"use-size-method": "Use .size() instead of .length or .size property for Roblox compatibility.",
		},
	},
	create(context) {
		const parserServices = getParserServices(context);
		const checker = parserServices.program.getTypeChecker();
		const sourceCode = getSourceCode(context);
		return {
			MemberExpression(node) {
				if (
					node.computed ||
					node.property?.type !== "Identifier" ||
					(node.property.name !== "length" && node.property.name !== "size")
				) {
					return;
				}
				if (node.parent?.type === "CallExpression" && node.parent.callee === node) return;
				const type = getConstrainedTypeAtLocation(parserServices, node.object);
				const prop = node.property.name;
				const match =
					prop === "length"
						? isStringType(type) || isArrayType(checker, type)
						: isMapType(parserServices.program, type) || isSetType(parserServices.program, type);
				if (!match) return;
				context.report({
					node: node.property,
					messageId: "use-size-method",
					fix: (fixer) => fixer.replaceText(node, `${sourceCode.getText(node.object)}.size()`),
				});
			},
		};
	},
};

// ---------------------------------------------------------------------------
// prefer-get-players (ESLint version supporting optional validateType: true)
// ---------------------------------------------------------------------------

export const preferGetPlayers = {
	...preferGetPlayersSyntax,
	create(context) {
		const { validateType = false } = context.options?.[0] ?? {};
		if (!validateType) {
			return preferGetPlayersSyntax.create(context);
		}
		const parserServices = getParserServices(context);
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
				const type = getConstrainedTypeAtLocation(parserServices, callee.object);
				if (!isBuiltinSymbolLike(parserServices.program, type, ["Players"])) return;
				if (!type.getProperty("GetPlayers")) return;
				context.report({
					node,
					messageId: "get-players-children-violation",
					fix: (fixer) => fixer.replaceText(callee.property, "GetPlayers"),
				});
			},
		};
	},
};

export const typeAwareRules = {
	"lua-truthiness": luaTruthiness,
	"misleading-lua-tuple-checks": misleadingLuaTupleChecks,
	"no-array-pairs": noArrayPairs,
	"no-object-math": noObjectMath,
	"no-post-fix-new": noPostFixNew,
	"no-undeclared-scope": noUndeclaredScope,
	"size-method": sizeMethod,
};
