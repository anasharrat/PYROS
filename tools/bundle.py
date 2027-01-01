"""Make a single offline copy, including attribution and font licenses."""
import base64
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = (root / "index.html").read_text()
styles = (root / "src/style.css").read_text()


def font(match):
    content = (root / "vendor" / match[1]).read_bytes()
    return "url(data:font/woff2;base64," + base64.b64encode(content).decode() + ")"


styles = re.sub(r"""url\(['"]?\.\./vendor/([^'")]+\.woff2)['"]?\)""", font, styles)
page = re.sub(r'<link rel="stylesheet" href="src/style.css"\s*/?>',
              lambda _: "<style>"+styles+"</style>", page)


def inline(match):
    js = (root / match[1]).read_text().replace("</script", "<\\/script")
    return "<script>"+js+"</script>"


page = re.sub(r'<script src="([^"]+)"></script>', inline, page)
assert '<script src=' not in page and '../vendor/' not in page
credits = [p.read_text() for p in sorted((root / "vendor").glob("*LICENSE.txt"))]
page += "\n<!--\n"+("\n".join(credits)).replace("--", "- -")+"\n-->"
dest = root / "dist/PYROS.html"
dest.parent.mkdir(exist_ok=True)
dest.write_text(page)
print("Offline copy", dest, dest.stat().st_size, "bytes")
