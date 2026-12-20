import argparse
import html
import json
import sys

HEADINGS = {"HEADING_1": "#", "HEADING_2": "##", "HEADING_3": "###", "HEADING_4": "####", "HEADING_5": "#####"}
CODE_MARK = "\ue907"
BRACKETS = "「」『』（）()【】、。"


def load_json(path):
    return json.load(open(path)) if path else {}


def find_tab(doc, title):
    for tab in doc["content"]["tabs"]:
        if tab["tabProperties"]["title"] == title:
            return tab["documentTab"]
    sys.exit(f"tab not found: {title}")


def image_only(paragraph):
    objects = [e["inlineObjectElement"]["inlineObjectId"] for e in paragraph["elements"] if "inlineObjectElement" in e]
    text = "".join(e.get("textRun", {}).get("content", "") for e in paragraph["elements"]).strip()
    return objects[0] if len(objects) == 1 and not text else None


def image_alt(tab, object_id, alts):
    embedded = tab["inlineObjects"][object_id]["inlineObjectProperties"]["embeddedObject"]
    return alts.get(object_id) or embedded.get("description") or embedded.get("title") or object_id


def figure_html(src, alt, caption):
    img = f'<img src="{html.escape(src)}" alt="{html.escape(alt)}">'
    sub = f"<br><sub>{html.escape(caption)}</sub>" if caption else ""
    return f'<p align="center">{img}{sub}</p>'


def paragraph_markdown(paragraph, images, alts):
    out = ""
    for element in paragraph["elements"]:
        if "textRun" in element:
            run = element["textRun"]
            text = run["content"].replace(CODE_MARK, "").replace("\u000b", "\n")
            style = run.get("textStyle", {})
            core = text.rstrip("\n")
            tail = text[len(core):]
            if not core:
                out += tail
                continue
            url = style.get("link", {}).get("url")
            if url:
                core = core if core == url else f"[{core}]({url})"
            if style.get("bold") and core.strip():
                lead = core[: len(core) - len(core.lstrip())]
                trail = core[len(core.rstrip()):]
                inner = core.strip()
                open_marks = inner[: len(inner) - len(inner.lstrip(BRACKETS))]
                inner = inner[len(open_marks):]
                close_marks = inner[len(inner.rstrip(BRACKETS)):]
                inner = inner[: len(inner) - len(close_marks)]
                core = f"{lead}{open_marks}**{inner}**{close_marks}{trail}"
            out += core + tail
        elif "inlineObjectElement" in element:
            object_id = element["inlineObjectElement"]["inlineObjectId"]
            out += f"![{alts.get(object_id, object_id)}]({images.get(object_id, 'IMG:' + object_id)})"
    return out.rstrip("\n")


def table_markdown(table, images, alts):
    rows = []
    for row in table["tableRows"]:
        cells = [
            " ".join(paragraph_markdown(c["paragraph"], images, alts) for c in cell["content"] if "paragraph" in c).replace("\n", " ")
            for cell in row["tableCells"]
        ]
        rows.append("| " + " | ".join(cells) + " |")
    rows.insert(1, "|" + "---|" * len(table["tableRows"][0]["tableCells"]))
    return "\n".join(rows)


def collect_blocks(tab, images, alts):
    blocks = []
    in_code = False
    code = []
    for block in tab["body"]["content"]:
        if "table" in block:
            blocks.append(("p", table_markdown(block["table"], images, alts)))
            continue
        if "paragraph" not in block:
            continue
        paragraph = block["paragraph"]
        raw = "".join(e.get("textRun", {}).get("content", "") for e in paragraph["elements"])
        style = paragraph["paragraphStyle"].get("namedStyleType", "NORMAL_TEXT")
        if raw.startswith(CODE_MARK):
            if in_code:
                blocks.append(("p", "```\n" + "\n".join(code).strip("\n") + "\n```"))
                in_code = False
                code = []
                if raw.strip(CODE_MARK + "\n") == "":
                    continue
            else:
                in_code = True
                code = [raw.lstrip(CODE_MARK).rstrip("\n")]
                continue
        elif in_code:
            code.append(raw.rstrip("\n"))
            continue
        if style == "TITLE":
            continue
        object_id = image_only(paragraph)
        if object_id:
            blocks.append(["fig", images.get(object_id, "IMG:" + object_id), image_alt(tab, object_id, alts), ""])
            continue
        centered = paragraph["paragraphStyle"].get("alignment") == "CENTER"
        if centered and raw.strip() and blocks and blocks[-1][0] == "fig" and not blocks[-1][3]:
            blocks[-1][3] = raw.strip().replace("\u000b", " ")
            continue
        text = paragraph_markdown(paragraph, images, alts)
        if text.startswith("【編集メモ】"):
            continue
        if raw.strip() == "TODO":
            blocks.append(("todo", ""))
            continue
        if style in HEADINGS:
            blocks.append(("h", HEADINGS[style] + " " + text.strip(), int(style[-1])))
            continue
        if "bullet" in paragraph:
            level = paragraph["bullet"].get("nestingLevel", 0)
            blocks.append(("li", "  " * level + "- " + text))
            continue
        if text.strip():
            blocks.append(("p", text))
    return blocks


def drop_unwritten(blocks):
    blocks = [b for b in blocks if b[0] != "todo"]
    while True:
        kept = []
        for i, block in enumerate(blocks):
            following = blocks[i + 1] if i + 1 < len(blocks) else None
            if block[0] == "h" and (following is None or (following[0] == "h" and following[2] <= block[2])):
                continue
            kept.append(block)
        if len(kept) == len(blocks):
            return kept
        blocks = kept


def render(blocks):
    out = []
    previous = None
    for block in blocks:
        if block[0] == "fig":
            out.append(figure_html(*block[1:]))
        elif block[0] == "li" and previous == "li":
            out[-1] += "\n" + block[1]
        else:
            out.append(block[1])
        previous = block[0]
    return "\n\n".join(out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("doc")
    parser.add_argument("--tab", default="プロジェクト詳細")
    parser.add_argument("--images")
    parser.add_argument("--alts")
    parser.add_argument("--list-images", action="store_true")
    args = parser.parse_args()
    doc = json.load(open(args.doc))
    tab = find_tab(doc, args.tab)
    if args.list_images:
        for object_id, obj in tab.get("inlineObjects", {}).items():
            print(object_id, obj["inlineObjectProperties"]["embeddedObject"]["imageProperties"]["contentUri"])
        return
    print(render(drop_unwritten(collect_blocks(tab, load_json(args.images), load_json(args.alts)))))


if __name__ == "__main__":
    main()
