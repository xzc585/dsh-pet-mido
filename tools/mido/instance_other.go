//go:build !windows

package main

func claimMidoInstance() (release func(), already bool, err error) {
	return func() {}, false, nil
}
