# Coding Style 

## Code naming conventions
- Variables and properties use snake_case
- Functions and methods is camelCase
- Classes use PascalCase
- Objects within another object use snake_case, otherwise - PascalCase
- Constant numbers and strings use UPPER_CASE
- CSS classes use kebab-case
- CSS ids use Uppper-Kebab-Case

## Game data naming
- conditions use camelCase and start with cond_ 
- effects use camelCase and start with effct_ + a verb 
- buildings use snake_case and start with bld_
- modifiers use snake_case and start with modf_ + a noun
- active statuses use snake_case and start with sts_
- jobs use snake_case and start with job_
- decisions use snake_case and start with decsn_

## Functions
```js
// if function is more than 15 lines of code
// use comments to indicate what the function does
// not more than 4 lines of comments
function shallLookLikeThis(arg1, arg2) {
	// and then immediately code!
}
```

## Variables on screen
- While displaying numbers for players - use formatting in SlaveMath.js
- Procents and probabilities for players must be integer from 0 to 100 with %
- This should not affect calculations
- Money use cents, but formatted for players - SlaveMath.js format money

## Misc
- Use " instead of '. Use ` only for formatted strings
- don't put ";" at the end of lines if possible