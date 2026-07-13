# Snip CLI

Zero-dependency Node.js CLI for the [Snip](../backend) URL shortener.  
Requires Node ≥ 18 (uses built-in `fetch` and `http`).

## Quick start

```bash
# Run directly
node cli.js help

# Or install globally and use the snip command
npm install -g .
snip help
```

## Configuration

| Variable   | Default                  | Description           |
|------------|--------------------------|-----------------------|
| `SNIP_API` | `http://localhost:3000`  | Backend base URL      |

## Commands

```
snip add <url>    Shorten a URL — prints the short link
snip ls           List all short links (aligned code / hits / url table)
snip open <code>  Resolve a code and open the original URL in the browser
snip help         Show usage
```

## Examples

```
$ snip add https://github.com/angular/angular
http://localhost:3000/aB3xZ9

$ snip ls
CODE    HITS  URL
------  ----  ------------------------------------
aB3xZ9     1  https://github.com/angular/angular

$ snip open aB3xZ9
Opening: https://github.com/angular/angular
```

## Wrappers

| File       | Use when…                              |
|------------|----------------------------------------|
| `snip`     | Unix shell (sh/bash/zsh)               |
| `snip.cmd` | Windows Command Prompt                 |
| `snip.ps1` | PowerShell (Windows or cross-platform) |
