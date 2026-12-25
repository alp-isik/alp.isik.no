# alp.isik.no

**Live: [alp.isik.no](https://alp.isik.no)**

My portfolio, in two looks. A small switch on the first page of each one goes to the other.

**The black print** is the front page: each project as a technical drawing. The app comes apart into its layers as you scroll to it, from what you see down to the data. On a phone it waits for a tap. You can follow one tap through all of them, open real lines of the code, and play with one hard part of each app.

![The name, the links, what I work with, and the first project, whose layers stand apart in the middle of the drawing paper](docs/black-print.webp)

**The photo album**, at [alp.isik.no/album](https://alp.isik.no/album/), lies shut on a desk and opens by itself. You turn its pages to see the same projects, with pictures and short films of the real apps. The desk follows your system: daylight from a window, or a lamp at night.

![The open album on a desk, with a photo, a postcard and three projects](docs/album.webp)

Plain HTML, CSS and JavaScript. There is no framework and no build step: the folder `site/` is the website.

## Run it

You need Node 22 or newer.

```
npm run dev
```

Then open http://127.0.0.1:5320/.

## How the black print works

- **One file holds the projects:** [projects.js](site/black-print/js/projects.js). A new project is one entry there, with its layers, its steps and its lines of code. Its section, its drawing and its link follow by themselves.
- **One number, `--open`, says how far the layers stand apart.** CSS works out the place of each layer from it, and the slider over the drawing changes it: [drawing.css](site/black-print/css/drawing.css) and [drawing.js](site/black-print/js/drawing.js).
- **An action, such as logging a chore, is a list of steps.** The first one shows the whole result. Then a light goes the same way again from layer to layer, and one line says what happens there: [action.js](site/black-print/js/action.js).
- **Each project has one detail to play with**, made from the rules of the real app: [a globe with the real sun](site/black-print/js/details/globe.js), [a log that is sent twice](site/black-print/js/details/double-log.js) and [the drive of a tram](site/black-print/js/details/drive.js).

## How the album works

- **The book is a row of spreads**, two pages next to each other. Between two spreads lies one leaf. A phone shows one page at a time, and a tap turns it.
- **A page that turns is a copy**, cut into upright strips that hang on each other, so the outer edge goes first and the card bends. Only `transform` and `opacity` move, so it stays smooth. The code is in [site/album/js/album.js](site/album/js/album.js).
- **The sounds are made in the browser**, with no sound files: [site/album/js/sound.js](site/album/js/sound.js). They are off until you turn the speaker on.
- **The puzzle cube on the desk can be solved.** It is drawn with WebGL, without a library, and loads with the first click on it: [cube.js](site/album/js/cube.js) has the hands and the keys, [cube-state.js](site/album/js/cube-state.js) the pieces and the turns, [cube-draw.js](site/album/js/cube-draw.js) the drawing, and [cube-desk.js](site/album/js/cube-desk.js) puts it back on the desk the way you left it.
- **Day and night are two sets of pictures.** The lamp on the desk is the switch.

## Folders

| Folder              | What it holds                                                                 |
| ------------------- | ----------------------------------------------------------------------------- |
| `site/`             | The website: the front page, and the `films/` and `img/` that both looks show |
| `site/black-print/` | The styles, the code and the font of the black print                          |
| `site/album/`       | The photo album, with its own styles, code, fonts and pictures                |
| `art/`              | The paintings that the pictures of the book and the desk are made from        |
| `scripts/pictures/` | Makes those pictures, with their light and shadow                             |
| `scripts/films/`    | Films the real apps                                                           |
| `scripts/globe/`    | Makes the land of the globe from a map                                        |
| `tests/`            | Goes through both looks in Chrome, and solves the cube                        |
| `docs/`             | [Decisions](docs/decisions.md) and [the words](docs/words.md)                 |
| `devlog/`           | [How the site grew](devlog/README.md)                                         |

## Check it

```
npm ci
npm run lint
npm run format:check
npm test
```

The tests use the Chrome on your computer.

## Go live

A push to `main` that changes `site/` puts it on GitHub Pages ([deploy.yml](.github/workflows/deploy.yml)). The pictures for link previews are 1200 x 630: `site/black-print/share.jpg` for the front page, and `site/share.jpg` for the album.

## Make the pictures again

| Command                             | Makes                                                     | Needs                                                   |
| ----------------------------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| `python scripts/pictures/desk.py`   | The desk and the things on it                             | Python with Pillow and NumPy                            |
| `python scripts/pictures/book.py`   | The covers, the pages and the edges of the book           | The same                                                |
| `npm run gold`                      | The gold print of the covers. Run `book.py` after it      | Chrome                                                  |
| `npm run film:meanwhile`            | The films of Meanwhile, and their first pictures          | ffmpeg, and a `.env` as in [.env.example](.env.example) |
| `npm run film:apps`                 | The films and pictures of ChoreLog and Pull the Lever     | The same                                                |
| `python scripts/globe/make-land.py` | The land of the globe, from the map of Postcard Earth     | Python with Pillow                                      |
| `python scripts/pictures/prints.py` | The prints, from what the two film scripts left in `raw/` | Python with Pillow                                      |

The film scripts need the app itself running on your computer. They never call a live service.

## Fonts

The black print: [Jost](https://github.com/indestructible-type/Jost). The album: [Fraunces](https://github.com/undercasetype/Fraunces), [Besley](https://github.com/indestructible-type/Besley) and Nothing You Could Do by Kimberly Geswein. All are under the SIL Open Font License, and each license lies next to its font. The icons on the buttons are from [Bootstrap Icons](https://icons.getbootstrap.com) (MIT). The painted pictures are AI-made, over many rounds of feedback.
