"""Weights in the user's own units for sentences the server writes (the app itself formats numbers it shows)."""
KG_PER_LB = 0.45359237


def weight(kg: float, units: str | None, digits: int = 1, signed: bool = False) -> str:
    """80.7 -> '80.7 kg', or '177.9 lb' for imperial users; signed adds + or -."""
    lb = units == "imperial"
    v = kg / KG_PER_LB if lb else kg
    return f"{v:+.{digits}f} {'lb' if lb else 'kg'}" if signed else f"{v:.{digits}f} {'lb' if lb else 'kg'}"
