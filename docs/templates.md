# How templates work

A template is one JSON file in the `templates` folder. It says which parts of the image change (the **fields**) and how the image is laid out in each **size**. The file name must match its `id`: `spring-sale` lives in `templates/spring-sale.json`.

The easiest way to make one is to open the [template editor](https://amancollective.github.io/mezzotint/), start from an example, change the JSON, press **Apply** to see it, then **Download template** into your `templates` folder. Restart your server and it's ready.

## A small example

```json
{
  "id": "hello",
  "name": "Hello card",
  "description": "A coloured card with a headline.",
  "fields": {
    "title": { "type": "text", "default": "Hello there", "max": 60 },
    "brand": { "type": "color", "default": "#1E3A2B" }
  },
  "sizes": {
    "1200x628": {
      "background": "{brand}",
      "layers": [
        { "type": "text", "text": "{title}", "x": 80, "y": 80, "w": 1040, "h": 468,
          "font": "Fraunces", "weight": 700, "size": 120, "minSize": 60, "lines": 3,
          "valign": "middle", "color": "#FFFFFF" }
      ]
    }
  }
}
```

Ask for it with `/v1/images/hello.png?title=Good%20morning`, or change the colour with `&brand=7A2E1F`.

## The top level

| Key | What it is |
| --- | --- |
| `id` | Lower-case letters, numbers and dashes. It's the name you use in requests. |
| `name` | A friendly name for the editor and `/v1/templates`. |
| `description` | One line on what the template is for. |
| `fields` | The parts that change. See below. |
| `sizes` | One layout for each size, keyed by `WIDTHxHEIGHT` in pixels, like `"1080x1080"`. Each side can be 16 to 4000. The first size is used when a request doesn't name one. |

## Fields

Each field has a name (letters, numbers and `_`) and these settings:

| Setting | What it does |
| --- | --- |
| `type` | `text` (the default), `image` or `color`. |
| `default` | Used when a request leaves the field out. |
| `max` | For text: the longest value allowed. The default is 500 characters. |
| `required` | Set to `true` to refuse requests that leave it empty. |

- **Text** can be anything. Line breaks in it start a new line.
- **Colour** is a hex colour like `#FFC83D`. Requests can leave out the `#`, which helps in links.
- **Image** is a picture: a web address, a `data:` address, or a file in the `templates` folder like `assets/logo.png`. PNG, JPG, WebP and GIF all work. SVG works only for files in the `templates` folder, because SVG files from elsewhere can carry scripts.

Use a field anywhere in a layer by writing its name in curly brackets: `"{title}"`, `"Only {price} today"`, `"fill": "{brand}"`.

## Sizes

Each size has a `background` and a list of `layers`, drawn in order, so later layers sit on top.

`background` is a hex colour, a colour field like `"{brand}"`, or `"transparent"` for PNGs with see-through parts. JPGs have no see-through parts, so a transparent background comes out white. If you leave it out, it's white.

## Layers

Every layer has a `type` and a box: `x` and `y` for its top-left corner and `w` and `h` for its width and height, in pixels. These work on every layer:

| Setting | What it does |
| --- | --- |
| `name` | A label for you. Problems mention it, so name your layers. |
| `opacity` | From `0` (invisible) to `1` (solid). |
| `hidden` | `true` leaves the layer out. Handy while you design. |
| `showIf` | A field name. The layer is drawn only when that field isn't empty, like a "sale" badge that appears only when you send `badge`. |

### `rect` and `ellipse`

| Setting | What it does |
| --- | --- |
| `fill` | A hex colour, a colour field like `"{brand}"`, or `"none"`. |
| `radius` | Rounded corners, for `rect`. A radius of half the height makes a pill. |
| `stroke`, `strokeWidth` | An outline colour and its thickness. |

### `text`

Text is wrapped to fit its box. If it's still too long, it shrinks, a step at a time, down to `minSize`. If it still doesn't fit at `minSize`, the last line ends with "…". So a long product name never spills out of the design.

| Setting | What it does |
| --- | --- |
| `text` | What to write, usually a field like `"{title}"`. |
| `font` | A font family from the `fonts` folder, like `"Archivo"`. |
| `weight` | `400` regular, `700` bold, `900` black. The closest weight the font has is used. |
| `italic` | `true` for an italic file, if you've added one. |
| `size` | The text size in pixels to start from. |
| `minSize` | The smallest it may shrink to. Leave it out to never shrink. |
| `lines` | The most lines to use. |
| `lineHeight` | Space between lines, as a multiple of the size. The default is `1.15`. |
| `letterSpacing` | Extra space between letters, as a fraction of the size. `0.08` suits capitals. |
| `align` | `left` (the default), `center` or `right`. |
| `valign` | `top` (the default), `middle` or `bottom` in the box. |
| `transform` | `upper` or `lower` to change the case. |
| `color` | A hex colour or a colour field. |

Mezzotint draws letters as shapes using the font file itself, so the image looks the same on every server and in the editor, with no fonts installed on the machine.

### `image`

| Setting | What it does |
| --- | --- |
| `src` | An image field like `"{photo}"`, or a fixed file like `"assets/logo.png"`. If it's empty, the layer is skipped. |
| `fit` | `cover` (the default) fills the box and trims the edges, `contain` fits the whole picture inside, `stretch` fills the box exactly. |
| `position` | With `cover`: `top`, `center` (the default) or `bottom`, for which part to keep. |
| `radius` | Rounded corners. |
| `shape` | `"circle"` crops the picture to a circle or oval, for profile photos. |

## Fonts

The fonts in the `fonts` folder are Archivo, Fraunces and Space Grotesk, each free to use in images you sell. To add one, put its `.ttf` or `.otf` file in `fonts` and restart. Use its family name, as the font file gives it, in `font`. Check the font's licence lets you use it in images.

## When something's wrong

Mezzotint checks every template when it starts and lists every problem at once, with the size and layer it's in. The editor shows the same list when you press **Apply**. Requests get a plain answer too, like `The template "spring-sale" has no 500x500 size. Its sizes are: 1080x1080, 1200x628, 1080x1920.`
