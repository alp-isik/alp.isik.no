# alp.isik.no

**Live: [alp.isik.no](https://alp.isik.no)**

My portfolio: a photo album on a desk. The album lies shut in the middle and opens by itself. You turn its pages to see my projects, and each page shows pictures and short films of the real app. The desk follows your system: daylight from a window, or a lamp at night.

![The open album on a desk, with a photo, a postcard and three projects](docs/album.webp)

Plain HTML, CSS and JavaScript. There is no framework and no build step: the folder `site/` is the website.

## Run it

You need Node 22 or newer.

```
npm run dev
```

Then open http://127.0.0.1:5320/.

## How it works

- **The book is a row of spreads**, two pages next to each other. Between two spreads lies one leaf. A phone shows one page at a time, and a tap turns it.
- **A page that turns is a copy**, cut into upright strips that hang on each other, so the outer edge goes first and the card bends. Only `transform` and `opacity` move, so it stays smooth. The code is in [site/js/album.js](site/js/album.js).
- **The sounds are made in the browser**, with no sound files: [site/js/sound.js](site/js/sound.js). They are off until you turn the speaker on.
- **The puzzle cube on the desk can be solved.** It is drawn with WebGL, without a library, and loads with the first click on it: [cube.js](site/js/cube.js) has the hands and the keys, [cube-state.js](site/js/cube-state.js) the pieces and the turns, [cube-draw.js](site/js/cube-draw.js) the drawing, and [cube-desk.js](site/js/cube-desk.js) puts it back on the desk the way you left it.
- **Day and night are two sets of pictures.** The lamp on the desk is the switch.

## Folders

| Folder              | What it holds                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `site/`             | The website: the page, `css/`, `js/`, `fonts/`, `films/` and `img/`, sorted by what a picture shows |
| `site/black-print/` | A preview of a new look, at [alp.isik.no/black-print](https://alp.isik.no/black-print/)             |
| `art/`              | The paintings that the pictures of the book and the desk are made from                              |
| `scripts/pictures/` | Makes those pictures, with their light and shadow                                                   |
| `scripts/films/`    | Films the real apps for the prints                                                                  |
| `tests/`            | Goes through the album in Chrome, and solves the cube                                               |
| `docs/`             | [Decisions](docs/decisions.md) and [the words](docs/words.md)                                       |
| `devlog/`           | [How the site grew](devlog/README.md)                                                               |

## Check it

```
npm ci
npm run lint
npm run format:check
npm test
```

The tests use the Chrome on your computer.

## Go live

A push to `main` that changes `site/` puts it on GitHub Pages ([deploy.yml](.github/workflows/deploy.yml)). The picture for link previews, `site/share.jpg`, is the open album at 1200 x 630.

## Make the pictures again

| Command                             | Makes                                                     | Needs                                                   |
| ----------------------------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| `python scripts/pictures/desk.py`   | The desk and the things on it                             | Python with Pillow and NumPy                            |
| `python scripts/pictures/book.py`   | The covers, the pages and the edges of the book           | The same                                                |
| `npm run gold`                      | The gold print of the covers. Run `book.py` after it      | Chrome                                                  |
| `npm run film:earth`                | The films and pictures of Postcard Earth                  | ffmpeg, and a `.env` as in [.env.example](.env.example) |
| `npm run film:apps`                 | The films and pictures of ChoreLog and Pull the Lever     | The same                                                |
| `python scripts/pictures/prints.py` | The prints, from what the two film scripts left in `raw/` | Python with Pillow                                      |

The film scripts need the app itself running on your computer. They never call a live service.

## Fonts

[Fraunces](https://github.com/undercasetype/Fraunces), [Besley](https://github.com/indestructible-type/Besley) and Nothing You Could Do by Kimberly Geswein, all under the SIL Open Font License. The licenses are in [site/fonts](site/fonts). The painted pictures are AI-made, over many rounds of feedback.
