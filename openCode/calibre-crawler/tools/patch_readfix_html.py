"""reader.html: no band buttons, the book's CSS wins, the help says how to turn."""
from pathlib import Path

p = Path(__file__).resolve().parent.parent / "reader.html"
data = p.read_bytes().decode("utf-8")


def rep(old, new):
    global data
    old = old.replace("\n", "\r\n")
    new = new.replace("\n", "\r\n")
    assert data.count(old) == 1, (old[:60], data.count(old))
    data = data.replace(old, new)


rep('''  /* The translation keeps the page's shape: the same blocks, spaced as the
     chapter spaces them. */
  #pagetrans .pt-body p,#pagetrans .pt-body blockquote,
  #pagetrans .pt-body dd,#pagetrans .pt-body dt{margin:0 0 .85em}
  #pagetrans .pt-body h1,#pagetrans .pt-body h2,#pagetrans .pt-body h3,
  #pagetrans .pt-body h4,#pagetrans .pt-body h5,#pagetrans .pt-body h6{
    margin:1.1em 0 .5em;line-height:1.3;font-weight:600}
  #pagetrans .pt-body h1{font-size:1.5em}
  #pagetrans .pt-body h2{font-size:1.3em}
  #pagetrans .pt-body h3{font-size:1.15em}
  #pagetrans .pt-body ul,#pagetrans .pt-body ol{
    margin:0 0 .85em 1.3em;padding:0}
  #pagetrans .pt-body li{margin:0 0 .3em}
  #pagetrans .pt-body blockquote{
    padding-left:14px;border-left:3px solid rgba(0,0,0,.18)}
  #pagetrans .pt-body pre{white-space:pre-wrap;font-size:.9em}
  #pagetrans .pt-msg{color:#8a7f6a;font-style:italic}
''',
    '''  /* The chapter's own CSS paints the translation, because the blocks carry
     the book's classes and the band carries the page's body classes. These
     rules only fill in where the book says nothing: :where() keeps them at
     zero weight, so a book's margin, size or indent always wins. */
  :where(#pagetrans .pt-body) p,:where(#pagetrans .pt-body) blockquote,
  :where(#pagetrans .pt-body) dd,:where(#pagetrans .pt-body) dt{
    margin:0 0 .85em}
  :where(#pagetrans .pt-body) h1,:where(#pagetrans .pt-body) h2,
  :where(#pagetrans .pt-body) h3,:where(#pagetrans .pt-body) h4,
  :where(#pagetrans .pt-body) h5,:where(#pagetrans .pt-body) h6{
    margin:1.1em 0 .5em;line-height:1.3;font-weight:600}
  :where(#pagetrans .pt-body) h1{font-size:1.5em}
  :where(#pagetrans .pt-body) h2{font-size:1.3em}
  :where(#pagetrans .pt-body) h3{font-size:1.15em}
  :where(#pagetrans .pt-body) ul,:where(#pagetrans .pt-body) ol{
    margin:0 0 .85em 1.3em;padding:0}
  :where(#pagetrans .pt-body) li{margin:0 0 .3em}
  :where(#pagetrans .pt-body) blockquote{
    padding-left:14px;border-left:3px solid rgba(0,0,0,.18)}
  :where(#pagetrans .pt-body) pre{white-space:pre-wrap;font-size:.9em}
  #pagetrans .pt-msg{color:#8a7f6a;font-style:italic}
''')

rep('''      <button id="ptprev" title="Previous page, translated">&#8249; Prev</button>
      <button id="ptnext" title="Next page, translated">Next &#8250;</button>
''', '''''')

rep('''      The page keeps its paragraphs, headings and lists.
      <b>Prev</b> and <b>Next</b> in the band turn the page and translate the
      new one, and a page turn with the keys does the same until you press
      <b>Show original</b>. Pick the language in the band. Google Translate
      does the work, so the internet must be on.''',
    '''      The page keeps its paragraphs, headings, lists and its own type and
      spacing. The same keys, wheel and edge clicks as the reader turn the
      page, and the new page is translated too, until you press
      <b>Show original</b>. Pick the language in the band. Google Translate
      does the work, so the internet must be on.''')

p.write_bytes(data.encode("utf-8"))
print("reader.html patched")
