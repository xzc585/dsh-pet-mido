package main

import "testing"

func TestMidoInstanceMutexName(t *testing.T) {
	if midoInstanceMutexName != "Local\\MidoPetStandalone" {
		t.Fatalf("unexpected mutex name: %q", midoInstanceMutexName)
	}
}
