from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
LOGO_FILES = ("assets/nexbit-logo.svg", "assets/nexbit-mark.svg")
BRANDED_PAGES = ("index.html", "admin.html", "dashboard.html", "crm.html")


def main():
    errors = []
    for relative in LOGO_FILES:
        path = ROOT / relative
        if not path.is_file():
            errors.append(f"Missing brand asset: {relative}")
            continue
        try:
            root = ET.parse(path).getroot()
        except ET.ParseError as exc:
            errors.append(f"Invalid SVG {relative}: {exc}")
            continue
        if not root.tag.endswith("svg") or not root.attrib.get("viewBox"):
            errors.append(f"SVG must have a root viewBox: {relative}")

    for relative in BRANDED_PAGES:
        path = ROOT / relative
        if not path.is_file():
            errors.append(f"Missing branded page: {relative}")
            continue
        content = path.read_text(encoding="utf-8")
        if "assets/nexbit-logo.svg" not in content:
            errors.append(f"Primary logo not referenced by {relative}")
        if "assets/nexbit-mark.svg" not in content:
            errors.append(f"Brand favicon not referenced by {relative}")
        if "\\\\n" in content:
            errors.append(f"Unexpected escaped newline in {relative}")

    if errors:
        raise SystemExit("\\n".join(errors))
    print("NexBit brand identity: PASS (2 valid SVG assets, 4 branded pages)")


if __name__ == "__main__":
    main()
