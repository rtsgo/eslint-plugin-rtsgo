import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import tsParser from "@typescript-eslint/parser";
import { ESLint, RuleTester } from "eslint";
import plugin from "../src/index.mjs";

const { configs, rules } = plugin;

let fixtureDir;
let fixtureFile;

const AMBIENT_TYPES = `
declare type LuaTuple<T extends ReadonlyArray<unknown>> = T & { readonly __nominal_LuaTuple: unique symbol };
declare interface IterableFunction<T> { (): T; }
declare interface ReadonlyArray<T> { size(): number; readonly length: number; }
declare interface Array<T> extends ReadonlyArray<T> { size(): number; length: number; }
declare interface String { size(): number; readonly length: number; }
declare interface Map<K, V> { size(): number; readonly size: number; }
declare interface Set<T> { size(): number; readonly size: number; }
declare function pairs<T>(t: T): IterableFunction<LuaTuple<[unknown, unknown]>>;
declare function ipairs<T>(t: T): IterableFunction<LuaTuple<[number, unknown]>>;
declare class Vector3 {
	constructor(x?: number, y?: number, z?: number);
	add(other: Vector3): Vector3;
	sub(other: Vector3): Vector3;
	mul(other: Vector3 | number): Vector3;
	div(other: Vector3 | number): Vector3;
}
declare class CFrame {
	constructor();
	add(other: Vector3): CFrame;
	mul(other: CFrame | Vector3): CFrame;
}
declare class Part {
	constructor();
}
declare class HasNewMethod {
	static new(): HasNewMethod;
}
declare interface Players {
	GetChildren(): Array<unknown>;
	GetPlayers(): Array<unknown>;
}
declare const PlayersService: Players;
`;

before(() => {
	fixtureDir = mkdtempSync(join(tmpdir(), "rtsgo-eslint-"));
	mkdirSync(join(fixtureDir, "node_modules", "@rbxts"), { recursive: true });
	writeFileSync(
		join(fixtureDir, "tsconfig.json"),
		JSON.stringify({
			compilerOptions: {
				strict: true,
				target: "ESNext",
				module: "CommonJS",
				noLib: false,
				typeRoots: ["node_modules/@rbxts"],
			},
			include: ["**/*.ts"],
		}),
	);
	writeFileSync(join(fixtureDir, "globals.d.ts"), AMBIENT_TYPES);
	fixtureFile = join(fixtureDir, "file.ts");
	writeFileSync(fixtureFile, "export {};\n");
});

after(() => {
	if (fixtureDir) {
		rmSync(fixtureDir, { recursive: true, force: true });
	}
});

function createTypedTester() {
	return new RuleTester({
		languageOptions: {
			parser: tsParser,
			parserOptions: {
				ecmaVersion: "latest",
				sourceType: "module",
				project: join(fixtureDir, "tsconfig.json"),
				tsconfigRootDir: fixtureDir,
			},
		},
	});
}

function withFile(entry) {
	return typeof entry === "string"
		? { code: entry, filename: fixtureFile }
		: { ...entry, filename: fixtureFile };
}

function runTypedRule(name, cases) {
	describe(`type-aware rule: ${name}`, () => {
		it("passes RuleTester cases", () => {
			createTypedTester().run(name, rules[name], {
				valid: cases.valid.map(withFile),
				invalid: cases.invalid.map(withFile),
			});
		});
	});
}

runTypedRule("lua-truthiness", {
	valid: [
		"declare const b: boolean; if (b) {}",
		"declare const n: number; if (n !== 0) {}",
		"declare const s: string; if (s !== '') {}",
		"declare const x: number | undefined; const y = x ?? 1;",
	],
	invalid: [
		{
			code: "declare const n: number; if (n) {}",
			errors: [{ messageId: "falsy-string-number-check" }],
		},
		{
			code: "declare const s: string; const ok = !s;",
			errors: [{ messageId: "falsy-string-number-check" }],
		},
		{
			code: "declare const n: number; const x = n && 1;",
			errors: [{ messageId: "falsy-string-number-check" }],
		},
	],
});

runTypedRule("misleading-lua-tuple-checks", {
	valid: [
		"declare function f(): LuaTuple<[boolean, string]>; const [ok, msg] = f(); if (ok) {}",
		"declare function f(): LuaTuple<[boolean, string]>; if (f()[0]) {}",
	],
	invalid: [
		{
			code: "declare function f(): LuaTuple<[boolean, string]>; if (f()) {}",
			output: "declare function f(): LuaTuple<[boolean, string]>; if (f()[0]) {}",
			errors: [{ messageId: "misleading-lua-tuple-check" }],
		},
		{
			code: "declare function f(): LuaTuple<[boolean, string]>; const res = f();",
			output: "declare function f(): LuaTuple<[boolean, string]>; const [res] = f();",
			errors: [{ messageId: "lua-tuple-declaration" }],
		},
	],
});

