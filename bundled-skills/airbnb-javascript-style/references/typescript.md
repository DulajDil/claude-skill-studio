# Applying the guide to TypeScript

The Airbnb JavaScript guide predates the TypeScript-specific config, but every
JS rule in `conventions.md` still applies to `.ts`/`.tsx`. This file covers
where TypeScript changes or extends the guidance. (Airbnb maintains a separate
`eslint-config-airbnb-typescript` that layers TS rules on top of the base
config; these notes reflect its spirit.)

## Types replace JSDoc type annotations

In JS you document types in JSDoc; in TS the compiler has them, so don't
duplicate. Keep doc comments for intent, drop the `{type}` braces.

```typescript
// good — the signature is the source of truth for types
/** Fetches the user, or null if the id is unknown. */
async function getUser(id: string): Promise<User | null> {
  // ...
}

// bad — redundant JSDoc types that can drift from the real signature
/**
 * @param {string} id
 * @returns {Promise<User | null>}
 */
```

## Prefer explicit types at boundaries, inference within

Annotate function parameters, return types of exported/public functions, and
public class members — they are the contract. Let inference handle obvious
local `const`s; annotating `const n: number = 1` adds noise.

```typescript
// good
export function toSlug(title: string): string {
  const trimmed = title.trim();          // inference is fine here
  return trimmed.toLowerCase().replace(/\s+/g, '-');
}
```

## `interface` vs `type`

Both are fine; be consistent within a codebase. A common convention: `interface`
for object shapes that may be extended or implemented, `type` for unions,
intersections, tuples, and mapped/utility types. Name them in `PascalCase`;
don't prefix interfaces with `I` (`User`, not `IUser`).

```typescript
// good
interface User {
  id: string;
  name: string;
}
type Result<T> = { ok: true; value: T } | { ok: false; error: Error };
```

## `readonly`, `const`, and immutability

The `const`-by-default rule extends naturally: mark fields and array/object
types `readonly` when they shouldn't be mutated, and use `as const` for literal
constants. This is the type-level version of "don't reassign / don't mutate".

```typescript
// good
const ROLES = ['admin', 'editor', 'viewer'] as const;
type Role = typeof ROLES[number];

interface Point {
  readonly x: number;
  readonly y: number;
}
```

## Prefer unions and `as const` over `enum`

Union string literal types are usually clearer and lighter than `enum`s and
play better with the rest of the type system. Reach for `enum` only when you
specifically need its behavior.

```typescript
// good
type Status = 'idle' | 'loading' | 'success' | 'error';

// heavier, avoid unless you need enum semantics
enum Status { Idle, Loading, Success, Error }
```

## Avoid `any`; prefer `unknown` at untyped boundaries

`any` disables type checking and defeats the point. Use `unknown` for values
whose type you don't yet know and narrow them, or write a precise type.

```typescript
// good
function parse(json: string): unknown {
  return JSON.parse(json);
}
const data = parse(input);
if (isUser(data)) { /* narrowed to User */ }

// bad
function parse(json: string): any { return JSON.parse(json); }
```

## Everything else carries over

`===`/`!==`, `??` over `||`, arrow functions with parenthesized params, object
and array spread, destructuring, ES module import/export, single quotes and
template literals, and the `camelCase`/`PascalCase`/UPPERCASE naming rules all
apply unchanged. When in doubt, follow `conventions.md`.
