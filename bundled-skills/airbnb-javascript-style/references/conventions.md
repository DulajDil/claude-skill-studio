# Core coding conventions — full reference

Source: [Airbnb JavaScript Style Guide](https://github.com/airbnb/javascript).
Each rule pairs a "good"/"bad" example with the reason it exists — apply the
reasoning, not just the letter of the rule.

## Contents

- [References (`const`/`let`/`var`)](#references)
- [Variables](#variables)
- [Objects](#objects)
- [Arrays](#arrays)
- [Destructuring](#destructuring)
- [Strings](#strings)
- [Functions](#functions)
- [Arrow functions](#arrow-functions)
- [Modules](#modules)
- [Naming conventions](#naming-conventions)
- [Comparison operators & equality](#comparison-operators--equality)

## References

Prefer `const`; use `let` only when you must reassign; never use `var`.
`const` prevents reassignment (fewer bugs, easier to reason about), and both
`const` and `let` are block-scoped whereas `var` is function-scoped.

```javascript
// good
const a = 1;
let count = 1;
if (true) { count += 1; }

// bad
var a = 1;
var count = 1;
```

```javascript
// block scope: a and b are not visible outside the block; c is
{
  let a = 1;
  const b = 1;
  var c = 1;
}
console.log(a); // ReferenceError
console.log(b); // ReferenceError
console.log(c); // 1
```

## Variables

Use one declaration per variable — easier to add lines and no punctuation-only
diffs — and group all `const`s, then all `let`s.

```javascript
// good
const goSportsTeam = true;
const items = getItems();
let dragonball;
let i;

// bad
const items = getItems(),
    goSportsTeam = true,
    dragonball = 'z';
```

Don't chain assignments (`a = b = c = 1` leaks implicit globals). Avoid `++` and
`--`; use `+= 1` / `-= 1`, which aren't subject to automatic-semicolon-insertion
surprises.

## Objects

Use literal syntax, computed property names, and shorthands.

```javascript
// good
const item = {};                       // not new Object()

const obj = {
  id: 5,
  name: 'San Francisco',
  [getKey('enabled')]: true,           // computed property name
};

const atom = {
  value,                               // property shorthand, grouped first
  anakinSkywalker,
  episodeOne: 1,
  addValue(v) {                        // method shorthand
    return atom.value + v;
  },
};
```

Only quote properties that aren't valid identifiers (`'data-blah'`). Don't call
`Object.prototype` methods directly — use `Object.hasOwn(obj, key)` (or
`Object.prototype.hasOwnProperty.call(obj, key)`). Prefer object spread over
`Object.assign` for copies and merges:

```javascript
// good
const copy = { ...original, c: 3 };
const { a, ...noA } = copy;

// bad
const copy = Object.assign({}, original, { c: 3 });
```

## Arrays

Literal syntax `[]`; `Array#push` instead of index assignment; spread to copy.

```javascript
// good
const items = [];
someStack.push('abracadabra');
const itemsCopy = [...items];
```

Use spread `[...iterable]` to convert an iterable to an array; `Array.from` for
array-like objects and when mapping over an iterable (it skips an intermediate
array: `Array.from(foo, bar)`). Always return a value from array-method
callbacks (`map`, `reduce`, etc.) — a missing return produces `undefined`. Put
line breaks after `[` and before `]` when the array spans multiple lines.

## Destructuring

Destructure to avoid temporary references and to keep call sites resilient.

```javascript
// best
function getFullName({ firstName, lastName }) {
  return `${firstName} ${lastName}`;
}

// array destructuring
const [first, second] = arr;

// return an object, not a positional array, for multiple values
function processInput(input) {
  return { left, right, top, bottom };
}
const { left, top } = processInput(input);   // order-independent at the call site
```

## Strings

Single quotes for string literals. Template literals only when interpolating —
a backtick string with no `${}` should be single-quoted. Don't break long
strings across lines with `+` concatenation (hurts searchability). Use template
strings, not concatenation, to build strings with variables. Never `eval()` a
string. Don't add unnecessary escape characters.

```javascript
// good
const name = 'Capt. Janeway';
function sayHi(name) { return `How are you, ${name}?`; }

// bad
const name = "Capt. Janeway";
const name2 = `Capt. Janeway`;                 // no interpolation — use single quotes
function sayHi(n) { return 'How are you, ' + n + '?'; }
```

## Functions

- Never declare a function inside a non-function block (`if`, `while`); assign
  a function expression to a variable instead.
- Never use `arguments`; use rest `...args` (a real array, and explicit).
- Use default parameter syntax; don't mutate or reassign parameters.
- Use spread to call variadic functions: `fn(...args)`, `new Date(...[2016, 8, 5])`.

```javascript
// good
function concatenateAll(...args) {
  return args.join('');
}

function handleThings(opts = {}) {
  // ...
}

function f(a) {
  const b = a || 1;   // don't reassign `a`
  // ...
}

// bad
function handleThings(opts) {
  opts = opts || {};                     // reassigning the parameter
}
function concatenateAll() {
  const args = Array.prototype.slice.call(arguments);  // avoid `arguments`
}
```

## Arrow functions

Use arrow functions for inline callbacks — concise, and they bind `this`
lexically. Always parenthesize the arguments, even a single one. Use an
implicit return only for a single expression with no side effects; otherwise
keep the braces and an explicit `return`. Don't write an arrow body that could
be misread as a comparison (`<=`, `>=`) — add parens or braces.

```javascript
// good
[1, 2, 3].map((x) => x * x);

[1, 2, 3].map((number) => {
  const next = number + 1;
  return `A string containing ${next}.`;
});

const itemHeight = (item) => (item.height <= 256 ? item.large : item.small);

// bad
[1, 2, 3].map(x => x * x);               // missing parens
[1, 2, 3].map((n) => { `str ${n}`; });   // braces but no return — returns undefined
```

## Modules

Use ES modules over `require`/`module.exports`. No wildcard imports (keeps a
single default export). Don't re-export directly from an import. Import from a
given path in exactly one statement. Put all imports at the top. Only export
`const` bindings (no mutable exports). Prefer a default export in
single-export modules. Don't include JS/JSX file extensions in import paths.

```javascript
// good
import foo, { named1, named2 } from 'foo';
import bar from './bar';                 // no extension

export default es6;

// bad
const AirbnbStyleGuide = require('./AirbnbStyleGuide');
import * as AirbnbStyleGuide from './AirbnbStyleGuide';
import foo from './foo.js';
import { named1 } from 'foo';
import { named2 } from 'foo';            // second import from same path
```

Indent multiline imports like multiline arrays:

```javascript
import {
  longNameA,
  longNameB,
  longNameC,
} from 'path';
```

## Naming conventions

- `camelCase` for variables, functions, and instances.
- `PascalCase` for classes and constructors.
- UPPERCASE (`SCREAMING_SNAKE_CASE`) for exported, program-wide constants.
- Acronyms and initialisms stay fully uppercase: `SMSContainer`, `HTTPRequests`
  — not `SmsContainer` / `HttpRequests`.
- Avoid single-letter names (except short-lived loop/callback indices); names
  should reveal intent.
- A file's default export and the filename should match (`camelCase` for a
  function export, `PascalCase` for a class/constructor export).

```javascript
// good
const thisIsMyObject = {};
class User {
  constructor(options) { this.name = options.name; }
}
import SMSContainer from './containers/SMSContainer';

// bad
const this_is_my_object = {};
function user(options) { this.name = options.name; }   // constructor should be PascalCase
```

## Comparison operators & equality

Always use `===` and `!==`. Use the implicit boolean check only for actual
booleans; be explicit for strings and numbers.

```javascript
// good
if (isValid) { /* ... */ }
if (name !== '') { /* ... */ }
if (collection.length > 0) { /* ... */ }

// bad
if (isValid === true) { /* ... */ }
if (name) { /* ... */ }
if (collection.length) { /* ... */ }
```

Prefer `??` over `||` when you mean specifically "null or undefined" rather
than any falsy value — `0 ?? 'x'` is `0`, but `0 || 'x'` is `'x'`. Wrap
`case`/`default` clauses that declare `let`/`const` in braces. Don't nest
ternaries, and keep them to a single line where possible. Avoid ternaries that
reduce to a simpler expression (`a || b`, `!!c`, `!c`).

```javascript
// good
const value = user.age ?? 18;
const foo = a || b;
const bar = !!c;

// bad
const foo = a ? a : b;
const bar = c ? true : false;
const baz = maybe1 > maybe2 ? 'bar' : (value1 > value2 ? 'baz' : null);  // nested
```
