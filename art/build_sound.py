"""Compose BLINK's original ambience and Foley. Run with numpy and imageio_ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np
import imageio_ffmpeg

OUT = Path(__file__).resolve().parents[1] / "assets/finished/audio"
OUT.mkdir(parents=True, exist_ok=True)
SR = 32000
rng = np.random.default_rng(6417)


def empty(seconds):
    return np.zeros((round(seconds * SR), 2), dtype=np.float32)


def time(seconds):
    return np.arange(round(seconds * SR)) / SR


def put(track, when, sample, volume, pan=0):
    """Wrap tails across the loop seam using equal-power stereo panning."""
    start = round(when * SR) % len(track)
    stereo = sample[:, None] * np.sqrt([(1-pan)/2, (1+pan)/2]) * volume
    count = min(len(sample), len(track)-start)
    track[start:start+count] += stereo[:count]
    if count < len(sample):
        track[:len(sample)-count] += stereo[count:]


def write(name, track, peak):
    track *= peak / max(.00001, np.abs(track).max())
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y",
                    "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0",
                    "-c:a", "libvorbis", "-q:a", "4", str(OUT / (name+".ogg"))],
                   input=track.astype("<f4").tobytes(), check=True)


def tone(midi, seconds, voice):
    t = time(seconds)
    f = 440 * 2**((midi-69)/12)
    # Each partial rings for a different duration. Wood attacks decay fastest.
    partials, decay = {
        "felt": ([1, 2.002, 3, 4.01], 4), "nylon": ([1, 2, 3.003, 5], 3),
        "wood": ([1, 2.71, 4.13], 7), "bell": ([1, 2.01, 3.79, 5.32], 3.7),
        "bass": ([1, 2, 3], 3), "bow": ([1, 2.004, 3], .8),
    }[voice]
    phase = 2*np.pi*f*t
    wave = sum(np.sin(p*phase + .12*np.sin(phase)*np.exp(-12*t)) *
               np.exp(-(1+i*.65)*decay*t/seconds)/(1+i)**1.45 for i,p in enumerate(partials))
    attack = .25 if voice == "bow" else .004
    return wave * (1-np.exp(-t/attack)) * np.minimum(1, (seconds-t)/(.16 if voice=="bow" else .035))


def noise(n, low, high):
    bins = np.fft.rfftfreq(n, 1/SR)
    mask = (1-np.exp(-(bins/low)**2))*np.exp(-(bins/high)**2)
    signal = np.fft.irfft(np.fft.rfft(rng.normal(size=n))*mask, n=n)
    return signal / max(.001, signal.std())


def brush(seconds, low, high, decay=6):
    t = time(seconds)
    return noise(len(t), low, high)*(1-np.exp(-t/.003))*np.exp(-decay*t/seconds)*np.minimum(1,(seconds-t)/.02)


def ambience():
    a=empty(27)
    t=time(27)
    for ch in range(2):
        a[:,ch]=.037*noise(len(t),490,3100)*(.85+.24*np.sin(4*np.pi*t/27+ch*.3))
        a[:,ch]+=.018*noise(len(t),70,480)
    for at,base,pan,phrase in [(1,2050,-.56,[0,3,1]),(4.6,3240,.63,[2,0]),
                               (8.8,2300,-.34,[4,0,2,0]),(14.1,1700,.47,[0,3,1]),
                               (18.6,2950,-.6,[3,0]),(23,2260,.4,[0,2,0])]:
        for j,step in enumerate(phrase):
            d=rng.uniform(.13,.31)
            u=time(d)
            f=base*2**(step/12)*(1+.14*np.sin(np.pi*u/d)-.1*u/d+.013*np.sin(2*np.pi*23*u))
            p=np.cumsum(f)*2*np.pi/SR
            call=(np.sin(p)+.12*np.sin(2*p))*np.sin(np.pi*u/d)**1.6
            put(a,at+j*.36,call,.24 if j==0 else .17,pan)
            put(a,at+j*.36+.108,call,.025,-pan)
    write("forest-air",a,.72)


def cues():
    # start time, source, volume, pan; long enough for every tail to resolve.
    def cue(name, notes=(), noises=()):
        a=empty(max([at+d for at,_,d,_,_ in notes]+[at+d for at,d,*_ in noises])+.035)
        for at,key,d,voice,vol in notes:
            put(a,at,tone(key,d,voice),vol)
        for at,d,lo,hi,vol in noises:
            put(a,at,brush(d,lo,hi),vol)
        write(name,a,.72)
    for name,voice in [("city","felt"),("forest","wood")]:
        cue(name+"-jump",[(0,60,.12,voice,.45),(.045,67,.13,voice,.35)],[(0,.16,450,2800,.13)])
        cue(name+"-land",[(0,43,.13,voice,.42)],[(.005,.14,140,1500 if name=="city" else 2800,.20)])
    cue("forest-chat",[(0,74,.17,"wood",.55),(.08,69,.16,"wood",.22)])
    cue("forest-entry",[(0,74,.26,"wood",.45),(.095,81,.34,"wood",.38)])
    cue("city-entry",[(.09,51,.14,"felt",.18)],[(0,.17,700,3600,.34),(.085,.12,300,1600,.27)])
    cue("impact",[(0,40,.24,"bass",.28)],[(0,.19,220,3400,.55),(.055,.14,770,4900,.38),(.11,.12,430,2600,.21)])
    cue("wall-warning",[(0,58,.18,"wood",.55),(.19,54,.22,"wood",.50)])
    cue("wall-clear",[(0,81,.30,"wood",.42)],[(0,.16,400,3600,.12)])
    for name,voice in [("city","bell"),("forest","wood")]:
        cue(name+"-clock",[(0,62,.82,voice,.52),(.32,69,.9,voice,.39)])


def clock_tick():
    # A spring click followed by the much softer rebound of the escapement.
    track=empty(.065)
    put(track,0,.68*brush(.018,1600,6100)+.22*tone(90,.018,"wood"),.85)
    put(track,.014,brush(.026,770,2600),.19)
    write("clock-tick",track,.76)


if __name__ == "__main__":
    ambience()
    cues()
    clock_tick()
