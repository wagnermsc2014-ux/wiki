"""Build the KOZ Chaos Wiki: pages/*.md + assets/ -> index.html (one self-contained file).

Usage: python3 build.py <content_dir> <template.html> <out.html>
Each page is a markdown file with a small front matter block (id, title, section, order, updated).
Links written as [text](page-id) become in-app links. Images under assets/ are embedded.
"""
import base64, html, json, mimetypes, re, sys
from pathlib import Path
import markdown

content, template, out = map(Path, sys.argv[1:4])
FILES = "--files" in sys.argv[4:]  # keep images as separate files (GitHub Pages); default embeds them (claude.ai artifacts)

def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def layout(h):
    """Split a page at each <h2>. A section that holds images puts them in a side column next to its text."""
    parts = re.split(r"(?=<h2[ >])", h)
    out = ['<div class="lead">%s</div>' % parts[0]]
    for part in parts[1:]:
        head_end = part.index("</h2>") + 5
        head, body = part[:head_end], part[head_end:]
        figs = re.findall(r"<p>\s*(<img[^>]*>)\s*</p>", body)
        if not figs:
            out.append(head + '<div class="sec-text">%s</div>' % body)
            continue
        body = re.sub(r"<p>\s*<img[^>]*>\s*</p>", "", body)
        out.append(head + '<div class="sec"><div class="sec-text">%s</div><figure class="sec-fig">%s</figure></div>' % (body, "".join(figs)))
    return "".join(out)

pages = []
for f in sorted((content / "pages").glob("*.md")):
    raw = f.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", raw, re.S)
    meta = dict(line.split(": ", 1) for line in m.group(1).splitlines() if ": " in line)
    body = m.group(2)
    html_body = markdown.markdown(body, extensions=["tables"])
    pid = meta["id"]

    # in-app links: href="page-id" -> href="#page-id"
    html_body = re.sub(r'href="([a-z0-9-]+)"', r'href="#\1"', html_body)

    # embed images
    def embed(mm):
        p = content / mm.group(1)
        mime = mimetypes.guess_type(p.name)[0] or "image/jpeg"
        return 'src="data:%s;base64,%s"' % (mime, base64.b64encode(p.read_bytes()).decode())
    if FILES:
        html_body = re.sub(r'<img ', '<img loading="lazy" decoding="async" ', html_body)
    else:
        html_body = re.sub(r'src="(assets/[^"]+)"', embed, html_body)

    # heading anchors: <page-id>-<heading>
    def anchor(mm):
        level, inner = mm.group(1), mm.group(2)
        text = re.sub(r"<[^>]+>", "", inner)
        return '<h%s id="%s-%s">%s</h%s>' % (level, pid, slug(html.unescape(text)), inner, level)
    html_body = re.sub(r"<h([23])>(.*?)</h\1>", anchor, html_body)

    html_body = layout(html_body)
    text = re.sub(r"<!--.*?-->", "", html_body, flags=re.S)
    text = re.sub(r'<img[^>]*>', " ", text)
    text = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text))).strip()

    pages.append({"id": pid, "title": meta["title"], "section": meta["section"],
                  "order": int(meta["order"]), "updated": meta["updated"],
                  "html": html_body, "text": text})

data = json.dumps(pages, ensure_ascii=False).replace("</", "<\\/")
page = template.read_text(encoding="utf-8")
if not FILES:
    page = re.sub(r'src="(assets/[^"]+)"', embed, page)  # logo and any template images
page = page.replace("/*__DATA__*/", data)
out.write_text(page, encoding="utf-8")
icon = content / "favicon.ico"
if icon.is_file():
    dest = out.parent / "favicon.ico"
    if dest.resolve() != icon.resolve():
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(icon.read_bytes())
print(f"Built {out} with {len(pages)} pages, {len(page)//1024} KB")
