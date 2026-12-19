<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/mezzotint-logo-on-light.svg">
    <img src="assets/brand/mezzotint-logo.svg" alt="Mezzotint" width="300">
  </picture>
</p>

<p align="center"><b>Design a marketing image once. Make the next thousand by API.</b><br>Templates in, finished PNG and JPG images out, in every size, on a server you host yourself.</p>

<p align="center">
  <a href="https://amancollective.github.io/mezzotint/"><b>Try the template editor</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#host-your-own">Host your own</a> ·
  <a href="docs/templates.md">Making templates</a>
</p>

![Four images made from Mezzotint's example templates: a sale banner, the same banner in another colour and size, a customer quote and a blog cover](docs/examples.png)

## What it does

Every product launch, sale, blog post and event needs the same image in five sizes, and every new item means doing it again. Mezzotint does the repeat part. You design a template once, then send it a product name, a price and a photo, and it sends back finished images.

- **Every size from one request:** square for Instagram, wide for links and ads, tall for stories. Ask for one size or get them all in a zip.
- **Text that always fits:** long names wrap, then shrink, then end with "…". Nothing spills out of the design.
- **Image links:** put `/v1/images/spring-sale.png?title=Linen%20shirt` in an email, a spreadsheet or a page's preview tag, and the image is made when it's first opened.
- **Signed links**, so you can share image links without sharing your key, and nobody can change the text.
- **A template editor** in the browser, with a live preview drawn by the same code as the server.
- **Yours.** It runs on your server, with your fonts and pictures. No per-image fees and no limits but your server's.

## How it works

Templates are JSON files in the `templates` folder. Four examples come with it: a sale banner, a customer quote, a blog cover and an event card.

**Make an image from a link:**

```
https://your-server/v1/images/spring-sale.png?size=1200x628&title=Wool%20coat&price=%24120
```

Any field you leave out uses the template's default. Change `.png` to `.jpg` for a smaller file, or `.svg` for one you can edit.

**Or send the details from your app,** and get every size back in a zip:

```bash
curl https://your-server/v1/images \
  -H "Authorization: Bearer YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"template": "spring-sale", "sizes": "all", "data": {"title": "Wool coat", "price": "$120", "photo": "https://shop.example.com/coat.jpg"}}' \
  -o spring-sale.zip
```

What you can send:

| Field | What it does |
| --- | --- |
| `template` | Which template to use. `GET /v1/templates` lists them with their fields and sizes. |
| `data` | The field values, like `{"title": "Wool coat"}`. |
| `size` or `sizes` | One size like `"1080x1080"`, a list of them, or `"all"`. The template's first size if you leave it out. |
| `format` | `png` (the default), `jpg` or `svg`. |
| `quality` | For JPG, 30 to 100. The default is 88. |
| `scale` | Bigger or smaller than the template, up to 3. `2` makes sharper images for high-resolution screens. |
| `as` | `"json"` to get the images back as `data:` addresses in JSON instead of files. |

One size comes back as the image itself, more than one as a zip. Mistakes get a plain answer, like `"title" is 72 characters long. This template allows up to 60.`

**Pictures** can be a web address, a `data:` address, or a file in the `templates` folder. Mezzotint loads web pictures itself, up to 10 MB each, and refuses private and internal addresses, so it can't be used to reach your own network.

### Signed links

If you set `MEZZOTINT_SIGNING_SECRET`, you can make image links that work without an API key, for emails, spreadsheets or a page's preview image. Each link has a signature, so if anyone changes the text in it, it stops working.

```bash
MEZZOTINT_SIGNING_SECRET=your-secret node scripts/sign.mjs "https://your-server/v1/images/spring-sale.png?title=Wool%20coat"
```

From your own code, use `signUrl` from `src/sign.js`, which does the same.

### Making your own templates

Open the [template editor](https://amancollective.github.io/mezzotint/), pick an example, change it and press **Apply**. When it looks right, press **Download template** and put the file in your `templates` folder. [How templates work](docs/templates.md) explains every setting.

## Host your own

Mezzotint is a small Node.js server with no database. It keeps recent images in memory and tells browsers they can keep them for a day, so a popular link isn't drawn again on every visit.

### Render, in a few clicks

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/amancollective/mezzotint)

1. Press the button and sign in to Render (a free account is fine).
2. Press **Apply** or **Deploy**. Render makes a random API key and signing secret for you.
3. When it's ready, open your service in Render, go to **Environment** and copy the value of `MEZZOTINT_API_KEYS`. That's your key.
4. Open your service's address. You'll see the template editor, already pointed at your server.

Render's free plan goes to sleep when nobody uses it for a while, so the first image after a quiet spell can take up to a minute. A paid plan keeps it awake, which you'll want for image links in emails.

To use your own templates on Render, fork this repository, add them to `templates`, and deploy your fork.

### Docker

```bash
docker build -t mezzotint https://github.com/amancollective/mezzotint.git
docker run -p 8080:8080 -e MEZZOTINT_API_KEYS=pick-a-long-random-key mezzotint
```

To use your own templates and fonts without rebuilding, mount them: `-v $(pwd)/templates:/app/templates -v $(pwd)/fonts:/app/fonts`.

### On your own computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/amancollective/mezzotint.git
cd mezzotint
npm install
npm start
```

Open http://localhost:8080 for the editor, or http://localhost:8080/v1/images/spring-sale.png for your first image.

## Settings

Set these as environment variables. All are optional, but set a key before putting Mezzotint online.

| Variable | What it does |
| --- | --- |
| `MEZZOTINT_API_KEYS` | One or more keys, separated by commas. When set, every request needs one, as `Authorization: Bearer KEY` or `?key=KEY`. Without it, anyone who finds your server can make images with it. |
| `MEZZOTINT_SIGNING_SECRET` | Lets you make [signed links](#signed-links) that work without a key. |
| `MEZZOTINT_CACHE_SECONDS` | How long browsers and email apps may keep an image. The default is `86400`, one day. |
| `MEZZOTINT_WEB_IMAGES` | Set to `0` to refuse pictures from web addresses, so only `data:` addresses and files in the `templates` folder work. |
| `PORT` | The port to listen on. The default is `8080`. |

## Questions

**Will images look the same everywhere?** Yes. Mezzotint draws text as shapes from the font files in its own `fonts` folder, so it doesn't depend on what's installed on the server, and the editor uses the same code.

**Which fonts can I use?** Archivo, Fraunces and Space Grotesk come with it. Add any `.ttf` or `.otf` file to `fonts` and use its name in a template. Check the font's licence lets you use it in images.

**How fast is it?** A typical 1080 × 1080 image takes a fraction of a second. Pictures from the web add the time to download them. Repeat requests come from memory.

**Is it free?** Yes. Mezzotint is open source, with no paid version of this code. Hosting may cost something depending on where you run it.

## Want help?

Mezzotint is made by **Aman Dudeja**. If you'd like it set up with your brand's templates, or image automation built for your team, get in touch at **[amandudeja.com](https://amandudeja.com)**.

## Licence

Mezzotint is released under the [GNU Affero General Public Licence, version 3](LICENSE). You can use it, change it and run it for yourself or your company, and the images you make are yours. If you offer a changed version as a service to other people, you need to share your changes under the same licence. That keeps improvements to a hosted image service open for everyone.

The fonts are under the SIL Open Font Licence (see [fonts](fonts/README.md) and [site/fonts](site/fonts/README.md)). Mezzotint uses [resvg](https://github.com/yisibl/resvg-js) (MPL 2.0) to draw images, [opentype.js](https://github.com/opentypejs/opentype.js) (MIT) to read fonts and [jpeg-js](https://github.com/jpeg-js/jpeg-js) (BSD) for JPGs. The example templates' brand, Fernwood, and its people are made up, and the example photos were made for this project. The Mezzotint name and logo identify this project; see [docs/brand.md](docs/brand.md) for how to use them.

## Contributing

Bug reports, ideas and fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).
