import unittest

from senda.orders import RAILS, second_ask, OrderBlocked


class OrdersTest(unittest.TestCase):
    def test_standing_orders_block_a_second_signature(self):
        for kind in ("market", "limit", "stop", "twap", "stock"):
            with self.assertRaises(OrderBlocked):
                second_ask(kind)

    def test_the_live_rails_are_the_ones_that_sign_once(self):
        live = [row[0] for row in RAILS if row[2] == "live"]
        self.assertIn("jupiter-trigger", live)
        self.assertIn("jupiter-recurring", live)
        self.assertNotIn("drift", live)


if __name__ == "__main__":
    unittest.main()
