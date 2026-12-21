package main

import "regexp"

var walletRe = regexp.MustCompile(`^[1-9A-HJ-NP-Za-km-z]{32,44}$`)

// A user is a wallet. The phone is not the user.
type DeskUser struct {
	Wallet string `json:"wallet"`
	Lang   string `json:"lang"`
}

func OpenUser(wallet, lang string) (DeskUser, error) {
	if !walletRe.MatchString(wallet) {
		return DeskUser{}, errWallet
	}
	if lang != "es" {
		lang = "en"
	}
	return DeskUser{Wallet: wallet, Lang: lang}, nil
}

func ReadUser(caller string, row *DeskUser) *DeskUser {
	if row == nil || caller != row.Wallet {
		return nil
	}
	return row
}

type walletError string

func (e walletError) Error() string { return string(e) }

const errWallet = walletError("Not a wallet.")
