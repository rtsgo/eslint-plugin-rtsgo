import { describe, it } from "node:test";
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import oxlintPlugin from "../src/oxlint.mjs";

const { rules } = oxlintPlugin;

const tester = new RuleTester({
	languageOptions: {
		parser: tsParser,
		parserOptions: {
			ecmaVersion: "latest",
			sourceType: "module",
			jsx: true,
		},
	},
});

function runRule(name, cases) {
	describe(`syntax rule: ${name}`, () => {
		it("passes RuleTester cases", () => {
			tester.run(name, rules[name], cases);
		});
	});
}

runRule("no-any", {
	valid: [
		"const x: unknown = 1;",
		"type K = keyof any;",
	],
	invalid: [
		{
			code: "const x: any = 1;",
			output: "const x: unknown = 1;",
			errors: [
				{
					messageId: "any-violation",
					suggestions: [
						{
							messageId: "suggest-unknown",
							output: "const x: unknown = 1;",
						},
					],
				},
			],
		},
		{
			code: "const x: any = 1;",
			options: [{ fixToUnknown: false }],
			output: null,
			errors: [
				{
					messageId: "any-violation",
					suggestions: [
						{
							messageId: "suggest-unknown",
							output: "const x: unknown = 1;",
						},
					],
				},
			],
		},
	],
});

runRule("no-null", {
	valid: ["const x = undefined;", "type T = string | undefined;"],
	invalid: [
		{
			code: "const x = null;",
			output: "const x = undefined;",
			errors: [{ messageId: "null-violation" }],
		},
		{
			code: "type T = string | null;",
			output: "type T = string | undefined;",
			errors: [{ messageId: "null-violation" }],
		},
	],
});

runRule("no-for-in", {
	valid: ["for (const x of arr) {}"],
	invalid: [
		{
			code: "for (const k in obj) {}",
			output: "for (const k of obj) {}",
			errors: [{ messageId: "for-in-violation" }],
		},
	],
});

runRule("no-get-set", {
	valid: ["class Foo { getValue() { return 1; } }"],
	invalid: [
		{
			code: "class Foo { get value() { return 1; } }",
			output: "class Foo { getvalue() { return 1; } }",
			errors: [{ messageId: "get-set-violation" }],
		},
		{
			code: "const o = { set x(v: number) {} };",
			output: "const o = { setx(v: number) {} };",
			errors: [{ messageId: "get-set-violation" }],
		},
	],
});

runRule("no-private-identifier", {
	valid: ["class Foo { private x = 1; }"],
	invalid: [
		{
			code: "class Foo { #x = 1; }",
			output: "class Foo { private x = 1; }",
			errors: [{ messageId: "private-identifier-violation" }],
		},
	],
});

runRule("no-value-typeof", {
	valid: ["type T = typeof x;", "typeIs(x, 'number');"],
	invalid: [
		{
			code: "const t = typeof x;",
			errors: [{ messageId: "typeof-value-violation" }],
		},
	],
});

runRule("no-preceding-spread-element", {
	valid: [
		"fn(1, ...rest);",
		"const arr = [...a, ...b];",
		"const obj = { ...a, x: 1 };",
		"new Foo(1, ...rest);",
	],
	invalid: [
		{
			code: "fn(...a, 1);",
			errors: [{ messageId: "preceding-rest-violation" }],
		},
		{
			code: "new Foo(...a, ...b);",
			errors: [{ messageId: "preceding-rest-violation" }],
		},
	],
});

runRule("no-unsupported-syntax", {
	valid: ["const x = 1;", "const [a, b] = arr;"],
	invalid: [
		{ code: "const g = globalThis;", errors: [{ messageId: "global-this-violation" }] },
		{ code: "loop: while (true) { break loop; }", errors: [{ messageId: "label-violation" }] },
		{ code: "const r = /abc/;", errors: [{ messageId: "regex-literal-violation" }] },
		{ code: "const p = Foo.prototype;", errors: [{ messageId: "prototype-violation" }] },
		{ code: "const [a, ...rest] = arr;", errors: [{ messageId: "spread-destructuring-violation" }] },
		{ code: "const { a, ...rest } = obj;", errors: [{ messageId: "spread-destructuring-violation" }] },
	],
});

runRule("no-implicit-self", {
	valid: ["obj.method();", "label: while (true) {}"],
	invalid: [
		{
			code: "obj:method();",
			output: "obj.method();",
			errors: [{ messageId: "violation" }],
		},
	],
});

runRule("no-invalid-identifier", {
	valid: [
		"const ok = 1;",
		"import { math } from './lib';",
		"declare const game: unknown;",
	],
	invalid: [
		{ code: "const local = 1;", errors: [{ messageId: "invalid-identifier" }] },
		{ code: "const TS = 1;", errors: [{ messageId: "reserved-identifier" }] },
		{ code: "const $bad = 1;", errors: [{ messageId: "invalid-characters" }] },
		{ code: "import { x as end } from './lib';", errors: [{ messageId: "invalid-identifier" }] },
	],
});

