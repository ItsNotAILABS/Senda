package main

import "testing"

func TestTwoWalletsAreTwoUsers(t *testing.T) {
	a := "11111111111111111111111111111111"
	b := "22222222222222222222222222222222"
	first, err := OpenUser(a, "es")
	if err != nil || first.Lang != "es" {
		t.Fatalf("%+v %v", first, err)
	}
	if ReadUser(b, &first) != nil {
		t.Fatal("the second wallet read the first")
	}
	if got := ReadUser(a, &first); got == nil || got.Wallet != a {
		t.Fatalf("%+v", got)
	}
	if _, err := OpenUser("nope", "en"); err == nil {
		t.Fatal("a bad address became a user")
	}
}
