"""Advance the minor number stamped into the playable game entry point."""
import re
from pathlib import Path


def bump(entry):
    source = entry.read_bytes()
    pattern = rb"(?m)^const GAME_VERSION = '([0-9]+)\.([0-9]+)\.([0-9]+)';\r?$"
    matches = list(re.finditer(pattern, source))
    if len(matches) != 1:
        raise ValueError("Expected exactly one GAME_VERSION declaration in game.js")
    match = matches[0]
    minor = str(int(match[2]) + 1).encode()
    updated = source[:match.start(2)] + minor + source[match.end(2):]
    pending = entry.with_suffix(".js.tmp")
    pending.write_bytes(updated)
    pending.replace(entry)
    return b".".join((match[1], minor, match[3])).decode()


if __name__ == "__main__":
    print("v " + bump(Path(__file__).with_name("game.js")))
