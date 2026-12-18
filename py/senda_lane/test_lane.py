from senda_lane.lane import lane


def test_budget():
    assert lane(140) == "desk"
    assert lane(200) == "slot"
    assert lane(215) == "slot"
    assert lane(216) == "road"
    assert lane(-1) == "road"


if __name__ == "__main__":
    test_budget()

