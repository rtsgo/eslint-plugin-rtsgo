// Zero-dependency oxlint JS plugin entry point.
// Exports all 19 syntax-only rules for rtsgo (both rbxts and native modes).
// Never imports typescript, eslint, or @typescript-eslint/*.

import { syntaxRules } from "./rules/syntax.mjs";

export const PLUGIN_NAME = "rtsgo";
export const PLUGIN_VERSION = "0.1.0";

export const OXLINT_COMPAT_RULES = {
	eqeqeq: "error",
	"no-debugger": "error",
	"no-labels": "error",
	"no-sequences": "error",
	"no-sparse-arrays": "warn",
	"no-var": "error",
	"no-void": "error",
	"no-with": "error",
	"prefer-rest-params": "error",
};

export const RECOMMENDED_SYNTAX_RULES = {
	"rtsgo/no-any": "error",
	"rtsgo/no-enum-merging": "error",
	"rtsgo/no-export-assignment-let": "error",
	"rtsgo/no-for-in": "error",
	"rtsgo/no-function-expression-name": "error",
	"rtsgo/no-get-set": "error",
	"rtsgo/no-invalid-identifier": "error",
	"rtsgo/no-namespace-merging": "error",
	"rtsgo/no-null": "error",
	"rtsgo/no-preceding-spread-element": "error",
	"rtsgo/no-private-identifier": "error",
	"rtsgo/no-unsupported-syntax": "error",
	"rtsgo/no-user-defined-lua-tuple": "error",
	"rtsgo/no-value-typeof": "error",
	"rtsgo/prefer-task-library": "error",
	"rtsgo/valid-native-attribute": ["warn", { mode: "rbxts" }],
};

export const NATIVE_SYNTAX_RULES = {
	...RECOMMENDED_SYNTAX_RULES,
	"rtsgo/valid-native-attribute": ["error", { mode: "native" }],
	"rtsgo/no-untyped-native-params": "warn",
};

export const rules = syntaxRules;

export const meta = {
	name: PLUGIN_NAME,
	version: PLUGIN_VERSION,
};

const plugin = {
	meta,
	rules,
};

export default plugin;
