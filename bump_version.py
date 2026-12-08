"""Advance the game version and publish its module URLs in the same HTML write."""
import json
import re
from pathlib import Path


def bump(entry):
    source = entry.read_bytes()
    pattern = rb'<meta name="game-version" content="([0-9]+)\.([0-9]+)\.([0-9]+)">'
    matches = list(re.finditer(pattern, source))
    if len(matches) != 1:
        raise ValueError("Expected exactly one game-version meta tag in index.html")
    match = matches[0]
    minor = str(int(match[2]) + 1).encode()
    version = b".".join((match[1], minor, match[3])).decode()
    updated = source[:match.start(2)] + minor + source[match.end(2):]
    imports = {"./" + p.name: "./" + p.name + "?v=" + version
               for p in sorted(entry.parent.glob("*.js"))}
    if "./game.js" not in imports:
        raise ValueError("Missing game.js next to index.html")
    newline = b"\r\n" if b"\r\n" in source else b"\n"
    mapping = json.dumps({"imports": imports}, indent=2).encode().replace(b"\n", newline)
    tag = rb'(<script type="importmap" id="game-modules">).*?(</script>)'
    updated, count = re.subn(tag, lambda m: m[1] + newline + mapping + newline + m[2], updated, flags=re.S)
    if count != 1:
        raise ValueError("Expected exactly one game-modules import map in index.html")
    pending = entry.with_suffix(".html.tmp")
    pending.write_bytes(updated)
    pending.replace(entry)
    return version


if __name__ == "__main__":
    print("v " + bump(Path(__file__).with_name("index.html")))
