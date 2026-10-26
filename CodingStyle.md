# Coding Style 

## Code naming conventions
- Variables and properties use snake_case
- Functions and methods is camelCase
- Classes and non-nested objects use PascalCase
- Constants use UPPER_CASE (only numbers and strings) 
- CSS classes and ids use kebab-case

## Game data naming
- buildings use snake_case
- conditions use camelCase
- effects use camelCase and start with a verb
- modifiers use snake_case and start with a noun

## Functions
```js
// if function is more than 15 lines of code
// use comments to indicate what the function does
function shallLookLikeThis(arg1, arg2) {
	// and then immediately code!
}
```

## Variables on screen
- While displaying numbers for players - use only integers
- Procents and probabilities must be integer from 0 to 100 with %
- This should not affect calculations
- Money use cents, but show dollars
- The only exception is when money range from 0 to 99. Then display 1 digit after comma.

## Misc
- Use " instead of '. Use ` only for formatted strings
- put ";" at the end of lines if possible