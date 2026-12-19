// TypeScript type-checker utilities for ESLint type-aware rules.
// Only imported by src/index.mjs (ESLint entry), NEVER by src/oxlint.mjs.

import ts from "typescript";
import { getSourceCode } from "./ast.mjs";

export const ROBLOX_MATH_TYPES = new Set([
	"CFrame",
	"UDim",
	"UDim2",
	"Vector2",
	"Vector2int16",
	"Vector3",
	"Vector3int16",
]);

export function getParserServices(context) {
	const sourceCode = getSourceCode(context);
	const services = sourceCode.parserServices ?? context.parserServices;
	if (!services || !services.program || !services.esTreeNodeToTSNodeMap) {
		throw new Error(
			"This rule requires type information. Configure `@typescript-eslint/parser` with `parserOptions.projectService: true` (or use `eslint-plugin-rtsgo` configs.recommended / configs.typeAwareOnly).",
		);
	}
	return services;
}

export function getConstrainedTypeAtLocation(parserServices, node) {
	const tsNode = parserServices.esTreeNodeToTSNodeMap.get(node);
	const checker = parserServices.program.getTypeChecker();
	const type = checker.getTypeAtLocation(tsNode);
	return checker.getBaseConstraintOfType(type) ?? type;
}

export function isTypeFlagSet(type, flags) {
	return (type.flags & flags) !== 0;
}

export function isTypeRecursive(type, predicate) {
	if (type.isUnionOrIntersection()) {
		return type.types.some((inner) => isTypeRecursive(inner, predicate));
	}
	return predicate(type);
}

export function isUnconstrainedType(type) {
	return isTypeFlagSet(type, ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.TypeVariable);
}

export function isDefinedType(type) {
	return (
		type.flags === ts.TypeFlags.Object &&
		type.getProperties().length === 0 &&
		type.getCallSignatures().length === 0 &&
		type.getConstructSignatures().length === 0 &&
		type.getNumberIndexType() === undefined &&
		type.getStringIndexType() === undefined
	);
}

export function isNumberType(type) {
	return isTypeFlagSet(type, ts.TypeFlags.NumberLike);
}

export function isNumberLiteralType(type, value) {
	if (type.isNumberLiteral()) return type.value === value;
	return isNumberType(type);
}

export function isStringType(type) {
	return isTypeFlagSet(type, ts.TypeFlags.StringLike);
}

export function isEmptyStringType(type) {
	if (type.isStringLiteral()) return type.value === "";
	return isStringType(type);
}

export function isPossiblyType(type, callback) {
	const base = type.getConstraint?.() ?? type;
	return isTypeRecursive(base, (inner) => {
		return isUnconstrainedType(inner) || isDefinedType(inner) || callback(inner);
	});
}

export function isArrayType(checker, type) {
	return isTypeRecursive(type, (inner) => checker.isArrayLikeType(inner) && !isUnconstrainedType(inner));
}

export function isFunctionType(type) {
	return isTypeFlagSet(type, ts.TypeFlags.Object) && type.getCallSignatures().length > 0;
}

export function isTypeReference(type) {
	return (
		isTypeFlagSet(type, ts.TypeFlags.Object) &&
		((type.objectFlags ?? 0) & ts.ObjectFlags.Reference) !== 0
	);
}

function symbolMatchesBuiltin(program, symbol, nameSet) {
	if (!symbol) return false;
	const name = symbol.getName();
	if (!nameSet.has(name)) return false;
	const decls = symbol.getDeclarations();
	if (!decls || decls.length === 0) return true;
	return decls.some((decl) => {
		const sf = decl.getSourceFile();
		return sf.isDeclarationFile || program.isSourceFileDefaultLibrary(sf);
	});
}

export function isBuiltinSymbolLike(program, type, names) {
	const nameSet = new Set(names);
	return isTypeRecursive(type, (inner) => {
		return (
			symbolMatchesBuiltin(program, inner.getSymbol(), nameSet) ||
			symbolMatchesBuiltin(program, inner.aliasSymbol, nameSet)
		);
	});
}

export function isIterableFunctionType(program, type) {
	return isBuiltinSymbolLike(program, type, ["IterableFunction"]);
}

export function isMapType(program, type) {
	return isBuiltinSymbolLike(program, type, ["Map", "ReadonlyMap", "WeakMap"]);
}

export function isSetType(program, type) {
	return isBuiltinSymbolLike(program, type, ["Set", "ReadonlySet", "WeakSet"]);
}

export function getRobloxDataTypeNameRecursive(type) {
	let found;
	isTypeRecursive(type, (inner) => {
		const symbol = inner.getSymbol();
		if (!symbol) return false;
		const name = symbol.getName();
		if (ROBLOX_MATH_TYPES.has(name)) {
			found = name;
			return true;
		}
		return false;
	});
	return found;
}

export { ts };
