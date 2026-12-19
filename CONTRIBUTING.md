# Contributing to Mezzotint

Thanks for helping. Mezzotint turns a template and some data into images that look the same on every server. Changes that keep templates simple to write by hand are the easiest to accept.

## Before you start

- **Bugs:** open an issue with the "Something's broken" form. Say what you did, what you expected and what you saw.
- **Ideas:** open an issue with the "Idea" form before writing code, so we can agree on the shape first.
- **Small fixes** (typos, docs, a clear bug) can go straight to a pull request.

## Working on the code

You need [Node.js](https://nodejs.org) 22 or newer. `npm install` adds three packages: resvg to draw images, opentype.js to read fonts and jpeg-js to write JPGs.

```bash
npm install     # three packages: drawing, fonts and JPG
npm run dev     # the API and template editor at http://localhost:8080
npm test        # run the tests
```

How it fits together:

| Path | What it does |
| --- | --- |
| `src/template.js` | Reads and checks a template file, and fills in its fields from your data. |
| `src/text.js` | Lays out text: wrapping, shrinking to fit and alignment, measured with the real font. |
| `src/render.js` | Draws a filled-in template as SVG, with text as shapes so it looks the same everywhere. |
| `src/raster.js` | Turns SVG into PNG with resvg, and PNG pixels into JPG. |
| `src/fonts.js` | Loads the fonts in `fonts/` and finds the right weight. |
| `src/images.js` | Loads pictures from the template folder or the web, safely. |
| `src/handler.js` | The HTTP endpoints, keys, signed links and errors. |
| `templates/` | The example templates. Add your own here. |
| `fonts/` | The fonts templates can use. Add your own TTF or OTF files here. |
| `site/` | The template editor, published on GitHub Pages. |
| `test/` | Tests using Node's built-in test runner. |

## Guidelines

- **Templates are plain JSON** that a person can read and edit. New layer options need an example in `docs/templates.md`.
- **Text is drawn as shapes**, measured with the real font, so images match on every server and in the editor.
- **Every picture from the web goes through `src/images.js`**, which refuses private addresses and huge files.
- **Plain language.** Messages and docs are read by people who aren't developers. Say what to do, not what went wrong inside.
- Add or update tests with your change, and run `npm test` before opening a pull request.

## Pull requests

Keep each one to a single change, describe what someone would see before and after, and add a screenshot for anything visual.

By contributing, you agree that your contribution is licensed under the [GNU Affero General Public Licence, version 3](LICENSE).

## Be kind

Assume good intent, keep feedback about the work, and help newcomers. Harassment of any kind isn't welcome here.
