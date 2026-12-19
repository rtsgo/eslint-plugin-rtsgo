import type { Linter } from "eslint";

export declare const TYPESCRIPT_FILES: string[];
export declare const meta: { name: "rtsgo"; version: string };
export declare const rules: Record<string, unknown>;
export declare const parser: Linter.Config;
export declare const RECOMMENDED_TYPE_AWARE_RULES: Linter.RulesRecord;
export declare const TS_RECOMMENDED_COMPAT_RULES: Linter.RulesRecord;

export declare const configs: {
	eslintCompat: Linter.Config;
	tsRecommendedCompat: Linter.Config;
	recommended: Linter.Config;
	native: Linter.Config;
	typeAwareOnly: Linter.Config;
	syntaxOnly: Linter.Config;
	nativeSyntaxOnly: Linter.Config;
};

declare const plugin: {
	meta: typeof meta;
	rules: typeof rules;
	configs: typeof configs;
	parser: typeof parser;
	TYPESCRIPT_FILES: typeof TYPESCRIPT_FILES;
};

export default plugin;
