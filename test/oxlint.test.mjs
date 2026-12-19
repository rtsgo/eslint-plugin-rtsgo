import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const oxlintEntry = join(pkgRoot, "src", "oxlint.mjs");
const oxlintBin = join(
	pkgRoot,
	"node_modules",
	".bin",
	process.platform === "win32" ? "oxlint.cmd" : "oxlint",
);

function runOxlint(presetFile, code) {
	const dir = mkdtempSync(join(tmpdir(), "rtsgo-oxlint-"));
	try {
		const preset = JSON.parse(readFileSync(join(pkgRoot, "oxlint", presetFile), "utf8"));
		// Point jsPlugins at the local source entry so the test works without publishing.
		preset.jsPlugins = [oxlintEntry];
		const configPath = join(dir, ".oxlintrc.json");
		const filePath = join(dir, "sample.ts");
		writeFileSync(configPath, JSON.stringify(preset, null, 2));
		writeFileSync(filePath, code);

		let stdout = "";
		try {
			stdout = execFileSync(oxlintBin, ["-c", configPath, "--format", "json", filePath], {
				encoding: "utf8",
				shell: process.platform === "win32",
			});
		} catch (err) {
			if (typeof err.stdout === "string" && err.stdout.trim() !== "") {
				stdout = err.stdout;
			} else {
				throw new Error(`oxlint failed: ${err.stderr || err.message}`);
			}
		}
		const parsed = JSON.parse(stdout);
		return parsed.diagnostics ?? [];
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe("oxlint integration", () => {
	it("runs recommended (rbxts mode) syntax rules via jsPlugins", () => {
		const diagnostics = runOxlint(
			"recommended.json",
			`
/** @native */
export function fib(n: number) {
	const x = null;
	wait(1);
	return [x, n];
}
`,
		);
		const codes = new Set(diagnostics.map((d) => d.code));
		assert.ok(codes.has("rtsgo(no-null)"), `expected no-null, got ${[...codes]}`);
		assert.ok(
			codes.has("rtsgo(prefer-task-library)"),
			`expected prefer-task-library, got ${[...codes]}`,
		);
		assert.ok(
			codes.has("rtsgo(valid-native-attribute)"),
			`expected valid-native-attribute warning in rbxts mode, got ${[...codes]}`,
		);
	});

	it("runs native mode preset: allows valid @native and flags misplaced/untyped params", () => {
		const diagnostics = runOxlint(
			"native.json",
			`
/** @native */
export function good(n: number) {
	return n + 1;
}

/** @native */
export function untyped(a) {
	return a;
}

/** @native */
export const badTarget = 123;
`,
		);
		const codes = diagnostics.map((d) => d.code);
		assert.ok(
			codes.includes("rtsgo(no-untyped-native-params)"),
			`expected no-untyped-native-params, got ${codes}`,
		);
		assert.ok(
			codes.includes("rtsgo(valid-native-attribute)"),
			`expected valid-native-attribute for badTarget, got ${codes}`,
		);
		// Ensure `good` was NOT flagged.
		assert.equal(codes.length, 2, `unexpected diagnostics: ${JSON.stringify(diagnostics)}`);
	});

	it("exercises all recommended syntax rules cleanly in oxlint", () => {
		const diagnostics = runOxlint(
			"recommended.json",
			`
const a: any = null;
for (const k in a) {}
const fn = function named() { return 1; };
class Box {
	#secret = 1;
	get val() { return 1; }
}
const local = 1;
enum E { A }
enum E { B }
namespace N { export const x = 1; }
namespace N { export const y = 2; }
const re = /abc/;
const t = typeof a;
fn(...a, 1);
const tup = $tuple(1, 2);
wait(1);
let exp = 1;
export = exp;
`,
		);
		const codes = new Set(diagnostics.map((d) => d.code));
		for (const expected of [
			"rtsgo(no-any)",
			"rtsgo(no-null)",
			"rtsgo(no-for-in)",
			"rtsgo(no-function-expression-name)",
			"rtsgo(no-private-identifier)",
			"rtsgo(no-get-set)",
			"rtsgo(no-invalid-identifier)",
			"rtsgo(no-enum-merging)",
			"rtsgo(no-namespace-merging)",
			"rtsgo(no-unsupported-syntax)",
			"rtsgo(no-value-typeof)",
			"rtsgo(no-preceding-spread-element)",
			"rtsgo(no-user-defined-lua-tuple)",
			"rtsgo(prefer-task-library)",
			"rtsgo(no-export-assignment-let)",
		]) {
			assert.ok(codes.has(expected), `expected ${expected} in oxlint output, got ${[...codes]}`);
		}
	});
});
