#!/usr/bin/env python3
"""Generate a full theme CSS block from three base colors.

Usage:
    python tools/gen_theme.py --id my-theme --name "My Theme" --group Light \
        --bg "#F4F1EA" --accent "#8FA3A3" --text "#4A4A4A" \
        --font '"Source Serif 4",Georgia,serif' --target reader

Prints the CSS block to stdout. Derived variables are computed via HSL
adjustments so they match the palette instead of inheriting a base theme's.
"""
import argparse, colorsys

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def rgb_to_hex(rgb):
    return "#" + "".join(f"{max(0,min(255,int(round(c)))):02X}" for c in rgb)

def to_hsl(h):
    r, g, b = hex_to_rgb(h)
    h_, l, s = colorsys.rgb_to_hls(r/255, g/255, b/255)
    return h_, s, l

def from_hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    return rgb_to_hex((r*255, g*255, b*255))

def blend(a, b, t):
    ra, ga, ba = hex_to_rgb(a)
    rb, gb, bb = hex_to_rgb(b)
    return rgb_to_hex((ra + (rb-ra)*t, ga + (gb-ga)*t, ba + (bb-ba)*t))

def luminance(h):
    r, g, b = hex_to_rgb(h)
    return 0.299*r + 0.587*g + 0.114*b

def is_dark(bg):
    return luminance(bg) < 128

def derive(bg, accent, text):
    dark = is_dark(bg)
    white = "#FFFFFF"
    black = "#000000"
    # panel: slightly lighter than bg
    if dark:
        panel = blend(bg, white, 0.06)
        panel2 = blend(bg, white, 0.03)
        line = blend(bg, white, 0.14)
        muted = blend(text, bg, 0.35)
        dim = blend(text, bg, 0.55)
        accent_soft = blend(bg, accent, 0.18)
        accent_line = blend(bg, accent, 0.45)
    else:
        panel = blend(bg, white, 0.55)
        panel2 = blend(bg, white, 0.35)
        line = blend(bg, black, 0.12)
        muted = blend(text, bg, 0.35)
        dim = blend(text, bg, 0.55)
        accent_soft = blend(bg, accent, 0.18)
        accent_line = blend(bg, accent, 0.40)
    # accent ink: dark on light accent, light on dark accent
    if luminance(accent) > 140:
        accent_ink = "#0B0C0D"
    else:
        accent_ink = "#FFFFFF"
    press_bg = accent_soft
    ah, as_, al = to_hsl(accent)
    press_text = from_hsl(ah, as_, min(0.95, al + 0.12) if dark else max(0.05, al - 0.05))
    btn_bg = accent
    btn_ink = accent_ink
    btn_hover = from_hsl(ah, as_, min(0.95, al + 0.08))
    btn_line = accent
    link = accent
    hover = panel2
    sel = accent_soft
    sel_line = accent_line
    thumb = line
    err = "#E2705C" if dark else "#B12704"
    overlay = "rgba(0,0,0,.72)" if dark else "rgba(0,0,0,.55)"
    shadow = "0 2px 10px rgba(0,0,0,.55)" if dark else "0 1px 4px rgba(0,0,0,.14)"
    head_bg = accent
    head_text = accent_ink
    ah2, as2, _ = to_hsl(accent)
    head_dim = from_hsl(ah2, as2*0.6, 0.35 if dark else 0.25)
    head_item = "rgba(255,255,255,0.09)" if not dark else "rgba(255,255,255,0.06)"
    head_item_line = "rgba(255,255,255,0.24)" if not dark else "rgba(255,255,255,0.14)"
    search_bg = panel
    search_text = text
    tag_bg = panel2
    tag_text = muted
    tag_line = line
    chip_bg = accent_soft
    chip_text = press_text
    chip_line = accent_line
    badge_bg = panel2
    badge_text = muted
    badge_line = line
    scroll = line
    scroll_hover = blend(line, text if dark else black, 0.3)
    row_line = blend(bg, line, 0.5)
    return {
        "bg": bg, "panel": panel, "panel2": panel2, "line": line, "text": text,
        "muted": muted, "dim": dim, "accent": accent, "accent-soft": accent_soft,
        "accent-line": accent_line, "accent-ink": accent_ink, "press-bg": press_bg,
        "press-text": press_text, "btn-bg": btn_bg, "btn-ink": btn_ink,
        "btn-hover": btn_hover, "btn-line": btn_line, "link": link, "hover": hover,
        "sel": sel, "sel-line": sel_line, "thumb": thumb, "shadow": shadow,
        "head-bg": head_bg, "head-text": head_text, "head-dim": head_dim,
        "head-item": head_item, "head-item-line": head_item_line,
        "search-bg": search_bg, "search-text": search_text, "tag-bg": tag_bg,
        "tag-text": tag_text, "tag-line": tag_line, "chip-bg": chip_bg,
        "chip-text": chip_text, "chip-line": chip_line, "badge-bg": badge_bg,
        "badge-text": badge_text, "badge-line": badge_line, "overlay": overlay,
        "scroll": scroll, "scroll-hover": scroll_hover, "err-text": err,
        "row-line": row_line,
    }

def build_block(theme_id, d, target, font=None):
    # variable name mapping: library uses --var, reader uses --app-var
    prefix = "--app-" if target == "reader" else "--"
    lines = [f'html[data-{"apptheme" if target=="reader" else "theme"}="{theme_id}"]{{']
    # order matters for readability; use a fixed key order
    order = ["bg","panel","panel2","line","text","muted","dim","accent","accent-soft",
             "accent-line","accent-ink","press-bg","press-text","btn-bg","btn-ink",
             "btn-hover","btn-line","link","hover","sel","sel-line","thumb","shadow",
             "head-bg","head-text","head-dim","head-item","head-item-line",
             "search-bg","search-text","tag-bg","tag-text","tag-line","chip-bg",
             "chip-text","chip-line","badge-bg","badge-text","badge-line","overlay",
             "scroll","scroll-hover","err-text","row-line"]
    parts = []
    if target == "reader" and font:
        parts.append(f'{prefix}ui:{font}')
    for k in order:
        v = d[k]
        parts.append(f'{prefix}{k}:{v}')
    lines.append("  " + "; ".join(parts) + ";}")
    return "".join(lines)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--bg", required=True)
    ap.add_argument("--accent", required=True)
    ap.add_argument("--text", required=True)
    ap.add_argument("--target", choices=["library","reader"], default="library")
    ap.add_argument("--font", default=None)
    args = ap.parse_args()
    d = derive(args.bg, args.accent, args.text)
    print(build_block(args.id, d, args.target, args.font))

if __name__ == "__main__":
    main()
