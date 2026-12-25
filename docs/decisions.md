# Decisions

What the site does on purpose, and why.

## Two looks

- **The black print is the front page, the photo album is one click away.** The black print shows how the apps work inside, and that is what a developer looks for. The album shows the same projects as a story.
- **The switch stands next to the ways to reach me, on the first page of each look**, with the same words. The look that is open has a small square.
- **Old addresses still work.** The album stood at `/` first, so `/#lever` opens that page of the album. The black print stood at `/black-print/` for a short time, so that leads to the front page.
- **Each look has its own files, and both show the same films and pictures.** A fact that stands in both must be the same: `tests/two-looks.spec.js` compares them.

## The black print

- **It is made for somebody who has never heard of me.** So the first line is my road, not only my school: that is what I have and others do not. The words must make sense with no help.

- **Everything is drawn in one color.** The only color is in the apps, in my photo and in the things on my road, so the eye goes there.
- **The drawings are the signature of the page, so every project shows its own, and none is hidden.** On a wide screen each one opens by itself once, a moment after it came into view: the app is seen whole first, and nobody has to find out that it opens. A drawing that the visitor closed stays closed. With less motion all are open from the start.
- **An action shows its result first, then how it happened.** A press on "Turn to the night side" gives the whole night within a second. Only then the layers come apart and the light goes through them. The other way round the page looked broken: boxes came, and the night only at the end. The screen of the app never gets darker, and it keeps its result to the last step. So a drawing that did not open yet waits for the action, not for the scroll.
- **The visitor always wins over an action.** A hand on the slider pauses it, a scroll by hand is never pulled back, and out of view it waits. It also waits for its film on a slow line, so the words never run ahead of the picture.
- **A stand-in font with the widths of Jost** shows until Jost is here (`page.css`). With a plain fallback, everything under the name moved 74 px on a phone.
- **Only the way to the current step has a line.** It leaves a part on the side of the next layer, and goes behind the layers in between, so it crosses no words.
- **Each open stack stands exactly in the middle of its paper**, with the same room left and right. The apps have different shapes, so without this each drawing leans to another side (`--start` in `drawing.css`).
- **A joke stands next to what it is about**, and each one only once on this page: the exits at cabin crew, the trash at ChoreLog, the ex's car at Pull the Lever. A line that needs something from further down the page to make sense does not go at the top.
- **The layers come apart one after the other**, and the slider always comes to rest at a whole layer. It is one plain line at the top, and only the texts stand under the layers. Under the drawing, with ticks, it crossed the lines to the texts and looked like a second scale. There is one view of it for everybody: a drag does not turn it.
- **On a phone the layers stand below each other**, and stay closed until a tap: the page is long enough.
- **One line divides the page into its parts**, with the same room above and below it. It is brighter than the lines inside a project.
- **How I got here is a road with a thing from each stop**, the same five things as in the photo album. They say what each time was before anybody reads a word, and they tie the two looks together. The last stop is free: that is the job I look for. The years stand there as words: a line to scale takes work to read.
- **It is dark by day too.** A blueprint has one color of paper.

### Its details

- **Each project has one detail to play with**, under the words "Try it". It shows how one hard thing works, with the rules and the numbers of the real app, and never something the app does not do. When an app changes that rule, change its file in `site/black-print/js/details/` too.
- **On the globe the city stays in view and the light moves over it.** In the app the light is always the one of now, and only the globe turns. Here the hour can move, and the line between day and night must cross the city when the sun crosses the horizon in the picture next to it.
- **The land is one bit for each dot** (3 KB), from the world map of Postcard Earth, an older app of mine, whose coasts are from Natural Earth (public domain): `scripts/globe/make-land.py`.
- **Only the answer can get lost, not the log on its way there.** A log that never arrives is the easy case: nothing was saved.
- **A detail out of view draws nothing.**
- **The films of Meanwhile show only its globe, both at the same moment:** day in America, night in Europe. The pictures of the cameras belong to their owners, so none is in a film. The app runs with its saved answers, so a new film looks the same.

## The book of the album

