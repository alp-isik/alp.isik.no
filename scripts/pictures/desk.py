"""Makes the desk of the album: python scripts/pictures/desk.py

Oak by day and by night, and each thing on it, cut out of its painting (art/desk) with its shadow in the picture:
a contact shadow under it, and a soft one away from the light. The pictures go to site/album/img/desk, their sizes into
site/album/index.html. By day the light comes from a window at the upper left, at night from the lamp at the upper right.
"""

import pathlib
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).parents[2]
ART = ROOT / "art" / "desk"
OUT = ROOT / "site" / "album" / "img" / "desk"

# The real size of everything on the desk, in cm. The page takes one scale from the album (--cm in album.css), so a new
# thing only needs its line here. The width is that of the painted thing, as it lies on the desk.
ALBUM = 36  # the height of the shut album, 28 cm wide
WIDTH = {
    "latte": 15,  # the saucer
    "controller": 16,
    "cube": 5.73,
    "pencil": 1.25,  # 14 long, and the clip stands out
    "eraser": 2.1,  # 5.7 long
    "lamp": 12.5,  # the shade
    "speaker": 14,  # a small one: 12, and the loop
    "tram": 9,
    "plant": 17.5,  # the pot is 13, and the leaves reach over it
}
SHARP = 46  # pixels of a picture for one cm: two for each pixel of a laptop. A smaller painting stays as it is
sizes = {}


def painting(name):
    return np.asarray(Image.open(ART / f"{name}.webp").convert("RGB")).astype(float)


def as_image(alpha):
    return Image.fromarray((alpha * 255).astype("uint8"))


def as_array(image):
    return np.asarray(image).astype(float) / 255


def blur(alpha, pixels):
    return as_array(as_image(alpha).filter(ImageFilter.GaussianBlur(pixels)))


def grow(mask, pixels):
    return np.asarray(as_image(mask).filter(ImageFilter.MaxFilter(2 * pixels + 1))) > 0


# ---- Out of the magenta ground of a painting ----


def with_alpha(paint, magenta, near, alpha):
    """The rim of a thing loses the magenta light that falls on it."""
    spill = np.where(near, np.clip(magenta, 0, None), 0)
    out = paint.copy()
    out[..., 0] -= spill
    out[..., 2] -= spill
    return Image.fromarray(np.dstack([np.clip(out, 0, 255), alpha * 255]).astype("uint8"), "RGBA")


def key(paint):
    """Only a pixel close to clear magenta can be see-through."""
    r, g, b = paint[..., 0], paint[..., 1], paint[..., 2]
    magenta = np.minimum(r, b) - g
    near = grow((magenta > 150) | ((magenta > 45) & (np.abs(r - b) < 45)), 4)
    alpha = np.where(near, np.clip(1 - (magenta - 18) / 150, 0, 1), 1.0)
    alpha[magenta > 200] = 0
    alpha = as_array(as_image(alpha).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)))
    return with_alpha(paint, magenta, near, alpha)


def key_ground(paint, reach=4, shrink=3):
    """Only the magenta that is joined to the edge of the picture, and clear magenta in a gap (under the clip of the
    pencil): a pink ring inside a thing stays."""
    magenta = np.minimum(paint[..., 0], paint[..., 2]) - paint[..., 1]
    flood = as_image(magenta > 110)
    ImageDraw.floodfill(flood, (2, 2), 128)
    ground = (np.asarray(flood) == 128) | (magenta > 135)
    near = grow(ground, reach)
    alpha = np.where(near, np.clip(1 - (magenta - 14) / 150, 0, 1), 1.0)
    alpha[ground & (magenta > 190)] = 0
    alpha = as_array(as_image(alpha).filter(ImageFilter.MinFilter(shrink)).filter(ImageFilter.GaussianBlur(0.6)))
    return with_alpha(paint, magenta, near, alpha)


def trim(image):
    return image.crop(image.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())


# ---- Light and shadow ----


def tint(image, rgb, saturation=1.0, gamma=1.0):
    a = np.asarray(image).astype(float)
    gray = a[..., :3].mean(2, keepdims=True)
    color = np.clip(gray + (a[..., :3] - gray) * saturation, 0, 255)
    color = 255 * (color / 255) ** gamma * np.array(rgb)
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), a[..., 3]]).astype("uint8"), "RGBA")


def shade_across(image, left, right):
    """Turns the light on a round thing that lies upright: brighter at one long side, darker at the other."""
    a = np.asarray(image).astype(float)
    a[..., :3] *= np.linspace(left, right, a.shape[1])[None, :, None]
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "RGBA")