runRule("no-enum-merging", {
	valid: ["enum A { X, Y }"],
	invalid: [
		{
			code: "enum A { X }\nenum A { Y }",
			errors: [
				{ messageId: "enum-merging-violation" },
				{ messageId: "enum-merging-violation" },
			],
		},
	],
});

runRule("no-namespace-merging", {
	valid: [
		"namespace N { export const x = 1; }",
		"namespace T { export type A = number; }\nnamespace T { export interface B {} }",
	],
	invalid: [
		{
			code: "namespace N { export const a = 1; }\nnamespace N { export const b = 2; }",
			errors: [
				{ messageId: "namespace-merging-violation" },
				{ messageId: "namespace-merging-violation" },
			],
		},
	],
});

runRule("no-export-assignment-let", {
	valid: ["const x = 1;\nexport = x;"],
	invalid: [
		{
			code: "let x = 1;\nexport = x;",
			errors: [{ messageId: "export-violation" }],
		},
	],
});

runRule("no-function-expression-name", {
	valid: ["const f = function () {};", "function named() {}"],
	invalid: [
		{
			code: "const f = function foo() { return 1; };",
			output: "const f = function() { return 1; };",
			errors: [{ messageId: "function-expression-violation" }],
		},
		{
			code: "const f = function foo(): number { return foo(); };",
			output: null,
			errors: [{ messageId: "function-expression-violation" }],
		},
	],
});

runRule("no-user-defined-lua-tuple", {
	valid: [
		"declare function f(): LuaTuple<[number, string]>;",
		{
			code: "const x = $tuple(1, 2);",
			options: [{ allowTupleMacro: true }],
		},
	],
	invalid: [
		{
			code: "const x = $tuple(1, 2);",
			output: "const x = [1, 2];",
			errors: [{ messageId: "tuple-macro-violation" }],
		},
		{
			code: "function f(): LuaTuple<[number, string]> { return [1, 'a'] as never; }",
			output: "function f(): [number, string] { return [1, 'a'] as never; }",
			errors: [{ messageId: "lua-tuple-violation" }],
		},
	],
});

runRule("prefer-get-players", {
	valid: ["Players.GetPlayers();", "workspace.GetChildren();"],
	invalid: [
		{
			code: "Players.GetChildren();",
			output: "Players.GetPlayers();",
			errors: [{ messageId: "get-players-children-violation" }],
		},
	],
});

runRule("prefer-task-library", {
	valid: ["task.wait(1);", "task.spawn(fn);", "task.delay(1, fn);"],
	invalid: [
		{
			code: "wait(1);",
			output: "task.wait(1);",
			errors: [{ messageId: "prefer-task-library" }],
		},
		{
			code: "spawn(fn);",
			output: "task.spawn(fn);",
			errors: [{ messageId: "prefer-task-library" }],
		},
		{
			code: "delay(1, fn);",
			output: "task.delay(1, fn);",
			errors: [{ messageId: "prefer-task-library" }],
		},
	],
});

runRule("valid-native-attribute", {
	valid: [
		{
			code: "/** @native */\nexport function fib(n: number) { return n; }",
			options: [{ mode: "native" }],
		},
		{
			code: "// @noinline\nconst step = (x: number) => x + 1;",
			options: [{ mode: "native" }],
		},
		{
			code: "/** @deprecated use foo */\nexport function old() {}",
			options: [{ mode: "rbxts" }],
		},
	],
	invalid: [
		{
			code: "/** @native */\nexport function fib(n: number) { return n; }",
			options: [{ mode: "rbxts" }],
			errors: [{ messageId: "ignored-in-rbxts" }],
		},
		{
			code: "/** @native */\nexport const value = 42;",
			options: [{ mode: "native" }],
			errors: [{ messageId: "misplaced-attribute" }],
		},
		{
			code: "/** @native @native */\nexport function dup(n: number) { return n; }",
			options: [{ mode: "native" }],
			errors: [{ messageId: "duplicate-attribute" }],
		},
	],
});

runRule("no-untyped-native-params", {
	valid: [
		"function plain(x) { return x; }",
		"/** @native */\nfunction typed(a: number, b: number) { return a + b; }",
		"/** @native */\nfunction withThis(this: void, a: number) { return a; }",
	],
	invalid: [
		{
			code: "/** @native */\nfunction fast(a, b: number) { return a; }",
			errors: [{ messageId: "missing-type-annotation" }],
		},
		{
			code: "// @native\nconst add = (a, b) => a;",
			errors: [
				{ messageId: "missing-type-annotation" },
				{ messageId: "missing-type-annotation" },
			],
		},
	],
});
