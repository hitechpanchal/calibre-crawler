# Mind Map Feature

## What
A visual mind map of a book or of a chosen chapter. Nodes hold ideas, quotes,
characters, places and notes as keywords. Branches show how they connect. The
map opens in the reader side panel.

## Tony Buzan's rules
Taken from *Mind Map Mastery: The Complete Guide* (Tony Buzan), Chapter 2,
"The Laws of Mind Mapping", and Chapter 3, "Myths and Misconceptions".

1. Use a blank sheet in landscape. Leave room for sub-branches.
2. Draw a central image or topic in the centre, in at least three colours.
3. Use images, symbols, codes and dimension.
4. Select keywords and write them in capital letters.
5. Put each word or image on its own branch.
6. Radiate curved branches. Make them thick near the centre and thin outward.
7. Keep each branch about as long as its word or image.
8. Use colour throughout, with a colour code for branches.
9. Use arrows and connecting lines for links between branches.
10. Leave space between branches for clarity.

A true mind map has a clear central concept and image, radiates from the
centre, has one keyword per branch, uses colour and images throughout, and
looks organic and clear. It is not a spider diagram, pyramid or concept map.

## Templates
Each template sets the central topic (book title, or chapter title for the
Chapter map) and 5-6 main branches (Buzan's Basic Ordering Ideas). Main
branches get their own colour and curved thick-to-thin branches.

- Book overview: Characters, Themes, Plot, Ideas, Questions, Quotes
- Chapter map: Key ideas, People, Events, Evidence, Links, Questions
- Character study: Traits, Actions, Relationships, Motives, Change, Quotes
- Theme study: Meaning, Examples, Evidence, Opposites, Links, Questions
- Problem solving: Facts, Ideas, Pros, Cons, Solutions, Next steps
- 5W1H (event): Who, What, When, Where, Why, How
- Word or concept: Meaning, Examples, Synonyms, Contrasts, Memory hook, Questions
- Blank map: centre only

## How it works
- Storage: `books[key].mindmaps` in `user/reader-state.json` with the book's
  annotations and notes. Keys are `book` (whole book) and `c<N>` (chapter N).
  The old `books[key].mindmap` map reads as the whole-book map. Each node has:
  id, label (one keyword), x, y, parent (branch id; empty for the centre),
  colour (#rrggbb), shape ("rect", "circle", "ellipse", "underline"; empty
  or "rect" draws a rounded rectangle). Each scope also keeps the template
  id, branch thickness (`branch`, 0.4 to 2.4, default 1), title and update
  time. Limits: 400 nodes per map, 200 characters per label, 600 scopes.
- Server: `GET /api/reader/mindmap?key=...&scope=book|c<N>` returns the map
  and all maps; `POST /api/reader/mindmap` takes `scope` and `op` = `save`
  (replace the map), `delete` (one node; children move up to its parent) or
  `clear`. Each reply includes the updated book state, like the notes
  endpoints. The manifest's `state` includes `mindmaps` and `mindmap`.
- Export: `GET /api/reader/export-mindmap?key=...&scope=...&fmt=pdf&orient=landscape|portrait`
  returns a vector PDF drawn with the standard library only. `scope=all`
  makes one page per map of the book (whole-book map, then chapters in
  order). PNG export is made in the browser from an SVG of the map.
- Client: `js/reader-main.js` normalizes old localStorage lists and moves them
  to the server. A local cache (`mindmap:<key>`) keeps the map when offline.
  The canvas is an SVG (620 x 460). Each branch is a cubic Bezier outline that
  starts thick at the parent node and tapers thin toward the child node (main
  branches 11 px to 4 px, multiplied by the map's `branch` thickness). Nodes
  can be dragged, recoloured and given a shape (rectangle, circle, ellipse,
  underline). The Nodes list has Edit and Delete for each node. PNG and PDF
  exports use the same shapes and thickness.
- UI: side panel tab "Mind map" with scope menu (Whole book / This chapter),
  template picker, Apply, + Node, Pop out (big window, Back to panel or Esc),
  canvas, shape picker (Selected node / Central node / All nodes), Lines
  thickness slider, 34 colour swatches plus a custom colour box, export controls
  (PNG/PDF, landscape/portrait), All maps PDF, Reset map, hint and node list.

## Not done yet
- Cross-link arrows between branches (Buzan law 9).
- Images or symbols in nodes (Buzan law 3).
- SVG or Markdown export.
- Auto-seed from chapter titles or highlights.
- Zoom and pan on the canvas.
