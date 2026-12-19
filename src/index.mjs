// Full ESLint v9 plugin entry point (19 syntax rules + 7 type-aware rules).
// Supports both rbxts mode and rtsgo --output-mode=native, plus typeAwareOnly
// presets designed to pair with oxlint without duplicating syntax rules.

import tsParser from "@typescript-eslint/parser";
import {
	NATIVE_SYNTAX_RULES,
	OXLINT_COMPAT_RULES,
	PLUGIN_NAME,
	PLUGIN_VERSION,
	RECOMMENDED_SYNTAX_RULES,
} from "./oxlint.mjs";
import { syntaxRules } from "./rules/syntax.mjs";
import { preferGetPlayers, typeAwareRules } from "./rules/type-aware.mjs";

export const TYPESCRIPT_FILES = ["**/*.?([cm])ts", "**/*.?([cm])tsx"];

export const rules = {
	...syntaxRules,
	...typeAwareRules,
	// Upgrade prefer-get-players with optional `validateType: true` support in ESLint.
	"prefer-get-players": preferGetPlayers,
};

export const meta = {
	name: PLUGIN_NAME,
	version: PLUGIN_VERSION,
};

export const RECOMMENDED_TYPE_AWARE_RULES = {
	"rtsgo/lua-truthiness": "error",
	"rtsgo/misleading-lua-tuple-checks": "error",
	"rtsgo/no-array-pairs": "error",
	"rtsgo/no-object-math": "error",
	"rtsgo/no-post-fix-new": "error",
	"rtsgo/size-method": "error",
};

export const TS_RECOMMENDED_COMPAT_RULES = {
	"@typescript-eslint/no-array-constructor": "off",
	"@typescript-eslint/no-namespace": "off",
	"@typescript-eslint/no-require-imports": "off",
	"@typescript-eslint/no-unused-vars": "off",
	"@typescript-eslint/triple-slash-reference": "off",
};

export const parser = {
	files: TYPESCRIPT_FILES,
	languageOptions: {
		parser: tsParser,
		parserOptions: {
			ecmaVersion: "latest",
			jsx: true,
			projectService: {
				allowDefaultProject: ["*.ts"],
				defaultProject: "./tsconfig.json",
			},
		},
	},
};

const syntaxParser = {
	files: TYPESCRIPT_FILES,
	languageOptions: {
		parser: tsParser,
		parserOptions: {
			ecmaVersion: "latest",
			jsx: true,
		},
	},
};

const plugin = {
	meta,
	rules,
};

export const configs = {
	eslintCompat: {
		name: "rtsgo/eslint-compat",
		files: TYPESCRIPT_FILES,
		rules: { ...OXLINT_COMPAT_RULES },
	},
	tsRecommendedCompat: {
		name: "rtsgo/ts-recommended-compat",
		files: TYPESCRIPT_FILES,
		rules: {
			...OXLINT_COMPAT_RULES,
			...TS_RECOMMENDED_COMPAT_RULES,
		},
	},
	// Full rbxts-mode ESLint preset (all syntax + type-aware rules).
	recommended: {
		name: "rtsgo/recommended",
		...parser,
		plugins: { [PLUGIN_NAME]: plugin },
		rules: {
			...OXLINT_COMPAT_RULES,
			...RECOMMENDED_SYNTAX_RULES,
			...RECOMMENDED_TYPE_AWARE_RULES,
		},
	},
	// Full native-mode ESLint preset (`rtsgo build --output-mode=native`).
	native: {
		name: "rtsgo/native",
		...parser,
		plugins: { [PLUGIN_NAME]: plugin },
		rules: {
			...OXLINT_COMPAT_RULES,
			...NATIVE_SYNTAX_RULES,
			...RECOMMENDED_TYPE_AWARE_RULES,
		},
	},
	// Type-aware rules only (pair with oxlint/recommended.json or oxlint/native.json).
	typeAwareOnly: {
		name: "rtsgo/type-aware-only",
		...parser,
		plugins: { [PLUGIN_NAME]: plugin },
		rules: {
			...RECOMMENDED_TYPE_AWARE_RULES,
		},
	},
	// Syntax rules only (rbxts mode, no TS projectService required).
	syntaxOnly: {
		name: "rtsgo/syntax-only",
		...syntaxParser,
		plugins: { [PLUGIN_NAME]: plugin },
		rules: {
			...OXLINT_COMPAT_RULES,
			...RECOMMENDED_SYNTAX_RULES,
		},
	},
	// Syntax rules only (native mode, no TS projectService required).
	nativeSyntaxOnly: {
		name: "rtsgo/native-syntax-only",
		...syntaxParser,
		plugins: { [PLUGIN_NAME]: plugin },
		rules: {
			...OXLINT_COMPAT_RULES,
			...NATIVE_SYNTAX_RULES,
		},
	},
};

export default {
	...plugin,
	configs,
	parser,
	TYPESCRIPT_FILES,
};
