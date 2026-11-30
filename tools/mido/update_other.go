//go:build !windows

package main

func handleStandaloneUpdate() (handled bool, err error) {
	return false, nil
}

func startOfficial(path string) error {
	return nil
}

func waitForInstanceRelease(timeoutMs int) bool {
	return true
}
