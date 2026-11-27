"""Grocery list from a meal plan: what to buy for 1, 3 or 7 days of it.

Plans list foods as eaten (cooked rice, roti, cooked chicken). Shops sell them raw, so each food has a
shopping name and a factor: cooked rice is about 2.8 times its raw weight, so 100 g cooked needs about
36 g raw. Eggs, fruit and bread are counted in pieces. Amounts are rounded up, so the list is enough."""
import math
import re

CATEGORIES = ["Vegetables & fruit", "Dairy, eggs & tofu", "Meat & fish", "Grains & flours", "Pulses & beans",
              "Nuts, seeds & oils", "Other"]
V, D, M, G, P, N, OTHER = CATEGORIES

# food key -> [(shopping name, category, factor (amount to buy per gram eaten), unit)]
# unit: "g", "ml", or "pcs:<grams per piece>:<plural noun>". factor 0 means "a little" (no amount).
GROCERY: dict[str, list[tuple]] = {
    "oats": [("Rolled oats", G, 1, "g")],
    "milk": [("Milk (toned)", D, 1, "ml")],
    "soy_milk": [("Soy milk, unsweetened", D, 1, "ml")],
    "banana": [("Bananas", V, 1, "pcs:118:bananas")],
    "apple": [("Apples", V, 1, "pcs:180:apples")],
    "orange": [("Oranges", V, 1, "pcs:130:oranges")],
    "berries": [("Mixed berries", V, 1, "g")],
    "greek_yogurt": [("Greek yogurt", D, 1, "g")],
    "curd": [("Curd (dahi)", D, 1, "g")],
    "paneer": [("Paneer", D, 1, "g")],
    "tofu": [("Tofu", D, 1, "g")],
    "cottage_cheese": [("Low-fat cottage cheese", D, 1, "g")],
    "egg": [("Eggs", D, 1, "pcs:50:eggs")],
    "egg_white": [("Eggs", D, 1, "pcs:33:eggs")],  # whites only: one white is about 33 g
    "chicken_breast": [("Chicken breast (raw)", M, 1.33, "g")],
    "turkey": [("Turkey breast (raw)", M, 1.33, "g")],
    "fish": [("White fish fillets (raw)", M, 1.3, "g")],
    "salmon": [("Salmon (raw)", M, 1.25, "g")],
    "rice": [("Rice (raw)", G, 0.36, "g")],
    "brown_rice": [("Brown rice (raw)", G, 0.4, "g")],
    "quinoa": [("Quinoa (raw)", G, 0.37, "g")],
    "roti": [("Whole-wheat atta", G, 0.75, "g")],
    "wholegrain_bread": [("Whole-grain bread", G, 1, "pcs:30:slices")],
    "whole_wheat_pasta": [("Whole-wheat pasta (dry)", G, 0.42, "g")],
    "poha": [("Poha", G, 0.45, "g")],
    "idli": [("Idli batter", G, 1, "g")],
    "sambar": [("Toor dal (raw)", P, 0.08, "g"), ("Sambar vegetables (drumstick, onion, tomato)", V, 0.3, "g"),
               ("Sambar powder and tamarind", OTHER, 0, "g")],
    "dal": [("Toor or moong dal (raw)", P, 0.35, "g")],
    "rajma": [("Rajma (dry)", P, 0.42, "g")],
    "chickpeas": [("Kabuli chana (dry)", P, 0.42, "g")],
    "sprouts": [("Moong sprouts", P, 1, "g")],
    "chana_roasted": [("Roasted chana", P, 1, "g")],
    "hummus": [("Hummus", P, 1, "g")],
    "tempeh": [("Tempeh", D, 1, "g")],
    "peanut_butter": [("Peanut butter", N, 1, "g")],
    "almonds": [("Almonds", N, 1, "g")],
    "pumpkin_seeds": [("Pumpkin seeds", N, 1, "g")],
    "makhana": [("Makhana", N, 1, "g")],
    "dates": [("Dates", V, 1, "g")],
    "olive_oil": [("Cooking oil", N, 1.09, "ml")],  # oil is about 0.92 g per ml
    "ghee": [("Ghee", N, 1, "g")],
    "mixed_veg": [("Mixed vegetables", V, 1, "g")],
    "spinach": [("Spinach (fresh)", V, 1.2, "g")],  # shrinks in volume, not much in weight
    "broccoli": [("Broccoli", V, 1, "g")],
    "salad": [("Salad vegetables (cucumber, tomato, onion)", V, 1, "g")],
    "sweet_potato": [("Sweet potatoes", V, 1, "g")],
    "potato": [("Potatoes", V, 1, "g")],
    "tomato_sauce": [("Tomato puree", V, 1, "g")],
    "whey": [("Whey protein", OTHER, 1, "g")],
}
# Foods sold as eaten: "raw" in an AI-written plan doesn't change them
_COOKED_KEYS = {"rice", "brown_rice", "quinoa", "roti", "whole_wheat_pasta", "poha", "dal", "rajma", "chickpeas",
                "chicken_breast", "turkey", "fish", "salmon", "spinach"}

