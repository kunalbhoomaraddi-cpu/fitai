"""Fill my gap: protein suggestions from everyday foods, within diet, allergies and calories."""
from app.services.gap_service import HELPERS, _food, suggest


def _keys(r):
    return [i["key"] for o in r["options"] for i in o["items"]]


def test_every_helper_exists_in_the_food_tables():
    assert all(_food(h[0]) for h in HELPERS)


def test_small_gap_needs_nothing():
    r = suggest(4, 500, "vegetarian", [])
    assert r["status"] == "on_track" and r["options"] == []


def test_options_cover_the_gap_without_overdoing_it():
    r = suggest(30, 600, "non_vegetarian", [])
    assert r["status"] == "suggest" and len(r["options"]) == 3
    for o in r["options"]:
        assert 27 <= o["protein_g"] <= 45
        assert o["protein_g"] == round(sum(i["protein_g"] for i in o["items"]), 1)
        assert o["calories"] == sum(i["calories"] for i in o["items"])


def test_options_use_different_foods():
    keys = _keys(suggest(40, 500, "vegetarian", []))
    assert len(keys) == len(set(keys)) and keys.count("whey") <= 1


def test_diet_is_respected():
    veg = _keys(suggest(35, 600, "vegetarian", []))
    assert not {"boiled_egg", "egg_white", "chicken_breast", "fish", "tandoori_chicken", "masala_omelette"} & set(veg)
    vegan = _keys(suggest(35, 600, "vegan", []))
    assert not {"curd", "greek_yogurt", "paneer_raw", "milk", "whey", "cottage_cheese"} & set(vegan)


def test_allergies_are_respected_including_aliases():
    keys = _keys(suggest(30, 800, "vegetarian", ["Lactose", "soy", "tree nuts"]))
    assert keys and not {"curd", "paneer_raw", "milk", "whey", "tofu", "soy_milk", "tempeh", "peanut_butter"} & set(keys)


def test_low_calories_left_prefers_lean_and_says_so():
    r = suggest(25, 100, "vegetarian", ["dairy"])
    assert r["options"] and all(not o["within_calories"] for o in r["options"])
    assert "over your calories" in r["note"]
    lean = suggest(25, 400, "non_vegetarian", [])
    assert lean["options"][0]["within_calories"]


def test_servings_read_naturally():
    r = suggest(30, 700, "eggetarian", [])
    labels = [i["label"] for o in r["options"] for i in o["items"]]
    assert all("{" not in label for label in labels)
    assert suggest(12, 300, "eggetarian", [])["options"]


def test_endpoint_uses_todays_log(client, auth):
    r = client.get("/api/nutrition/gap", headers=auth)
    assert r.status_code == 200
    body = r.json()
    assert body["protein_gap"] > 50 and body["status"] in ("suggest", "partial")
    client.post("/api/nutrition/entries", headers=auth, json={"eaten_on": body["date"], "meal": "lunch", "name": "Big protein",
                "quantity_g": 500, "calories": 900, "protein_g": body["protein_gap"], "carbs_g": 10, "fat_g": 10, "source": "custom"})
    after = client.get("/api/nutrition/gap", headers=auth).json()
    assert after["status"] == "on_track" and after["kcal_left"] == round(body["kcal_left"] - 900)
