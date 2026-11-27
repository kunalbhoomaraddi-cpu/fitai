"""Grocery list: raw shop amounts from a plan's cooked foods, rounded up and grouped."""
from app.data.foods import REFERENCE_FOODS
from app.services.grocery_service import GROCERY, amount_text, grocery_list, match_key


def _items(g):
    return {i["name"]: i for grp in g["groups"] for i in grp["items"]}


def test_every_reference_food_has_a_shopping_entry():
    assert set(REFERENCE_FOODS) <= set(GROCERY)


def test_cooked_foods_become_raw_amounts():
    g = grocery_list([{"name": "Lunch", "items": [{"food_key": "rice", "grams": 250}, {"food_key": "chicken_breast", "grams": 150},
                                                  {"food_key": "roti", "grams": 80}]}], 7)
    it = _items(g)
    assert it["Rice (raw)"]["text"] == "650 g"            # 250 × 7 × 0.36 = 630, rounded up
    assert it["Chicken breast (raw)"]["text"] == "1.4 kg"  # 150 × 7 × 1.33 = 1397
    assert it["Whole-wheat atta"]["text"] == "450 g"       # 80 × 7 × 0.75 = 420
    assert it["Rice (raw)"]["meals"] == ["Lunch"]


def test_pieces_and_liquids():
    g = grocery_list([{"name": "B", "items": [{"food_key": "egg", "grams": 100}, {"food_key": "egg_white", "grams": 66},
                                              {"food_key": "banana", "grams": 120}, {"food_key": "milk", "grams": 300}]}], 3)
    it = _items(g)
    assert it["Eggs"]["text"] == "12 eggs"   # (2 whole + 2 for whites) × 3 days
    assert it["Bananas"]["text"] == "4 bananas"
    assert it["Milk (toned)"]["text"] == "900 ml"
    assert grocery_list([{"items": [{"food_key": "banana", "grams": 50}]}], 1)["groups"][0]["items"][0]["text"] == "1 banana"


def test_rounding_reads_naturally():
    assert amount_text(992, "g")[1] == "1 kg"
    assert amount_text(1301, "g")[1] == "1.4 kg"
    assert amount_text(42, "g")[1] == "50 g"
    assert amount_text(2100, "ml")[1] == "2.25 L"


def test_groups_follow_the_aisles_and_merge_meals():
    meals = [{"name": "Breakfast", "items": [{"food_key": "curd", "grams": 100}, {"food_key": "oats", "grams": 50}]},
             {"name": "Dinner", "items": [{"food_key": "curd", "grams": 100}, {"food_key": "spinach", "grams": 100}]}]
    g = grocery_list(meals, 1)
    assert [grp["category"] for grp in g["groups"]] == ["Vegetables & fruit", "Dairy, eggs & tofu", "Grains & flours"]
    assert _items(g)["Curd (dahi)"] == {"name": "Curd (dahi)", "amount": 200, "unit": "g", "text": "200 g", "meals": ["Breakfast", "Dinner"]}


def test_ai_written_plans_are_matched_by_name():
    assert match_key("Basmati rice, cooked") == "rice"
    assert match_key("Whole wheat phulka") == "roti"
    assert match_key("Roasted chana") == "chana_roasted"
    assert match_key("Egg white omelette") == "egg_white"
    assert match_key("Mixed vegetable sabzi") == "mixed_veg"
    g = grocery_list([{"name": "AI", "items": [{"name": "Toor dal (raw)", "grams": 40, "food_key": None},
                                               {"name": "Cooked dal", "grams": 200, "food_key": None},
                                               {"name": "Jeera", "grams": 2, "food_key": None}]}], 1)
    assert _items(g)["Toor or moong dal (raw)"]["text"] == "110 g"   # 40 as written + 200 × 0.35
    assert g["also"] == ["Jeera"]


def test_endpoint(client, auth, second_user):
    plan = client.post("/api/diet/generate", json={"meals_per_day": 4, "use_ai": False}, headers=auth).json()
    r = client.get(f"/api/diet/plans/{plan['id']}/grocery?days=3", headers=auth)
    assert r.status_code == 200 and r.json()["days"] == 3 and r.json()["groups"]
    assert client.get(f"/api/diet/plans/{plan['id']}/grocery", headers=second_user).status_code == 404
    assert client.get(f"/api/diet/plans/{plan['id']}/grocery?days=30", headers=auth).status_code == 422
