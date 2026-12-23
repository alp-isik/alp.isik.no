"""Makes the book: python scripts/pictures/book.py

From the paintings in art/book (black card, green cloth, the gold print of the covers) come, by day and by night: the
pages, the inside of the covers (board), the covers, and what looks out under a cover when the album is shut (closed,
spine-foot). The pictures go to site/img/book. By day the light comes from a window at the upper left, at night from
the lamp at the upper right. gold.js makes the gold print.
"""

import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).parents[2]
ART = ROOT / "art" / "book"
OUT = ROOT / "site" / "img" / "book"

DAY_CLOTH = np.array([1.12, 1.2, 1.22])  # how much lighter the cloth is than its painting

# How far the lower board looks out of the shut album, in parts of a cover. The same numbers are in album.css and album.js.
SHUT = (0.0175, 0.0168)
LAP = 0.001  # how far the foot of the spine goes under the cover, in parts of its height


def save(a, name, quality, **more):
    image = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
    image.save(OUT / f"{name}.webp", quality=quality, method=6, **more)


def blur(a, radius):
    image = Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius))).astype(float)


def blur_mask(mask, radius):
    return blur(np.clip(mask, 0, 1) * 255, radius) / 255


def shift(a, x, y):
    return np.roll(np.roll(a, x, 1), y, 0)


# ---- Light ----


def lamp_light(height, width, side):
    """The light of the lamp on the left or the right half of the open book."""
    y, x = np.mgrid[0:height, 0:width]
    across = x / width * 0.5 + (0.5 if side == "right" else 0)
    down = y / height
    return 0.74 * np.exp(-((1 - across) ** 2 * 2.2 + down**2 * 1.1)) + 0.44


def lamp_on_cloth(height, width, side):
    """The same light on cloth, with the warm spot right under the lamp."""
    y, x = np.mgrid[0:height, 0:width]
    across = x / width * 0.5 + (0.5 if side == "right" else 0)
    spot = np.exp(-((np.hypot((1 - across) * 1.55, y / height) / 0.34) ** 1.6))[..., None]
    return lamp_light(height, width, side)[..., None] * (1 + spot * np.array([2.3, 0.75, 0.25]))


# ---- The pages: the grain of the painted card, the fold, and a worn edge ----


