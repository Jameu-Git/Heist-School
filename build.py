"""Joins src/ into one self-contained file, heist-school.html. Usage: python build.py"""
import json, pathlib, re

root = pathlib.Path(__file__).parent
src = root / "src"
read = lambda p: (src / p).read_text(encoding="utf-8")
CORE = ["shared.js", "net.js", "frame.js", "jobs/common.js", "*jobs", "play.js"]
APP = ["story.js", "portraits.js", "sound.js", "editor.js", "app.js"]


def safe(js):  # a literal </script inside code would end the tag it sits in
    return re.sub(r"</(script)", r"<\\/\1", js, flags=re.I)


def data(value):
    return json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")


def scripts(names):
    jobs = sorted(p.name for p in (src / "jobs").iterdir() if p.is_dir())
    code = {j: {"server": read(f"jobs/{j}/server.js"), "fix": read(f"jobs/{j}/fix.js")} for j in jobs}
    parts = [
        f"const WORKER_SOURCE = {data(read('shared.js') + read('sql.js') + read('server.js'))};",
        f"const PELICAN_CSS = {data(read('pelican.css'))};",
        f"const JOB_CODE = {data(code)};",
    ]
    for n in names:
        parts += [read(f"jobs/{j}/job.js") for j in jobs] if n == "*jobs" else [read(n)]
    return "<script>\n" + safe("\n".join(parts)) + "\n</script>"


def build():
    page = read("index.html")
    page = page.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + read("style.css") + "</style>")
    page = page.replace("<!-- scripts -->", scripts(CORE + APP))
    (root / "heist-school.html").write_text(page, encoding="utf-8", newline="\n")
    print(f"heist-school.html: {len(page.encode()) / 1024:.0f} KB")


if __name__ == "__main__":
    build()