# For AI-written plans (no food keys): the first matching word wins, most specific first
KEYWORDS: list[tuple[str, str]] = [
    ("brown rice", "brown_rice"), ("rice", "rice"), ("quinoa", "quinoa"), ("roasted chana", "chana_roasted"),
    ("roti|chapati|chapathi|phulka|paratha|atta", "roti"), ("bread|toast", "wholegrain_bread"), ("pasta", "whole_wheat_pasta"),
    ("poha", "poha"), ("idli", "idli"), ("sambar", "sambar"), ("rajma|kidney bean", "rajma"),
    ("chana|chickpea|chole", "chickpeas"), ("sprout", "sprouts"), ("dal|lentil", "dal"), ("hummus", "hummus"),
    ("paneer", "paneer"), ("cottage cheese", "cottage_cheese"), ("tofu", "tofu"), ("tempeh", "tempeh"),
    ("egg white", "egg_white"), ("egg|omelette|bhurji", "egg"), ("chicken", "chicken_breast"), ("turkey", "turkey"),
    ("salmon", "salmon"), ("fish", "fish"), ("oat", "oats"), ("greek yogurt|greek yoghurt", "greek_yogurt"),
    ("curd|dahi|yogurt|yoghurt|raita", "curd"), ("soy milk", "soy_milk"), ("milk", "milk"), ("whey", "whey"),
    ("banana", "banana"), ("apple", "apple"), ("orange", "orange"), ("berr", "berries"), ("dates", "dates"),
    ("almond", "almonds"), ("peanut butter", "peanut_butter"), ("pumpkin seed", "pumpkin_seeds"), ("makhana", "makhana"),
    ("ghee", "ghee"), ("oil", "olive_oil"), ("spinach|palak", "spinach"), ("broccoli", "broccoli"),
    ("sweet potato", "sweet_potato"), ("potato|aloo", "potato"), ("salad|cucumber|lettuce", "salad"),
    ("tomato sauce|tomato puree", "tomato_sauce"), ("vegetable|veggie|sabzi|sabji|veg\\b", "mixed_veg"),
]
_KW = [(re.compile(rf"\b(?:{pat})", re.I), key) for pat, key in KEYWORDS]
_RAW = re.compile(r"\b(raw|uncooked|dry|dried)\b", re.I)


def match_key(name: str) -> str | None:
    for rx, key in _KW:
        if rx.search(name):
            return key
    return None


def _round_up(x: float, step: float) -> float:
    return math.ceil(x / step - 1e-9) * step


def amount_text(amount: float, unit: str) -> tuple[float, str]:
    """(rounded amount, words). Always rounds up, so the list covers the plan."""
    if unit.startswith("pcs:"):
        _, _, noun = unit.split(":")
        n = max(1, math.ceil(amount - 1e-9))
        return n, f"{n} {noun if n > 1 else noun.rstrip('s')}"
    if unit == "ml":
        if amount >= 1000:
            v = _round_up(amount / 1000, 0.25)
            return v * 1000, f"{v:g} L"
        v = _round_up(amount, 50)
        return (v, "1 L") if v >= 1000 else (v, f"{v:g} ml")
    if amount >= 1000:
        v = _round_up(amount / 1000, 0.1)
        return round(v * 1000), f"{round(v, 1):g} kg"
    v = _round_up(amount, 50 if amount >= 200 else 10)
    return (v, "1 kg") if v >= 1000 else (v, f"{v:g} g")


def grocery_list(meals: list[dict], days: int) -> dict:
    found: dict[tuple[str, str], dict] = {}  # (category, name) -> {amount, unit, meals}
    loose: list[str] = []
    for m in meals:
        for it in m.get("items", []):
            key = it.get("food_key") or match_key(it.get("name", ""))
            parts = GROCERY.get(key or "")
            if not parts:
                if it.get("name") and it["name"] not in loose:
                    loose.append(it["name"])
                continue
            raw_already = not it.get("food_key") and key in _COOKED_KEYS and _RAW.search(it.get("name", ""))
            for name, cat, factor, unit in parts:
                f = 1 if raw_already else factor
                grams = float(it.get("grams") or 0) * days
                entry = found.setdefault((cat, name), {"amount": 0.0, "unit": unit, "meals": []})
                if unit.startswith("pcs:"):
                    per = float(unit.split(":")[1])
                    entry["amount"] += grams * f / per
                    entry["unit"] = f"pcs:1:{unit.split(':')[2]}"
                else:
                    entry["amount"] += grams * f
                meal_name = m.get("name") or m.get("label")
                if meal_name and meal_name not in entry["meals"]:
                    entry["meals"].append(meal_name)
    groups = []
    for cat in CATEGORIES:
        items = []
        for (c, name), e in sorted(found.items(), key=lambda kv: kv[0][1]):
            if c != cat:
                continue
            if e["amount"] <= 0:
                items.append({"name": name, "amount": None, "unit": None, "text": "a little", "meals": e["meals"]})
                continue
            unit = e["unit"]
            amount, text = amount_text(e["amount"], unit)
            items.append({"name": name, "amount": amount, "unit": unit.split(":")[0], "text": text, "meals": e["meals"]})
        if items:
            groups.append({"category": cat, "items": items})
    return {"days": days, "groups": groups, "also": loose,
            "note": "Amounts are rounded up and assume you eat this plan every day. Salt, spices and basics aren't listed."}
