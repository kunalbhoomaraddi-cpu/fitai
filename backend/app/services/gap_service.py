"""Fill my gap: everyday foods that cover the protein still to eat today, within the calories left.

No AI: it picks from a short list of common protein foods with realistic household servings, checks
them against the person's diet and allergies, and returns the leanest few ways to close the gap.
Values come from FitAI's food tables (approximate averages, like everything else in the log)."""
from itertools import combinations

from app.data.foods import DIET_RANK, REFERENCE_FOODS
from app.data.indian_foods import INDIAN_FOODS

# key, one serving, several servings ({n} servings / {g} grams), grams per serving, most servings to suggest.
# The serving text is what people see, so it says the food the way they'd say it.
HELPERS: list[tuple[str, str, str, float, int]] = [
    ("curd", "1 katori curd", "{n} katoris curd", 150, 2),
    ("greek_yogurt", "1 cup Greek yogurt", "{n} cups Greek yogurt", 150, 2),
    ("paneer_raw", "50 g paneer", "{g} g paneer", 50, 3),
    ("tofu", "100 g tofu", "{g} g tofu", 100, 2),
    ("boiled_egg", "1 boiled egg", "{n} boiled eggs", 50, 4),
    ("egg_white", "1 egg white", "{n} egg whites", 33, 6),
    ("masala_omelette", "2-egg masala omelette", "{n} omelettes", 120, 1),
    ("chicken_breast", "120 g chicken breast", "{g} g chicken breast", 120, 2),
    ("tandoori_chicken", "1 tandoori chicken leg", "{n} tandoori chicken legs", 120, 2),
    ("fish", "120 g grilled fish", "{g} g grilled fish", 120, 2),
    ("dal", "1 katori dal", "{n} katoris dal", 150, 2),
    ("chickpeas", "1 katori chana", "{n} katoris chana", 150, 2),
    ("sprouts", "1 cup moong sprouts", "{n} cups moong sprouts", 100, 2),
    ("soya_curry", "1 katori soya chunks curry", "{n} katoris soya chunks curry", 150, 1),
    ("moong_chilla", "1 moong dal chilla", "{n} moong dal chillas", 80, 3),
    ("chana_roasted", "1 handful roasted chana", "{n} handfuls roasted chana", 30, 2),
    ("cottage_cheese", "100 g low-fat cottage cheese", "{g} g low-fat cottage cheese", 100, 2),
    ("tempeh", "100 g tempeh", "{g} g tempeh", 100, 1),
    ("milk", "1 glass milk", "{n} glasses milk", 250, 2),
    ("soy_milk", "1 glass soy milk", "{n} glasses soy milk", 250, 2),
    ("whey", "1 scoop whey protein", "{n} scoops whey protein", 30, 2),
    ("peanut_butter", "1 tbsp peanut butter", "{n} tbsp peanut butter", 16, 2),
    ("pumpkin_seeds", "2 tbsp pumpkin seeds", "{g} g pumpkin seeds", 20, 1),
]

ON_TRACK_G = 6        # a gap this small isn't worth a suggestion
MAX_OVERSHOOT_G = 15  # don't suggest far more protein than needed
ALIASES = {"lactose": "dairy", "milk": "dairy", "wheat": "gluten", "egg": "eggs", "fish": "seafood",
           "shellfish": "seafood", "peanut": "peanuts", "tree nuts": "nuts", "nut": "nuts"}


def _food(key: str) -> dict | None:
    if key in INDIAN_FOODS:
        f = INDIAN_FOODS[key]
        return {"name": f["name"], "kcal": f["kcal"], "p": f["protein"], "c": f["carbs"], "f": f["fat"],
                "diet": f["diet"], "allergens": f["allergens"]}
    if key in REFERENCE_FOODS:
        name, kcal, p, c, fat, diet, allergens = REFERENCE_FOODS[key]
        return {"name": name, "kcal": kcal, "p": p, "c": c, "f": fat, "diet": diet, "allergens": allergens}
    return None


