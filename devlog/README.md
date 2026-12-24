# Devlog

One short entry for each work session, the newest first.

## 2026-12-24: live at alp.isik.no

- Every push to `main` that changes the site puts it on GitHub Pages.
- A link to the site shows a picture of the open album, and a wrong address shows a page that leads back to it.

## 2026-12-24: a review of the whole site

- About 35 bugs fixed, each with a check that showed it first. Most were two things at the same moment: a key during a page drag, a swipe during the opening, two presses on the lamp.
- When the script does not load, breaks or takes too long, the first page still shows with its links. Before, a visitor saw an empty desk.
- The open pages and the photo load first. On a slow line the first page is there after 4 to 5 seconds, where the old one still showed a dark book.
- A click on a picture or on text does not turn the page any more. Empty paper, the edges, the page numbers and the arrow keys do.
- The CV is on the postcard and on the back cover.
- A phone loads no desk things, and all five small prints of a row fit on a narrow one.
- A tap turns the page on a phone. The arrow buttons and the wood bar under the page are gone, so the page is taller. A small phone has the same proportions as a large one.
- The page numbers on a wide screen are brighter.
- Back closes the open puzzle cube and stays on the page.
- The drawing of the tracks stands above the group picture of Pull the Lever, next to the two short lines.

![The open album on the desk](../docs/album.webp)

## 2026-12-24: page numbers, and flat paper

- Every page has a small number at its foot, and a click on it turns the page. The lifted corners are gone.
- On every page of an app the picture comes first, then the buttons.
- The title and the text of About me do not jump any more when the page lies down. The page that turns is a copy without ids, and one style hung on an id. A test now compares every page with its copy.
- The puzzle cube stands at the top left, under the plant.
- The first page of Pull the Lever has a new pencil drawing: a track that splits in two, as in the game.

## 2026-12-23: a puzzle cube to solve

- A click on the puzzle cube takes it up from the desk: it opens large, in 3D. A drag on a tile turns its layer, a drag beside the cube looks around it, and the keyboard can do the same.
- The painted cube of the desk is gone. The new one shows all three layers. It is built from the painted tiles of the old one, and the page lays them in a new order. So it lies on the desk the way a visitor left it, by day and by night.
- The tiles are not shapes of their own: one small program for the graphics card paints them on 26 black blocks with round edges, with the soft plastic look of the painted ones.
- All of it is 5 small files that load with the click. No library.

![The puzzle cube in the hand](2026-12-23-puzzle-cube.webp)

## 2026-12-23: real sizes on the desk

- Everything on the desk has its real size next to the album: a latte is almost half as wide as an open page is high. One scale and one table of real sizes, so a new thing needs one line.
- The shut album is seen from right above: only a little of its thickness looks out at the open side.
- The lamp and the speaker each got a real slide switch in place of the round icons. The one on the speaker shows a loudspeaker, not a music note: it turns on sounds, not music. Its two moving ends are gone, they looked bad.
- The latte stands next to the tabs, and the pencil and the eraser lie in the corner under it, side by side.
- The latte has a plain heart, and its cup stands in the middle of the saucer. It steams without a sound.
- Every text is proofread: shorter, and it says what each app does and how it works. On the Postcard Earth page the picture of Oslo stands above the buttons.
- No text on hover any more.

![The desk with everything in its real size](2026-12-23-real-sizes.webp)

## 2026-12-23: a repo of its own, and a calmer album

The site is a photo album on a desk, because my projects are things to look at: a painted world, a phone app and a toy game. A page of cards could not show that they move.

- The code got its own repo, with clear folders, tests in Chrome and the scripts that make the pictures.
- Back always goes one page back. The greeting was only a part of the opening, so Back from Hello shut the book. Now it is a page.
- The shut album is one book: one piece of cloth joins the cover, the black pages and the lower board. It lies in the middle and slides over while it opens.
- The lamp and the speaker moved to the top right, so all light and shadows of the night were made again.
- The pencil drawings stand still, Oslo is the first city of Pull the Lever, and each app has one code link.

![The open album on the desk](2026-12-23-album.webp)