- **The shut album is seen from right above.** Only a little of its thickness looks out at the open side, nothing at the foot.
- **The shut album lies in the middle of the screen, with nothing next to it.** The book itself is the button. It slides over while its cover turns, so the open book is in the middle too.
- **It opens by itself once per visit**, on the pages with the photo. A click, a key or a scroll ends the opening. With reduced motion, or an address of a page, it does not play. It also waits for the pictures of the cover: on a very slow line the album is open at once.
- **"Hi, I'm Alp." is a real page of the book**, not only a part of the opening. Back always goes one page back, and the book shuts only after its first page.
- **Fast presses count from the page that you go to**, not from the one that still loads. Else four presses move one page.
- **The last words are a card on the back cover.** On a phone they are a page.
- **Every page has a small number at its foot, and the number turns the page.** The corners of the paper lie flat.
- **A click turns the page only on empty paper**, next to the page numbers and the arrow keys. A drag from the outer edge turns it too. A click on a picture, a caption, a label or a text stays on the page: it should not take the visitor away.
- **On a phone a tap on the page turns it, with no arrow buttons:** the left side goes back, the rest goes on, also on a picture, because there is hardly any empty paper. A swipe does the same. Links and buttons do their own work. The first page says it once, in handwriting. There is no bar and no page number at the foot: the page gets the room.
- **The browser's Back button only does its own job:** it goes to the page before, also with the puzzle cube or the code box open. A page never changes what the buttons of the browser do. The cube and the box have a Close button and Escape.
- **The picture comes first, then the buttons**, on every page of an app.
- **The tabs stand at the side of the book**, and a far tab flips through all the pages on the way.

## What moves in the album

- **Only the real apps move.** The pencil drawings are part of the paper: they never draw themselves, fade in or load late.
- **Only `transform` and `opacity` change while a page turns.** The site must be smooth on a normal laptop and phone, so there is no video that follows the scroll.
- **Reduced motion is respected:** no turns, no slides, and the films wait for a click.

## The desk of the album

- **Everything has its real size.** One scale for the whole desk comes from the height of the shut album (36 cm), and the real sizes stand in one table in `scripts/pictures/desk.py`. A new thing gets one line there. A big thing may lie partly outside of the window, but nothing covers the book, a tab, a switch or another thing. The tabs lie over the edge of the saucer: next to them the window would cut the cup in half.
- **A phone and an upright tablet show only the album.** There is no room next to it, and tiny things would look wrong.
- **The lamp is the switch for day and night, the speaker the one for the sound.** They stand at the top right, where people look for them. Each has one slide switch on it: the knob shows what is on now, and the slot glows. On a phone only the two switches show, next to the tabs.
- **No text on hover, anywhere.** Every control has a name for a screen reader.
- **The sound starts off, and the choice is not saved.** A page that makes a sound by itself is rude.
- **Light has one direction.** By day it comes from a window at the upper left, at night from the lamp at the upper right. Every shadow follows it.
- **The puzzle cube can be solved, and nothing of it loads before the click on it.** Most visitors never pick it up, so they do not pay for it. It has no counter, timer or best score. The one on the desk is made of painted tiles, and the page lays them in a new order, so it lies there the way a visitor left it.
- **The things lie tidy:** level, in line, with even spaces.

## The words

- **Plain and short.** A line that needs a second read goes.
- **One code link for each app: "Read the code".** Only the black print also links to single files: from the lines of code that it shows, at the commit they are from. Its text and that of the file must be the same, to the letter.
- **"What I work with" is four plain lists**, right under the name. Why: a recruiter reads what he can do first, and then sees the projects that prove it.
- **In the album, handwriting only on the pictures.** The text on the pages is Fraunces in its roundest cut (SOFT 100): easy to read.

## The code

- **No framework and no build step.** It is two pages, so plain files are the simplest thing that works.
- **Without its script the black print shows everything but the projects**, and says where their code is.
- **Without its script the album still shows Hello**, with the mail and the links: also when the script breaks at its start or takes longer than 6 seconds. The rest needs the script, so it stays away.
- **It is live on GitHub Pages.** The site is only files, so it needs no server of its own.
- **All pages of the album are in one HTML file**, so a screen reader and a search engine find every word.
- **The pictures of the book and the desk come from scripts.** Never edit one by hand: change the script or the painting, and run it again.