def make_pages():
    card = Image.open(ART / "card.webp").convert("RGB").crop((0, 0, 1024, 1400))
    card = np.asarray(card).astype(float)
    height, width = card.shape[:2]
    y, x = np.mgrid[0:height, 0:width]

    def worn(random, length, every):
        points = max(4, length // every)
        return np.interp(np.linspace(0, 1, length), np.linspace(0, 1, points), random.random(points))

    for time in ("day", "night"):
        random = np.random.default_rng(7)
        for side in ("left", "right"):
            u, v = x / width, y / height
            if side == "left":
                from_fold = 1 - u
                fold = 1 - 0.62 * np.exp(-from_fold / 0.018) - 0.36 * np.exp(-from_fold / 0.085)
                light = 1.16 - 0.20 * u - 0.16 * v
            else:
                from_fold = u
                fold = 1 - 0.66 * np.exp(-u / 0.010) + 0.24 * np.exp(-(((u - 0.06) / 0.05) ** 2))
                light = 1.08 - 0.14 * u - 0.16 * v
            color = np.array([1.22, 1.18, 1.14])
            if time == "night":
                light, color = lamp_light(height, width, side), np.array([1.12, 0.98, 0.82])

            page = (card if side == "right" else card[:, ::-1]) * (light * fold)[..., None] * color
            edges = (
                ((from_fold.max() - from_fold) * width, worn(random, height, 9)[:, None]),
                (y.astype(float), worn(random, width, 9)[None, :]),
                (height - 1.0 - y, worn(random, width, 11)[None, :]),
            )
            for distance, rough in edges:
                rim = np.exp(-distance / 1.7) * (0.25 + 0.75 * rough)
                page = page + rim[..., None] * np.array([86, 70, 52]) * (1 if time == "day" else 0.75)
            save(page, f"page-{side}-{time}", 78)


# ---- The cloth, by day as it is painted, and by night in the light of the lamp ----


def read_cloth(name):
    a = np.asarray(Image.open(ART / f"cloth-{name}.webp").convert("RGBA")).astype(float)
    return a[..., :3], a[..., 3]


def without_light(cloth):
    """Takes out the light that the painting has: what is left is flat cloth in the color of the night."""
    a = cloth / DAY_CLOTH
    room = 260
    wide = blur(np.pad(a, ((room, room), (room, room), (0, 0)), "reflect"), 130)
    soft = wide[room:-room, room:-room]
    return a / (soft + 3) * (soft.mean((0, 1)) + 3) * np.array([0.86, 0.70, 0.53])


def at_night(name, side):
    cloth, alpha = read_cloth(name)
    return np.clip(without_light(cloth) * lamp_on_cloth(*alpha.shape, side), 0, 255)


# ---- The boards, the inside of the covers: a green rim around black paper ----


def make_boards():
    day, alpha = read_cloth("front")
    height, width = alpha.shape
    rim, spine = round(width * 0.026), round(width * 0.13)
    y, x = np.mgrid[0:height, 0:width]
    inside = np.minimum(np.minimum(y - rim, height - rim - y), width - rim - x)
    card = Image.open(ART / "card.webp").convert("RGB").resize((width, height), Image.LANCZOS)
    paper = np.asarray(card).astype(float) * (1 - 0.5 * np.exp(-np.clip(inside, 0, None) / 7))[..., None]
    fold = (1 + 0.35 * np.exp(-np.abs(inside + 2) / 2))[..., None]

    for time, cloth, shade in (("day", day, [0.9, 0.9, 0.9]), ("night", without_light(day), [0.86, 0.75, 0.62])):
        # The spine is not part of the inside, so the rest of the cloth is drawn over the whole width.
        picture = np.dstack([np.clip(cloth, 0, 255), alpha]).astype("uint8")
        picture = Image.fromarray(picture).crop((spine, 0, width, height)).resize((width, height), Image.LANCZOS)
        board = np.asarray(picture).astype(float)
        board[:, :8, 3] = board[:, 8:9, 3]
        board[..., :3] = np.where((inside > 0)[..., None], paper * np.array(shade), board[..., :3] * fold)
        board[..., 3] = np.where(inside > 0, 255, board[..., 3])
        for side in ("left", "right"):
            is_right = side == "right"
            out = (board if is_right else board[:, ::-1]).copy()
            if time == "night":
                is_cloth = (inside if is_right else inside[:, ::-1]) <= 0
                light = lamp_light(height, width, side)[..., None]
                out[..., :3] *= np.where(is_cloth[..., None], lamp_on_cloth(height, width, side), light)
            save(out, f"board-{side}-{time}", 86)


# ---- The covers ----


class Cover:
    """One cover, and what looks out under it. kind: front, tall (the front on a phone) or back."""

    def __init__(self, kind):
        self.kind = kind
        self.is_back = kind == "back"
        self.width, self.height = {"front": (1160, 1502), "tall": (800, 1502), "back": (928, 1202)}[kind]
        self.scale = 1 if kind == "tall" else self.width / 1160
        self.y, self.x = np.mgrid[0 : self.height, 0 : self.width]
        name = "back" if self.is_back else "front"
        self.alpha = self.outline()
        self.cloth = self.fit(read_cloth(name)[0])
        night = self.fit(at_night(name, "left" if self.is_back else "right"))
        self.night = (blur(night, 24) + 4) / (blur(self.cloth, 24) + 4)  # how the lamp changes each place
        gray = self.cloth.mean(2)
        self.weave = gray - blur(gray, 3)

    def fit(self, cloth):
        """Only the cloth of the painted album: its painted edge of pages goes, and the red spots at the foot of the spine."""
        box = (11, 2, 926, 1191) if self.is_back else (2, 2, 917, 1191)
        image = Image.fromarray(np.clip(cloth, 0, 255).astype("uint8")).crop(box)
        a = np.asarray(image.resize((self.width, self.height), Image.LANCZOS)).astype(float)
        from_spine = np.arange(self.width)[::-1] if self.is_back else np.arange(self.width)
        k = np.clip((26 - from_spine) / 10, 0, 1)[None, :, None]
        near = a[:, (from_spine > 28) & (from_spine < 62)].mean(1)
        smooth = np.ones(121) / 121
        near = np.stack([np.convolve(np.pad(near[:, c], 60, "edge"), smooth, "valid") for c in range(3)], 1)
        color = (near / near.mean(1, keepdims=True))[:, None]
        spine = a.mean(2, keepdims=True) * color * np.clip(0.55 + from_spine / 40, 0, 1)[None, :, None]
        return a * (1 - k) + spine * k

    def outline(self):
        """Soft round corners at the open side. At the spine the cloth goes around, so there it is nearly square."""
        width, height = self.width * 4, self.height * 4
        image = Image.new("L", (width, height))
        draw = ImageDraw.Draw(image)
        open_side = (self.is_back, not self.is_back, not self.is_back, self.is_back)
        draw.rounded_rectangle((2, 2, width - 3, height - 3), round(60 * self.scale), fill=255, corners=open_side)
        half = (width // 2, 2, width - 3, height - 3) if self.is_back else (2, 2, width // 2, height - 3)
        spine_side = tuple(not corner for corner in open_side)
        draw.rounded_rectangle(half, round(16 * self.scale), fill=255, corners=spine_side)
        return np.asarray(image.resize((self.width, self.height), Image.LANCZOS)).astype(float)

    def picture(self, color):
        return Image.fromarray(np.dstack([np.clip(color, 0, 255), self.alpha]).astype("uint8"), "RGBA")

    def printed(self, time):
        """The cover with its gold print. The gold is brightest at the window by day, and at the lamp by night."""
        gold_mask = np.asarray(Image.open(ART / f"gold-{self.kind}.png").getchannel("A")).astype(float) / 255
        wave = (self.x * 0.8 + self.y * 0.55) / 210
        band = 0.55 + 0.3 * np.sin(wave) + 0.15 * np.sin(wave * 2.7 + 1)
        light_x = 150 if time == "day" else self.width - 60
        light = np.exp(-((self.x - light_x) ** 2 + (self.y - 100) ** 2) / 900**2)
        shine = np.clip(band * 0.75 + light * 0.42, 0.42, 1)[..., None]
        gold = np.array([150, 104, 40]) * (1 - shine) + np.array([250, 221, 146]) * shine
        gold = gold * (1 + np.clip(self.weave, -14, 18)[..., None] * 0.013)
        gold = gold * (1 - 0.34 * np.clip(gold_mask - shift(gold_mask, 2, 2), 0, 1)[..., None])
        worn = np.clip(1 - np.clip(-self.weave - 7, 0, 20) / 34, 0, 1)

        # The print is pressed in: the cloth goes down at the upper left edge and catches light at the lower right one.
        cloth = self.cloth * (1 - 0.42 * np.clip(blur_mask(shift(gold_mask, -1, -1), 1.2) - gold_mask, 0, 1)[..., None])
        cloth = cloth + 34 * np.clip(blur_mask(shift(gold_mask, 2, 2), 1.0) - gold_mask, 0, 1)[..., None]
        k = (gold_mask * worn)[..., None]
        color = cloth * (1 - k) + gold * k
        if time == "night":
            color = color * np.clip(self.night * 1.25, 0, 3)
        return self.picture(color)

    def closed(self, time):
        """What looks out under a shut cover: the lower board of the same cloth, and on it the black pages, a little
        smaller. album.css moves it to the side by SHUT."""
        k = self.scale
        from_open = (self.x if self.is_back else self.width - 1 - self.x) + 0.5
        from_foot = self.height - 1 - self.y + 0.5
        from_spine = self.width - 1 - self.x if self.is_back else self.x
        side, foot = from_open - 9 * k, from_foot - 11 * k  # the board stands out next to the pages
        depth = np.minimum(side, foot)  # how deep a place lies in the block of pages, from its edge

        longest = max(self.width, self.height)
        points = np.arange(0, longest + 140, 140)
        soft = np.interp(np.arange(longest), points, np.random.default_rng(7).uniform(0, 1, len(points)))
        along = np.where(side < foot, self.y, self.x)
        pages = page_edges(depth / k, 0.3 + 0.7 * soft[along])

        is_page = np.clip((from_spine - 16 * k) / (8 * k), 0, 1)
        mask = (np.clip(depth + 0.5, 0, 1) * is_page)[..., None]
        cloth = self.cloth * 0.9 * (1 - 0.6 * np.exp(-np.clip(-depth, 0, 99) / (3.2 * k)) * is_page)[..., None]
        color = cloth * (1 - mask) + pages * mask
        under = np.maximum(SHUT[0] * self.width - from_open, SHUT[1] * self.height - from_foot)
        color *= (1 - 0.62 * np.exp(-np.clip(under, 0, 99) / (5 * k)))[..., None]  # the shadow of the cover
        if time == "night":
            color *= np.clip(self.night * 1.25, 0.3, 3)
        return self.picture(color)

    def spine_foot(self, time):
        """The foot of the spine, where the boards, the pages and the spine meet. A real cover is one piece of cloth: it
        goes from the upper board around the back of the pages to the lower board. The picture is straight, album.css
        leans it from the corner of the cover to the corner of the lower board."""
        zoom, k = 2, self.scale
        width, height = round(0.085 * self.width * zoom), round((SHUT[1] + LAP) * self.height * zoom)
        row, column = np.mgrid[0:height, 0:width]
        x = (column + 0.5) / zoom / k  # from the spine
        y = (row + 0.5) / zoom - LAP * self.height  # under the edge of the cover
        up = SHUT[1] * self.height - y  # over the foot of the lower board
        spine, board = 12, 11  # the cloth of the spine and the lower board, as thick as they look

        side = self.cloth[:, ::-1] if self.is_back else self.cloth
        tall, wide = round(2 * height / zoom), round(width / zoom) + 60
        patch = side[self.height - tall - 30 : self.height - 30, 30 : 30 + wide]
        patch = Image.fromarray(np.clip(patch, 0, 255).astype("uint8"))
        patch = patch.resize((patch.width * zoom, patch.height * zoom), Image.LANCZOS)
        patch = np.asarray(patch).astype(float)[:height, :width]
        color = side[self.height - 260 : self.height - 60, 120:420].mean((0, 1))
        cloth = patch / patch.mean((0, 1)) * color * 1.3

        # The lower board goes on as in closed().
        rows = np.clip(self.height - 1 - up.astype(int), 0, self.height - 1)
        columns = np.clip((x * k).astype(int), 0, self.width - 1)
        is_board = (np.clip((x - 24) / 50, 0, 1) * (up < board * k))[..., None]
        cloth = cloth * (1 - is_board) + side[rows, columns] * 0.9 * is_board

        # The block of pages, with a small round corner: how deep a place lies in it.
        page_x, page_y, corner = x - spine, up / k - board, 6
        rest = np.hypot(np.clip(corner - page_x, 0, None), np.clip(corner - page_y, 0, None))
        is_corner = (page_x < corner) & (page_y < corner)
        inside = np.minimum(np.minimum(page_x, page_y), np.where(is_corner, corner - rest, 99))
        pages = page_edges(page_y, 0.62 * np.clip((page_x - 1) / 7, 0, 1))
        pages = pages * np.clip(0.35 + page_x / 16, 0.35, 1)[..., None]

        # The cloth goes down to the pages, turns away at its outer edge, and catches light where it bends.
        cloth *= (1 - 0.5 * np.exp(-np.clip(-inside, 0, 99) / 3.2))[..., None]
        cloth *= (0.62 + 0.38 * np.clip(x / 5, 0, 1) * np.clip(up / k / 4, 0, 1))[..., None]
        bend = np.exp(-(((x - 4.5) / 2) ** 2)) * np.clip(1 - up / SHUT[1] / self.height, 0.25, 1)
        cloth *= (1 + 0.35 * bend)[..., None]
        is_page = np.clip(inside * zoom * k + 0.5, 0, 1)
        out = cloth * (1 - is_page[..., None]) + pages * is_page[..., None]
        shadow = (0.62 * is_page + 0.3 * (1 - is_page)) * np.exp(-np.clip(y, 0, 99) / (5 * k))
        out *= (1 - shadow)[..., None]

        # It melts into the lower board, its outer corner is a little round, and nothing looks out next to the cover.
        alpha = np.clip((width / zoom / k - x) / 26, 0, 1)
        radius = 5
        far = np.hypot(np.clip(radius - x, 0, None), np.clip(radius - up / k, 0, None))
        is_outer = (x < radius) & (up / k < radius)
        alpha = alpha * np.where(is_outer, np.clip((radius - far) * zoom * k + 0.5, 0, 1), 1)
        lean = SHUT[0] * self.width / SHUT[1] / self.height / k
        alpha = alpha * np.clip((up - 1.4) * zoom, 0, 1) * ((y > 0) | (x > -y * lean + 1))
        if time == "night":
            night = self.night[:, ::-1] if self.is_back else self.night
            out *= np.clip(np.median(night[self.height - 120 :, :120], axis=(0, 1)) * 1.25, 0.3, 3)
        image = Image.fromarray(np.dstack([np.clip(out, 0, 255), alpha * 255]).astype("uint8"), "RGBA")
        return image.transpose(Image.FLIP_LEFT_RIGHT) if self.is_back else image


def page_edges(depth, strength):
    """The edges of the black pages: a few of them catch light."""
    light = np.zeros(depth.shape) + 19
    for at, bright in ((1.3, 58), (4.4, 26), (6.9, 42), (10.2, 24), (13, 34)):
        light += bright * np.exp(-(((depth - at) / 0.75) ** 2)) * strength
    return light[..., None] * np.array([1.08, 1.0, 0.9])


def make_covers():
    for kind, name, quality in (("front", "cover", 76), ("tall", "cover-tall", 74), ("back", "back", 74)):
        cover = Cover(kind)
        suffix = "" if kind == "front" else f"-{kind}"
        for time in ("day", "night"):
            save(cover.printed(time), f"{name}-{time}", quality, alpha_quality=95)
            save(cover.closed(time), f"closed{suffix}-{time}", 80, alpha_quality=95)
            save(cover.spine_foot(time), f"spine-foot{suffix}-{time}", 90, alpha_quality=95)


OUT.mkdir(parents=True, exist_ok=True)
make_pages()
make_boards()
make_covers()
