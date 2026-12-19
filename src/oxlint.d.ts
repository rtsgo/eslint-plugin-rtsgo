export declare const PLUGIN_NAME: "rtsgo";
export declare const PLUGIN_VERSION: string;
export declare const OXLINT_COMPAT_RULES: Record<string, unknown>;
export declare const RECOMMENDED_SYNTAX_RULES: Record<string, unknown>;
export declare const NATIVE_SYNTAX_RULES: Record<string, unknown>;
export declare const meta: { name: string; version: string };
export declare const rules: Record<string, unknown>;

declare const plugin: {
	meta: typeof meta;
	rules: typeof rules;
};

export default plugin;