def _allowed(f: dict, diet: str, restrictions: list[str]) -> bool:
    if DIET_RANK[f["diet"]] > DIET_RANK.get(diet, 3):
        return False
    restr = {ALIASES.get(r.strip().lower(), r.strip().lower()) for r in restrictions or []}
    if "nuts" in restr:
        restr.add("peanuts")
    return not (set(f["allergens"]) & restr)


def _item(key: str, f: dict, one: str, many: str, grams: float, n: int) -> dict:
    g = grams * n
    k = g / 100
    label = one if n == 1 else many.format(n=n, g=round(g))
    return {"key": key, "name": f["name"], "label": label, "servings": n, "grams": round(g),
            "calories": round(f["kcal"] * k), "protein_g": round(f["p"] * k, 1),
            "carbs_g": round(f["c"] * k, 1), "fat_g": round(f["f"] * k, 1)}


def suggest(protein_left: float, kcal_left: float, diet: str, restrictions: list[str], limit: int = 3) -> dict:
    gap = round(protein_left, 1)
    budget = max(0.0, kcal_left)
    if gap < ON_TRACK_G:
        return {"status": "on_track", "protein_gap": max(0, gap), "kcal_left": round(budget), "options": [],
                "note": "Protein is covered for today."}
    pool = []
    for key, one, many, grams, most in HELPERS:
        f = _food(key)
        if f and _allowed(f, diet, restrictions):
            pool.append((key, f, one, many, grams, most))
    combos = []  # (items, protein, kcal)
    for h in pool:
        for n in range(1, h[5] + 1):
            it = _item(h[0], h[1], h[2], h[3], h[4], n)
            combos.append(([it], it["protein_g"], it["calories"]))
    for a, b in combinations(pool, 2):
        for na in range(1, a[5] + 1):
            for nb in range(1, b[5] + 1):
                ia, ib = _item(a[0], a[1], a[2], a[3], a[4], na), _item(b[0], b[1], b[2], b[3], b[4], nb)
                combos.append(([ia, ib], ia["protein_g"] + ib["protein_g"], ia["calories"] + ib["calories"]))
    enough = [c for c in combos if gap * 0.9 <= c[1] <= gap + MAX_OVERSHOOT_G]
    if enough:
        # Leanest first; within the calories left before anything that goes over
        # (a single food is simpler to act on than a pair, so pairs pay a small penalty)
        enough.sort(key=lambda c: (c[2] > budget + 50, c[2] / c[1] + 0.5 * (len(c[0]) - 1), c[2]))
        ranked = enough
        status = "suggest"
    else:  # a big gap: get as close as sensible amounts allow
        ranked = sorted(combos, key=lambda c: (-min(c[1], gap + MAX_OVERSHOOT_G), c[2]))
        status = "partial"
    options, used = [], set()
    for items, p, kcal in ranked:
        if any(i["key"] in used for i in items):
            continue  # variety: every option uses different foods (so whey, say, shows up once at most)
        used.update(i["key"] for i in items)
        options.append({"items": items, "protein_g": round(p, 1), "calories": round(kcal),
                        "within_calories": kcal <= budget + 50})
        if len(options) == limit:
            break
    if not options:
        note = "Nothing on the list fits your diet and allergies. Ask the coach for ideas."
    elif status == "partial":
        note = f"{round(gap)} g is a lot for the rest of the day. These get you closest without overdoing it."
    elif not any(o["within_calories"] for o in options):
        note = "Each of these goes a little over your calories. Protein matters more on most days; the first is the leanest."
    elif gap > 50:
        note = "That's a big gap, so spread it over your remaining meals."
    else:
        note = "Pick one and it goes straight into your log."
    return {"status": status if options else "none", "protein_gap": gap, "kcal_left": round(budget),
            "options": options, "note": note}
