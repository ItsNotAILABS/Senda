import unittest

from senda.users import DeskUser, open_user, read_user


class UserTest(unittest.TestCase):
    def test_two_wallets_are_two_users(self):
        a = "A" * 32
        b = "B" * 32
        first = open_user(a, "es")
        second = open_user(b, "en")
        self.assertEqual(first.lang, "es")
        self.assertIsNone(read_user(b, first))
        self.assertEqual(read_user(a, first).wallet, a)
        self.assertEqual(read_user(b, second).lang, "en")

    def test_a_bad_address_is_not_a_user(self):
        with self.assertRaises(ValueError):
            open_user("not-a-wallet", "en")
        self.assertIsNone(read_user("A" * 32, None))
        self.assertEqual(open_user("C" * 32, "fr").lang, "en")


if __name__ == "__main__":
    unittest.main()
