BEGIN;

INSERT INTO lexeme.documentation_sections(slug,title,description,sort_order,is_published)
VALUES
 ('getting-started','Getting Started','Installation and first steps',1,true),
 ('syntax','Language guide','Language syntax and built-in functions',2,true)
ON CONFLICT(slug) DO NOTHING;

WITH seeds(section,slug,title,summary,body,sort_order) AS (
  VALUES
  ($doc$getting-started$doc$,$doc$install-and-run$doc$,$doc$Install and run Lexeme$doc$,$doc$Build the CLI from source and run your first .lex file.$doc$,$doc$## Install the interpreter

The Lexeme CLI is written in Go. In a checkout of the [interpreter source](https://github.com/egshH/Lexeme), use the Go version declared in its go.mod. The revision used for this guide requires Go 1.27.0.

```sh
git clone https://github.com/egshH/Lexeme.git
cd Lexeme/cmd/lexeme
go install
```

If the shell cannot find lexeme, add the Go binary directory reported by `go env GOBIN` to PATH. If that value is empty, the default is the bin directory inside `go env GOPATH`.

## Run a script

Save the following program as hello.lex.

```lex
print("hello world!")
```

Run `lexeme hello.lex` from the directory containing the file.

## Use the REPL

Run `lexeme` with no arguments, then enter an expression or statement. Press Ctrl+C to exit.

[Published binaries](/download) and [more examples](/examples) are available through the site.$doc$,10),
  ($doc$syntax$doc$,$doc$values-and-bindings$doc$,$doc$Values and bindings$doc$,$doc$Variables, constants, strings, arrays and hashmaps.$doc$,$doc$## Variables and constants

Declare a binding with `let` to allow reassignment. A binding declared with `const` cannot be reassigned. Values are dynamically typed.

```lex
const label = "Lexeme"
let count = 2
count = 3
print(label, count)
```


## Strings and booleans

Concatenate strings with `+`. The boolean literals are `true` and `false`. Use `&&`, `||` and `!` for boolean expressions.

## Arrays and hashmaps

Index arrays from zero. A hashmap associates keys with values; use brackets to read or assign a value by key.

```lex
let colors = ["ivory", "lavender"]
print(colors[0])
let profile = {"name": "Lexeme"}
profile["kind"] = "language"
print(profile["kind"])
```$doc$,11),
  ($doc$syntax$doc$,$doc$functions$doc$,$doc$Functions and return values$doc$,$doc$Declare functions and control how they return values.$doc$,$doc$## Defining a function

```lex
const add = fn(a, b) {
    return a + b
}
print(add(5, 10))
```


## Implicit return

The final expression can be the result of a function.

```lex
const double = fn(x) {
    x * 2
}
```


## Returning without a value

Use `return;` to leave a function early with `null`.$doc$,12),
  ($doc$syntax$doc$,$doc$control-flow$doc$,$doc$Conditionals and loops$doc$,$doc$Use nested conditions and both forms of for.$doc$,$doc$## Conditionals

Use `if (condition)` and `else`. Lexeme's grammar does not have an `else if` form. Put a second `if` inside the `else` block.

## Conditional loops

```lex
let n = 0
for (n < 3) {
    print(n)
    n = n + 1
}
```


## Open-ended loops

Use `for {}` for a loop without a condition. `break` exits the current loop, while `continue` skips to its next iteration.$doc$,13),
  ($doc$syntax$doc$,$doc$handling-errors$doc$,$doc$Handling errors$doc$,$doc$Catch an error or deliberately ignore it with try.$doc$,$doc$## Catch an error

```lex
try {
    const data = read("missing.lex")
    print(data)
} catch (error) {
    print(error)
}
```

The catch binding holds the error and is constant.

## Try without catch

A `try` block can omit `catch` to ignore the error and continue after the block.$doc$,14),
  ($doc$syntax$doc$,$doc$built-in-functions$doc$,$doc$Built-in functions$doc$,$doc$Read input, print values, append to arrays and read files.$doc$,$doc$## Input and output

- `print(value)` prints a value.
- `scanln()` reads a line from input.
- `atoi(text)` converts an integer string to an integer.

```lex
const line = scanln()
const number = atoi(line)
print(number)
```


## Collections

`push(array, value)` returns an array with the new value added. Assign the result if you want to keep it.

## Files

`read(path)` reads a file. Use [try/catch](/docs/handling-errors) when the operation might fail.$doc$,15)
)
INSERT INTO lexeme.documentation_articles(section_id,slug,title,summary,body_markdown,sort_order,status,published_at)
SELECT s.id,seeds.slug,seeds.title,seeds.summary,seeds.body,seeds.sort_order,'published',now()
FROM seeds JOIN lexeme.documentation_sections s ON s.slug=seeds.section
ON CONFLICT(slug) DO NOTHING;

WITH seeds(slug,title,description,code,article) AS (
  VALUES
  ($doc$addition$doc$,$doc$Add two values$doc$,$doc$A function with an explicit return.$doc$,$doc$const add = fn(a, b) {
    return a + b
}
print(add(5, 10))$doc$,$doc$functions$doc$),
  ($doc$counting-loop$doc$,$doc$Count with a loop$doc$,$doc$A loop whose condition is checked on each iteration.$doc$,$doc$let n = 0
for (n < 3) {
    print(n)
    n = n + 1
}$doc$,$doc$control-flow$doc$),
  ($doc$guessing-game$doc$,$doc$Guessing game$doc$,$doc$An interactive example from the language repository, adapted here to use the documented print built-in.$doc$,$doc$const val = 55;
const guess = fn(x) {
    if (x == val) {
        return "you guessed it!"
    } else {
        if (x < val) {
            return "too low"
        } else {
            return "too high"
        }
    }
}

let n = ""
for (n != val) {
    n = atoi(scanln())
    print(guess(n))
}$doc$,$doc$control-flow$doc$)
)
INSERT INTO lexeme.code_examples(slug,title,description,code,article_id,status)
SELECT seeds.slug,seeds.title,seeds.description,seeds.code,a.id,'published'
FROM seeds JOIN lexeme.documentation_articles a ON a.slug=seeds.article
ON CONFLICT(slug) DO NOTHING;

INSERT INTO lexeme.tags(slug,name) VALUES
 ('basics','Basics'),('arrays','Arrays'),('functions','Functions'),('loops','Loops')
ON CONFLICT DO NOTHING;

INSERT INTO lexeme.article_tags(article_id,tag_id)
SELECT a.id,t.id FROM (VALUES
 ('install-and-run','basics'),
 ('values-and-bindings','arrays'),
 ('functions','functions'),
 ('control-flow','loops'),
 ('handling-errors','basics'),
 ('built-in-functions','basics')
) AS map(article,tag) JOIN lexeme.documentation_articles a ON a.slug=map.article JOIN lexeme.tags t ON t.slug=map.tag
ON CONFLICT DO NOTHING;

INSERT INTO lexeme.example_tags(example_id,tag_id)
SELECT e.id,t.id FROM (VALUES
 ('addition','functions'),
 ('counting-loop','loops'),
 ('guessing-game','loops')
) AS map(example,tag) JOIN lexeme.code_examples e ON e.slug=map.example JOIN lexeme.tags t ON t.slug=map.tag
ON CONFLICT DO NOTHING;

COMMIT;