runTypedRule("no-array-pairs", {
	valid: ["declare const obj: Record<string, number>; pairs(obj);"],
	invalid: [
		{
			code: "declare const arr: number[]; pairs(arr);",
			errors: [{ messageId: "array-pairs-violation" }],
		},
		{
			code: "declare const arr: number[]; ipairs(arr);",
			errors: [{ messageId: "array-ipairs-violation" }],
		},
	],
});

runTypedRule("no-object-math", {
	valid: [
		"declare const a: Vector3; declare const b: Vector3; a.add(b);",
		"declare const a: Vector3; declare const b: Vector3; const same = a === b;",
	],
	invalid: [
		{
			code: "declare const a: Vector3; declare const b: Vector3; const c = a + b;",
			output: "declare const a: Vector3; declare const b: Vector3; const c = a.add(b);",
			errors: [{ messageId: "object-math-violation" }],
		},
		{
			code: "declare const a: Vector3; const c = 2 * a;",
			output: "declare const a: Vector3; const c = a.mul(2);",
			errors: [{ messageId: "object-math-violation" }],
		},
		{
			code: "declare const a: Vector3; const c = -a;",
			output: "declare const a: Vector3; const c = a.mul(-1);",
			errors: [{ messageId: "object-math-violation" }],
		},
		{
			code: "declare const c: CFrame; const neg = -c;",
			errors: [{ messageId: "other-violation" }],
		},
	],
});

runTypedRule("no-post-fix-new", {
	valid: ["new Part();", "HasNewMethod.new();"],
	invalid: [
		{
			code: "Part.new();",
			output: "new Part();",
			errors: [{ messageId: "new-violation" }],
		},
	],
});

runTypedRule("no-undeclared-scope", {
	valid: ['import "./local";', 'import "@rbxts/services";'],
	invalid: [
		{
			code: 'import "@flamework/core";',
			errors: [{ messageId: "undeclaredScope" }],
		},
	],
});

runTypedRule("size-method", {
	valid: [
		"declare const arr: number[]; arr.size();",
		"declare const m: Map<string, number>; m.size();",
	],
	invalid: [
		{
			code: "declare const arr: number[]; const n = arr.length;",
			output: "declare const arr: number[]; const n = arr.size();",
			errors: [{ messageId: "use-size-method" }],
		},
		{
			code: "declare const s: string; const n = s.length;",
			output: "declare const s: string; const n = s.size();",
			errors: [{ messageId: "use-size-method" }],
		},
		{
			code: "declare const m: Map<string, number>; const n = m.size;",
			output: "declare const m: Map<string, number>; const n = m.size();",
			errors: [{ messageId: "use-size-method" }],
		},
	],
});

runTypedRule("prefer-get-players", {
	valid: [
		{
			code: "PlayersService.GetPlayers();",
			options: [{ validateType: true }],
		},
	],
	invalid: [
		{
			code: "PlayersService.GetChildren();",
			output: "PlayersService.GetPlayers();",
			options: [{ validateType: true }],
			errors: [{ messageId: "get-players-children-violation" }],
		},
	],
});

describe("ESLint flat config presets", () => {
	it("native preset enables valid-native-attribute in native mode and type-aware rules", async () => {
		const eslint = new ESLint({
			cwd: fixtureDir,
			overrideConfigFile: true,
			overrideConfig: [
				{
					...configs.native,
					languageOptions: {
						...configs.native.languageOptions,
						parserOptions: {
							project: join(fixtureDir, "tsconfig.json"),
							tsconfigRootDir: fixtureDir,
						},
					},
				},
			],
		});
		const code = `
/** @native */
export function fast(n: number) {
	if (n) return n;
	return 0;
}
`;
		const [result] = await eslint.lintText(code, { filePath: fixtureFile });
		const ruleIds = result.messages.map((m) => m.ruleId);
		assert.deepEqual(ruleIds, ["rtsgo/lua-truthiness"]);
	});

	it("typeAwareOnly preset runs only type-aware rules (no syntax duplicates)", async () => {
		const eslint = new ESLint({
			cwd: fixtureDir,
			overrideConfigFile: true,
			overrideConfig: [
				{
					...configs.typeAwareOnly,
					languageOptions: {
						...configs.typeAwareOnly.languageOptions,
						parserOptions: {
							project: join(fixtureDir, "tsconfig.json"),
							tsconfigRootDir: fixtureDir,
						},
					},
				},
			],
		});
		const code = `
export const x = null;
declare const n: number;
if (n) {}
`;
		const [result] = await eslint.lintText(code, { filePath: fixtureFile });
		const ruleIds = result.messages.map((m) => m.ruleId);
		assert.deepEqual(ruleIds, ["rtsgo/lua-truthiness"]);
	});
});
