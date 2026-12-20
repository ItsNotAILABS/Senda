"""The same budget the desk uses. A signature is not in this number."""

AIM_MS = 200
SLOT_MS = 215


def lane(ms: int) -> str:
    if ms < 0:
        return "road"
    if ms < AIM_MS:
        return "desk"
    if ms <= SLOT_MS:
        return "slot"
    return "road"
