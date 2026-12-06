"""Edit downloaded recordings for BLINK. Pass a folder holding the MP3s and Kenney OGGs listed below."""
import argparse
from pathlib import Path
import subprocess

import imageio_ffmpeg
import numpy as np

RATE = 32000
OUT = Path(__file__).resolve().parents[1] / "assets/finished/audio"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def decode(path):
    raw = subprocess.check_output([FFMPEG, "-v", "error", "-i", str(path), "-ar", str(RATE),
                                   "-ac", "2", "-f", "f32le", "-"])
    return np.frombuffer(raw, "<f4").reshape(-1, 2)


def save(name, pcm, title, author, license_url, source):
    args = [FFMPEG, "-v", "error", "-y", "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-i", "-",
            "-c:a", "libvorbis", "-q:a", "5"]
    for tag, value in dict(title=title, artist=author, license=license_url, source=source).items():
        args.extend(["-metadata", f"{tag}={value}"])
    subprocess.run(args + [str(OUT / (name + ".ogg"))], input=pcm.astype("<f4").tobytes(), check=True)


def score(slot, pcm, title, isrc, start, duration, seam, level):
    i, n, fade = round(start*RATE), round(duration*RATE), round(seam*RATE)
    loop = pcm[i:i+n].copy()
    blend = np.linspace(0, 1, fade)[:, None]
    loop[-fade:] = loop[-fade:]*(1-blend) + pcm[i-fade:i]*blend
    loop *= min(level / np.sqrt(np.mean(loop**2)), .89 / np.abs(loop).max())
    save(slot, loop, title+" (BLINK loop)", "Kevin MacLeod", "https://creativecommons.org/licenses/by/4.0/",
         "https://incompetech.com/music/royalty-free/index.html?isrc="+isrc)


def city_soundscape(folder):
    piano = decode(folder / "Mesmerize.mp3")
    # Join phrases in the natural rests, leaving the long piano decays intact.
    score("city-score", piano, "Mesmerize", "USUAN1500005", 4.5, 96, .55, .077)
    score("wall-pulse", piano, "Mesmerize", "USUAN1500005", 218, 71, .65, .075)
    for slot, filename, level in [("rain","3.ogg",.090), ("heavy-rain","1.ogg",.110),
                                  ("downpour","2.ogg",.128)]:
        rain = decode(folder / filename)
        save(slot, rain * min(level / np.sqrt(np.mean(rain**2)), .90 / np.abs(rain).max()),
             "Rain (loopable) "+filename, "Ylmir", "https://creativecommons.org/publicdomain/zero/1.0/",
             "https://opengameart.org/content/rain-loopable")
    paper = decode(folder / "bookFlip1.ogg")
    audible = np.flatnonzero(np.abs(paper).max(axis=1) > .015*np.abs(paper).max())
    paper = paper[max(0,audible[0]-160):min(len(paper),audible[-1]+960)].copy()
    paper[-320:] *= np.linspace(1,0,320)[:,None]
    save("city-chat", paper*(.60/np.abs(paper).max()), "Page turn (BLINK message)", "Kenney Vleugels",
         "https://creativecommons.org/publicdomain/zero/1.0/", "https://opengameart.org/content/50-rpg-sound-effects")


def coins(folder):
    first, second = [decode(folder / (name+".ogg")) for name in ("handleCoins", "handleCoins2")]
    # Isolate individual metallic strikes. Keep each sample's own decay and transient.
    def strike(recording, start, end, speed=1):
        clip = recording[round(start*RATE):round(end*RATE)]
        pos = np.arange(0, len(clip)-1, speed)
        clip = np.stack([np.interp(pos, np.arange(len(clip)), ch) for ch in clip.T], axis=1)
        fade = min(len(clip)//2, round(.022*RATE))
        clip[:32] *= np.linspace(0, 1, 32)[:, None]
        clip[-fade:] *= np.linspace(1, 0, fade)[:, None]
        return clip / np.abs(clip).max()

    tap = strike(second, .066, .144, 1.05)
    ping = strike(first, .142, .233)
    light = strike(second, .172, .286, 1.13)
    tail = strike(first, .231, .386, 1.10)
    for value, hits in [(10, [(0, tap, .65)]), (50, [(0, ping, .70)]),
                        (100, [(0, ping, .58), (.078, light, .66)]),
                        (500, [(0, tap, .46), (.075, light, .58), (.163, tail, .76)])]:
        cue = np.zeros((max(round(t*RATE)+len(hit) for t,hit,_ in hits), 2))
        for delay, hit, level in hits:
            start = round(delay*RATE)
            cue[start:start+len(hit)] += level*hit
        save("won-"+str(value), cue, f"BLINK {value} won (edited RPG Audio)", "Kenney Vleugels",
             "https://creativecommons.org/publicdomain/zero/1.0/", "https://opengameart.org/content/50-rpg-sound-effects")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_dir", type=Path)
    folder = parser.parse_args().source_dir
    city_soundscape(folder)
    title = "Porch Swing Days - slower"
    score("forest-score", decode(folder / (title+".mp3")), title, "USUAN1100715", 8.65, 69.19, .075, .12)
    coins(folder)