def lie(image, high, night, scale):
    """The thing on the wood, and the room around it for the shadow, in pixels. high: how far it stands off the desk
    for its shadow, in cm. scale: pixels for one cm. The lamp is lower than the window, so its shadows are longer and harder."""
    pad = int(scale * (0.8 + high * 1.6))
    size = (image.width + 2 * pad, image.height + 2 * pad)
    shape = Image.new("L", size)
    shape.paste(image.getchannel("A"), (pad, pad))
    shape = as_array(shape)
    dark = np.zeros(size[::-1])

    def cast(dx, dy, soft, strength):
        nonlocal dark
        moved = np.roll(np.roll(shape, int(round(dx * scale)), 1), int(round(dy * scale)), 0)
        dark = 1 - (1 - dark) * (1 - blur(moved, soft * scale) * strength)

    way = -1 if night else 1
    far = (1.1 if night else 0.78) * high
    cast(0.02 * way, 0.05, 0.05, 0.62)
    cast(0.06 * way, 0.1, 0.13, 0.42)
    for step in range(1, 7):
        t = step / 6
        strength = 0.17 * (1 - 0.45 * t) * (1.25 if night else 1)
        cast(far * t * 0.75 * way, far * t, 0.07 + 0.22 * high * t, strength)

    out = Image.new("RGBA", size, ((12, 6, 2) if night else (44, 22, 6)) + (0,))
    out.putalpha(as_image(np.clip(dark, 0, 0.9)))
    out.alpha_composite(image, (pad, pad))
    return out, pad


def to_scale(image, cm):
    """The picture in its real size, and how many pixels one cm has. It never gets larger than its painting."""
    scale = min(SHARP, image.width / cm)
    if scale < SHARP:
        print(f"  {image.width} px for {cm} cm: {image.width / cm / SHARP:.0%} of what a sharp screen shows")
    width = round(cm * scale)
    return image.resize((width, round(image.height * width / image.width)), Image.LANCZOS), scale


def remember_size(name, picture, pad, scale):
    sizes[name] = [round(v / scale, 3) for v in (picture.width, picture.height, pad)]


def thing(name, day, high, night_rgb, day_rgb=(1, 1, 1), day_saturation=1.0, night_saturation=0.88, night=None):
    """night: its picture for the night, when its own light must change sides."""
    print(name)
    for is_night, image in ((False, day), (True, night or day)):
        image, scale = to_scale(image, WIDTH[name])
        lit = tint(image, night_rgb, night_saturation, 1.1) if is_night else tint(image, day_rgb, day_saturation)
        picture, pad = lie(lit, high, is_night, scale)
        suffix = "-night" if is_night else ""
        picture.save(OUT / f"{name}{suffix}.webp", quality=88, alpha_quality=92, method=6)
    remember_size(name, picture, pad, scale)


# ---- Oak ----


def make_oak():
    wood = painting("oak")
    height, width = wood.shape[:2]
    y, x = np.mgrid[0:height, 0:width] / np.array([height, width])[:, None, None]
    gray = wood.mean(2, keepdims=True)
    wood = gray + (wood - gray) * 0.72

    def save(light, name):
        image = Image.fromarray(np.clip(wood * light, 0, 255).astype("uint8")).resize((1920, 1280), Image.LANCZOS)
        image.filter(ImageFilter.UnsharpMask(1.2, 60, 2)).save(OUT / f"{name}.webp", quality=80, method=6)

    save(np.array([1.13, 1.12, 1.1]) * (1.22 - 0.18 * x - 0.15 * y)[..., None], "oak-day")

    # The pool of light starts at the mouth of the lamp and falls over the book.
    u, v = (1 - x - 0.15) * 1.5, y - 0.2
    along, side = u * 0.8 + v * 0.6, v * 0.8 - u * 0.6
    far = np.hypot(along * np.where(along < 0, 1.75, 0.72), side * 0.95)
    pool = 1.3 * np.exp(-((far / 0.27) ** 2)) + 0.66 * np.exp(-((far / 0.62) ** 2)) + 0.15
    save(np.array([1.03, 0.8, 0.55]) * pool[..., None] * 0.88, "oak-night")


# ---- The lamp: by day it is the painting, at night the same lamp with the bulb and the white inside aglow ----


