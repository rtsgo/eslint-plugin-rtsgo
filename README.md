# eslint-plugin-rtsgo

ESLint v9 and `oxlint` rules for projects compiled with `rtsgo`, covering both
default `rbxts` compatibility mode and `--output-mode=native`.

- **Zero runtime dependencies.** The `oxlint` entry (`eslint-plugin-rtsgo/oxlint`)
  uses pure ESTree AST inspection and never imports `typescript` or `eslint`.
- **19 syntax rules** run in both **`oxlint`** (via `jsPlugins`) and **ESLint v9**.
- **7 type-aware rules** run in **ESLint v9** with `@typescript-eslint/parser`
  (TypeScript 5/6) — including a `typeAwareOnly` preset so you can pair `oxlint`
  and ESLint without duplicating syntax rules.

## Setup

### Option 1: Hybrid `oxlint` (syntax) + ESLint (type-aware) — Recommended

Run the 19 syntax rules + core compat rules at native speed in `oxlint`:

**`.oxlintrc.json` (rbxts mode):**
```json
{
  "extends": ["./node_modules/eslint-plugin-rtsgo/oxlint/recommended.json"]
}
```

**`.oxlintrc.json` (`--output-mode=native`):**
```json
{
  "extends": ["./node_modules/eslint-plugin-rtsgo/oxlint/native.json"]
}
```

Then run only the 7 type-aware rules in ESLint (backed by TypeScript 5/6):

**`eslint.config.mjs`:**
```js
import rtsGo from "eslint-plugin-rtsgo";

export default [rtsGo.configs.typeAwareOnly];
```

### Option 2: Full ESLint v9 (all 26 rules)

**`eslint.config.mjs` (rbxts mode):**
```js
import rtsGo from "eslint-plugin-rtsgo";

export default [rtsGo.configs.recommended];
```

**`eslint.config.mjs` (`--output-mode=native`):**
```js
import rtsGo from "eslint-plugin-rtsgo";

export default [rtsGo.configs.native];
```

If you only want syntax rules in ESLint (no `tsconfig.json` / `projectService`
required), use `rtsGo.configs.syntaxOnly` or `rtsGo.configs.nativeSyntaxOnly`.

## Rules

### Syntax rules (work in both `oxlint` and ESLint v9)

| Rule | Fix | `rbxts` preset | `native` preset | Notes |
| --- | :-: | --- | --- | --- |
| `rtsgo/no-any` | 🔧 | error | error | Disallows `any` (`keyof any` allowed); auto-fixes to `unknown`. |
| `rtsgo/no-enum-merging` | | error | error | Disallows merging `enum` declarations. |
| `rtsgo/no-export-assignment-let` | | error | error | Disallows `export =` on a `let` variable. |
| `rtsgo/no-for-in` | 🔧 | error | error | Disallows `for..in` loops. |
| `rtsgo/no-function-expression-name` | 🔧 | error | error | Disallows named function expressions. |
| `rtsgo/no-get-set` | 🔧 | error | error | Disallows getters and setters. |
| `rtsgo/no-implicit-self` | 🔧 | off | off | Rewrites accidental Lua `obj:method()` to `obj.method()`. |
| `rtsgo/no-invalid-identifier` | | error | error | Disallows Luau keywords, compiler-reserved globals, and non-ASCII names. |
| `rtsgo/no-namespace-merging` | | error | error | Disallows merging value-bearing namespaces. |
| `rtsgo/no-null` | 🔧 | error | error | Disallows `null` (auto-fixes to `undefined`). |
| `rtsgo/no-preceding-spread-element` | | error | error | Disallows `...spread` before trailing call arguments. |
| `rtsgo/no-private-identifier` | 🔧 | error | error | Disallows `#private` fields (auto-fixes to `private`). |
| `rtsgo/no-unsupported-syntax` | | error | error | Disallows `globalThis`, labels, regex literals, `.prototype`, rest destructuring. |
| `rtsgo/no-untyped-native-params` | | off | warn | Warns on untyped params in `@native` functions (needed for Luau NCG tag-check elision). |
| `rtsgo/no-user-defined-lua-tuple` | 🔧 | error | error | Disallows `LuaTuple` and `$tuple(...)` outside declarations. |
| `rtsgo/no-value-typeof` | | error | error | Disallows runtime `typeof` operator. |
| `rtsgo/prefer-get-players` | 🔧 | off | off | Prefers `Players.GetPlayers()` over `Players.GetChildren()` (`validateType: true` supported in ESLint). |
| `rtsgo/prefer-task-library` | 🔧 | error | error | Prefers `task.wait`/`task.spawn`/`task.delay`. |
| `rtsgo/valid-native-attribute` | | warn (`rbxts`) | error (`native`) | Validates `@native`, `@noinline`, `@checked` placement/duplicates in `native` mode, or warns that they are ignored in `rbxts` mode. |

### Type-aware rules (ESLint v9 with `@typescript-eslint/parser`)

| Rule | Fix | Preset | Notes |
| --- | :-: | --- | --- |
| `rtsgo/lua-truthiness` | | error | Flags implicit falsy checks on `number` (`0`, `NaN`) and `string` (`""`). |
| `rtsgo/misleading-lua-tuple-checks` | 🔧 | error | Disallows `LuaTuple` in conditions and non-destructured bindings. |
| `rtsgo/no-array-pairs` | | error | Disallows `pairs()`/`ipairs()` on `Array<T>`. |
| `rtsgo/no-object-math` | 🔧 | error | Enforces `.add()`/`.sub()`/`.mul()`/`.div()` on Roblox DataTypes. |
| `rtsgo/no-post-fix-new` | 🔧 | error | Rewrites `Foo.new()` to `new Foo()` when no `.new` method exists. |
| `rtsgo/no-undeclared-scope` | | off | Enforces `@scope/pkg` imports are declared in `typeRoots`. |
| `rtsgo/size-method` | 🔧 | error | Enforces `.size()` instead of `.length` / `.size`. |

## Testing

```sh
cd packages/eslint-plugin
npm ci
npm test
```

## License

MIT
