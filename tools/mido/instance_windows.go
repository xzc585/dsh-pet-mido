//go:build windows

package main

import (
	"errors"

	"golang.org/x/sys/windows"
)

// claimMidoInstance 占用命名互斥量。already 为 true 表示已经有一只入口在跑。
func claimMidoInstance() (release func(), already bool, err error) {
	name, err := windows.UTF16PtrFromString(midoInstanceMutexName)
	if err != nil {
		return func() {}, false, err
	}
	handle, err := windows.CreateMutex(nil, false, name)
	if handle == 0 {
		return func() {}, false, err
	}
	if errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		_ = windows.CloseHandle(handle)
		return func() {}, true, nil
	}
	if err != nil {
		_ = windows.CloseHandle(handle)
		return func() {}, false, err
	}
	return func() { _ = windows.CloseHandle(handle) }, false, nil
}
