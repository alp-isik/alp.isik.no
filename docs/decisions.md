# Decisions

What the album does on purpose, and why.

## The book

- **The shut album lies in the middle of the screen, with nothing next to it.** The book itself is the button. It slides over while its cover turns, so the open book is in the middle too.
- **It opens by itself once per visit**, on the pages with the photo. A click, a key or a scroll ends the opening. With reduced motion, or an address of a page, it does not play.
- **"Hi, I'm Alp." is a real page of the book**, not only a part of the opening. Back always goes one page back, and the book shuts only after its first page.
- **Fast presses count from the page that you go to**, not from the one that still loads. Else four presses move one page.
- **The last words are a card on the back cover.** On a phone they are a page.
- **The tabs stand at the side of the book**, and a far tab flips through all the pages on the way.

## What moves

- **Only the real apps move.** The pencil drawings are part of the paper: they never draw themselves, fade in or load late.
- **Only `transform` and `opacity` change while a page turns.** The site must be smooth on a normal laptop and phone, so there is no video that follows the scroll.
- **Reduced motion is respected:** no turns, no slides, and the films wait for a click.

## The desk

- **The lamp is the switch for day and night, the speaker the one for the sound.** They stand at the top right, where people look for them. They have no text on hover, but a name for a screen reader.
- **The sound starts off, and the choice is not saved.** A page that makes a sound by itself is rude.
- **Light has one direction.** By day it comes from a window at the upper left, at night from the lamp at the upper right. Every shadow follows it.
- **The things lie tidy:** level, in line, with even spaces.

## The words

- **Plain and short.** A line that needs a second read goes.
- **One code link for each app: "Read the code".** No links to single files, tests or docs. The one other link is the first 12-line clock, because it is part of the story.
- **"What I work with" is four plain lists.**
- **Handwriting only on the pictures.** The text on the pages is Fraunces: easy to read.

## The code

- **No framework and no build step.** It is one page, so plain files are the simplest thing that works.
- **All pages are in one HTML file**, so a screen reader and a search engine find every word.
- **The pictures of the book and the desk come from scripts.** Never edit one by hand: change the script or the painting, and run it again.