def biggest_part(image):
    """Keeps only the biggest piece of a picture that falls apart in many."""
    small = np.asarray(image.getchannel("A").resize((image.width // 2, image.height // 2))) > 70
    seen = np.zeros(small.shape, int)
    count = {}
    for start in zip(*np.where(small)):
        if seen[start]:
            continue
        part = len(count) + 1
        seen[start], count[part], queue = part, 0, [start]
        while queue:
            y, x = queue.pop()
            count[part] += 1
            for spot in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                is_inside = 0 <= spot[0] < small.shape[0] and 0 <= spot[1] < small.shape[1]
                if is_inside and small[spot] and not seen[spot]:
                    seen[spot] = part
                    queue.append(spot)
    keep = as_image(seen == max(count, key=count.get)).resize(image.size).filter(ImageFilter.MaxFilter(5))
    a = np.asarray(image).copy()
    a[..., 3] = np.where(np.asarray(keep) > 0, a[..., 3], 0)
    return a


def make_lamp(angle, high):
    print("lamp")
    lamp = trim(key(painting("lamp"))).transpose(Image.FLIP_LEFT_RIGHT)  # it stands at the right
    lamp = lamp.rotate(angle, Image.BICUBIC, expand=True)
    lamp = lamp.crop(lamp.getbbox())
    # Only the shade and its arm fit on the page: the joint and the foot are outside of the window.
    lamp, scale = to_scale(lamp.crop((0, 90, 402, lamp.height)), WIDTH["lamp"])
    a = np.asarray(lamp).astype(float)
    top, low = a[..., :3].max(2), a[..., :3].min(2)
    height, width = top.shape

    # The white inside of the shade: light and without color, in the lower half.
    is_low = np.mgrid[0:height, 0:width][0] > height * 0.55
    white = np.clip((low - 125) / 50, 0, 1) * np.clip((70 - (top - low)) / 25, 0, 1) * is_low * a[..., 3] / 255
    white = Image.fromarray(np.dstack([np.zeros((height, width, 3)), white * 255]).astype("uint8"), "RGBA")
    white = Image.fromarray(biggest_part(white)[..., 3])
    white = as_array(white.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8)))

    picture, pad = lie(lamp, high, False, scale)
    picture.save(OUT / "lamp.webp", quality=88, alpha_quality=92, method=6)

    warm = np.asarray(tint(lamp, (0.82, 0.70, 0.50), 0.95, 1.05)).astype(float)
    hot = np.clip((low - 120) / 60, 0, 1)
    fire = np.dstack([np.full_like(top, 255), 214 + 38 * hot, 130 + 110 * hot])
    warm[..., :3] = warm[..., :3] * (1 - white[..., None]) + fire * white[..., None]

    night, pad = lie(Image.fromarray(np.clip(warm, 0, 255).astype("uint8"), "RGBA"), high, True, scale)
    night = np.asarray(night).astype(float)
    shine = Image.new("L", (width + 2 * pad, height + 2 * pad))
    shine.paste(as_image(white), (pad, pad))
    shine = as_array(shine)
    alpha = night[..., 3] / 255
    halo = np.clip(blur(shine, 0.5 * scale) * 0.9 + blur(shine, 1.8 * scale) * 1.35, 0, 0.92)
    halo = halo * (1 - shine) * (1 - 0.72 * alpha)
    whole = alpha + (1 - alpha) * halo
    k, h = alpha[..., None], halo[..., None]
    color = night[..., :3] * k * (1 - h * 0.55) + np.array([255, 196, 104]) * h * (1 - k * 0.45)
    color = np.clip(color / np.maximum(whole, 0.01)[..., None], 0, 255)
    night = Image.fromarray(np.dstack([color, whole * 255]).astype("uint8"), "RGBA")
    night.save(OUT / "lamp-night.webp", quality=88, alpha_quality=92, method=6)
    remember_size("lamp", picture, pad, scale)


def plain_speaker():
    """The painted speaker without its four buttons: the page puts one switch there. Each button gets the weave next to it."""
    speaker = painting("speaker")
    top, bottom, soft = 425, 575, 8
    for left, right, source in ((352, 498, 206), (540, 692, 1028), (740, 858, 1034), (898, 1040, 200)):
        width = right - left
        mask = np.zeros((bottom - top, width))
        mask[soft:-soft, soft:-soft] = 1
        mask = blur(mask, soft / 2)[..., None]
        patch = speaker[top:bottom, source : source + width].copy()
        speaker[top:bottom, left:right] = speaker[top:bottom, left:right] * (1 - mask) + patch * mask
    return trim(key(speaker))


# The nine tiles of the painted cube, row by row, and those of the first cube in cube-state.js: its top and its front.
CUBE_PAINTED = "WYROBGBWY"
CUBE_TOP, CUBE_FRONT = "RYOGWGOBY", "WYROBGBWY"
CUBE_COLUMNS, CUBE_ROWS = ((37, 122), (129, 213), (220, 305)), ((40, 123), (130, 215), (222, 309))  # its tiles, in pixels


def stacked_cube():
    """A full cube out of the painting, which shows its front and one low row: the front becomes the top, and under it
    stand three low rows, straight. cube-desk.js lays the tiles in a new order, so all of them are on one even grid."""
    painted = key_ground(painting("cube"))
    rim = 2  # pixels of the black piece around a tile
    side, low = 88, 27  # pixels of a tile. The low row of the painting has the same share
    cube = Image.new("RGBA", (3 * side, 3 * side + 3 * low))
    cube.paste((17, 16, 16, 255), (0, 0, *cube.size))
    # Each piece has round corners, also at the outline of the cube. Drawn 4 times as large, so its edge is smooth.
    shape = Image.new("L", (4 * cube.width, 4 * cube.height))
    pen = ImageDraw.Draw(shape)
    pen.rectangle((16, 16, shape.width - 16, shape.height - 16), 255)
    for spot, color in enumerate(CUBE_TOP + CUBE_FRONT):
        row, col = divmod(CUBE_PAINTED.index(color), 3)
        (left, right), (top, bottom) = CUBE_COLUMNS[col], CUBE_ROWS[row]
        tile = painted.crop((left - rim, top - rim, right + 1 + rim, bottom + 1 + rim))
        row, col = divmod(spot, 3)
        if row < 3:
            x, y, height, corner = col * side, row * side, side, 12
            piece = tile.resize((side, side), Image.LANCZOS)
        else:
            x, y, height, corner = col * side, 3 * side + (row - 3) * low, low, 6
            piece = tint(tile.resize((side, low), Image.LANCZOS), (0.67, 0.61, 0.59))
        cube.alpha_composite(piece, (x, y))
        pen.rounded_rectangle((4 * x, 4 * y, 4 * (x + side) - 1, 4 * (y + height) - 1), 4 * corner, 255)
    cube.putalpha(shape.resize(cube.size, Image.LANCZOS))
    return cube


def write_sizes():
    page = ROOT / "site" / "album" / "index.html"
    html = page.read_text(encoding="utf8")
    for name, (width, height, pad) in sizes.items():
        style = f"--iw: {width}; --ih: {height}; --p: {pad}"
        html, found = re.subn(rf'(class="{name} thing"[^>]*?style=")[^"]*', rf"\g<1>{style}", html)
        assert found == 1, name
    html, found = re.subn(r'(class="desk" style="--album: )[^"]*', rf"\g<1>{ALBUM}", html)
    assert found == 1, "album"
    page.write_text(html, encoding="utf8", newline="\n")


OUT.mkdir(parents=True, exist_ok=True)
make_oak()

FAR, MIDDLE = (0.70, 0.55, 0.39), (0.84, 0.67, 0.47)  # the light of the lamp on the left side of the desk, and near it

thing("latte", trim(key_ground(painting("latte"))), 1.2, MIDDLE)

# Both lie upright. The pencil points down, so its painted light is at the right, as the lamp wants it. The window
# wants it at the left. The eraser points up, so its light is at the left, and a mirror puts it right for the night.
# Black things from a JPEG: a wider rim is cleaned, and the darks are lifted a little, so the form stays clear.
pencil = tint(trim(key_ground(painting("pencil"), 6, 3)), (1, 1, 1), 1.0, 0.78).transpose(Image.ROTATE_270)
thing("pencil", shade_across(pencil, 1.5, 0.7), 0.4, (1.75, 1.40, 1.04), (1.05, 1.04, 1.03), night=pencil)
eraser = trim(key_ground(painting("eraser"))).transpose(Image.ROTATE_90)
thing("eraser", eraser, 0.6, (1.02, 0.81, 0.59), night=eraser.transpose(Image.FLIP_LEFT_RIGHT))

thing("cube", stacked_cube(), 1.9, (0.64, 0.52, 0.38), (0.95, 0.95, 0.95), 0.78, 0.62)
thing("tram", Image.open(ART / "tram.webp").convert("RGBA"), 0.8, (0.76, 0.64, 0.48))
controller = tint(trim(key_ground(painting("controller"), 7, 5)), (1, 1, 1), 1.0, 0.86)
thing("controller", controller, 1.5, (1.08, 0.88, 0.70))
thing("speaker", plain_speaker(), 1.5, (1.5, 1.2, 0.9), (1.16, 1.14, 1.12))
thing("plant", trim(key(painting("plant"))), 3.0, FAR)
make_lamp(-14, 3.2)
write_sizes()
