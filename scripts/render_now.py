"""Render _data/now.yml into README.md between the now markers."""

import datetime
import pathlib
import re
import sys
import urllib.request

import yaml

SOURCE = pathlib.Path(__file__).resolve().parent.parent / "_data" / "now.yml"
SITE = "https://chrisdeso.com"
README = pathlib.Path(__file__).resolve().parent.parent / "README.md"
START, END = "<!-- now:start -->", "<!-- now:end -->"


def link(text, url):
    if url.startswith("/"):
        url = SITE + url
    return f"[{text}]({url})"


def render(now):
    updated = now["updated"]
    if isinstance(updated, (datetime.date, datetime.datetime)):
        updated = updated.strftime("%b %-d, %Y")
    lines = [f"**Now** · [from chrisdeso.com/now]({SITE}/now/) · updated {updated}", ""]
    if now.get("headline"):
        lines += [now["headline"].strip(), ""]
    for section in now.get("sections", []):
        lines.append(f"*{section['label'].capitalize()}*")
        for item in section.get("items", []):
            text = item["text"].strip()
            line = link(text, item["url"]) if item.get("url") else text
            links = [link(l["label"], l["url"]) for l in item.get("links", [])]
            if links:
                joined = links[0] if len(links) == 1 else ", ".join(links[:-1]) + " or " + links[-1]
                line += " " + joined + "."
            lines.append(f"- {line}")
        lines.append("")
    return "\n".join(lines).rstrip()


def main():
    source = sys.argv[1] if len(sys.argv) > 1 else str(SOURCE)
    if source.startswith("http"):
        with urllib.request.urlopen(source, timeout=30) as r:
            raw = r.read().decode()
    else:
        raw = pathlib.Path(source).read_text()
    block = f"{START}\n{render(yaml.safe_load(raw))}\n{END}"
    readme = README.read_text()
    pattern = re.compile(re.escape(START) + ".*?" + re.escape(END), re.S)
    if not pattern.search(readme):
        sys.exit(f"markers {START} / {END} not found in README.md")
    README.write_text(pattern.sub(lambda _: block, readme))


if __name__ == "__main__":
    main()
