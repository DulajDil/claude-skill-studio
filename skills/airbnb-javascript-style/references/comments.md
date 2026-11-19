# Comments — full reference

Source: [Airbnb JavaScript Style Guide §18](https://github.com/airbnb/javascript#comments).

The guiding principle: comments explain **why**, context, and intent — not
**what** the code literally does. If a comment only restates the code, delete
the comment or improve the names instead. Keep comments current; a stale
comment is worse than none.

## Multiline comments — use `/** ... */`

Use JSDoc-style block comments to document functions, classes, and modules.

```javascript
// good
/**
 * make() returns a new element
 * based on the passed-in tag name
 *
 * @param {string} tag
 * @return {Element} element
 */
function make(tag) {
  // ...
  return element;
}

// bad — stacked single-line comments doing a block comment's job
// make() returns a new element
// based on the passed in tag name
//
// @param {string} tag
// @return {Element} element
function make(tag) {
  // ...
  return element;
}
```

## Single-line comments — use `//` above the code

Place `//` comments on a new line above their subject. Add a blank line before
the comment unless it is the first line of its block.

```javascript
// good
// is current tab
const active = true;

// bad — trailing comment on the code line
const active = true; // is current tab
```

```javascript
// good
function getType() {
  console.log('fetching type...');

  // set the default type to 'no type'
  const type = this.type || 'no type';

  return type;
}

// good — no blank line needed before a comment that opens a block
function getType() {
  // set the default type to 'no type'
  const type = this.type || 'no type';

  return type;
}

// bad
function getType() {
  console.log('fetching type...');
  // set the default type to 'no type'
  const type = this.type || 'no type';

  return type;
}
```

## Start comments with a space

A leading space after `//` (or `*`) makes comments easier to read.

```javascript
// good
// is current tab
const active = true;

// bad
//is current tab
const active = true;
```

The same applies to block comments:

```javascript
// good
/**
 * make() returns a new element
 * based on the passed-in tag name
 */

// bad
/**
 *make() returns a new element
 *based on the passed-in tag name
 */
```

## Actionable annotations — `FIXME` and `TODO`

Prefix comments so teammates (and greps, and linters) can find outstanding
work. Use `// FIXME:` to flag a problem that needs to be revisited, and
`// TODO:` to note a solution that still needs implementing.

```javascript
class Calculator extends Abacus {
  constructor() {
    super();

    // FIXME: shouldn't use a global here
    total = 0;
  }
}

class Calculator extends Abacus {
  constructor() {
    super();

    // TODO: total should be configurable by an options param
    this.total = 0;
  }
}
```

## Comments in TypeScript

The same rules apply. Two refinements:

- Because types are in the code, JSDoc `@param {type}` / `@return {type}` type
  annotations are redundant — omit the `{type}` and let the signature carry the
  type. A `@param name description` (no braces) that adds real explanation is
  still useful; a `@param` that just repeats the parameter name is noise.
- Use `/** ... */` doc comments on exported functions, classes, interfaces, and
  public members — editors surface these on hover, so they pay off more than in
  plain JS.

```typescript
// good — description adds intent the types can't express
/**
 * Debounces a handler so it fires at most once per `waitMs` window.
 * Useful for input/resize handlers that would otherwise thrash.
 *
 * @param waitMs quiet period before the trailing call fires
 */
function debounce<T extends (...args: unknown[]) => void>(fn: T, waitMs: number) {
  // ...
}

// bad — comment and JSDoc types just echo the signature
/**
 * Debounce function.
 * @param {Function} fn the fn
 * @param {number} waitMs the waitMs
 */
```
