//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"time"

)

// waitForInstanceRelease 等到单实例互斥量空闲，或超时。
func waitForInstanceRelease(timeoutMs int) bool {
	deadline := time.Now().Add(time.Duration(timeoutMs) * time.Millisecond)
	for {
		release, already, err := claimMidoInstance()
		if err == nil && !already {
			release()
			return true
		}
		if already && err == nil {
			// 已有入口占用互斥量：关掉这次试探拿到的句柄，继续等。
			release()
		}
		if time.Now().After(deadline) {
			return false
		}
		time.Sleep(200 * time.Millisecond)
	}
}

func startOfficial(path string) error {
	cmd := exec.Command(path)
	cmd.Dir = filepath.Dir(path)
	cmd.Env = filteredEnv()
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd.Start()
}

// handleStandaloneUpdate 在拉起 Electron 之前处理待替换的入口。
// 若本次进程应当把控制权交给新的正式入口（或只负责替换），handled 为 true，调用方应直接退出。
func handleStandaloneUpdate() (handled bool, err error) {
	self := currentExePath()
	if self == "" {
		return false, nil
	}
	dir := filepath.Dir(self)
	applyOnly := hasApplyUpdateFlag(os.Args[1:])
	probe := inspectUpdate(dir, self)

	if !fileExists(probe.PendingPath) && !probe.SelfIsPending && !applyOnly {
		_, err := applyPendingUpdate(dir, self) // 顺手清 .old
		return false, err
	}

	// 待替换文件若不是可执行文件，不要动正在用的入口。
	if fileExists(probe.PendingPath) && !looksLikeWindowsExe(probe.PendingPath) {
		return false, nil
	}

	if applyOnly {
		// 部署侧可能在旧进程还占用正式文件时启动；先尝试直接换（Windows 允许重命名正在运行的 exe），
		// 失败再等互斥量释放后重试一次。
		result, applyErr := applyPendingUpdate(dir, self)
		if applyErr != nil {
			_ = waitForInstanceRelease(15_000)
			result, applyErr = applyPendingUpdate(dir, self)
		}
		if applyErr != nil {
			return true, applyErr
		}
		if result.Applied && !result.SelfIsPending {
			removeIfExists(result.PendingPath)
		}
		return true, nil
	}

	result, applyErr := applyPendingUpdate(dir, self)
	if applyErr != nil {
		if probe.SelfIsPending {
			_ = waitForInstanceRelease(15_000)
			result, applyErr = applyPendingUpdate(dir, self)
		}
		if applyErr != nil {
			if probe.SelfIsPending {
				return true, applyErr
			}
			return false, applyErr
		}
	}

	if probe.SelfIsPending {
		if fileExists(result.OfficialPath) {
			if err := startOfficial(result.OfficialPath); err != nil {
				return true, err
			}
		}
		return true, nil
	}

	if result.Applied && probe.SelfIsOfficial {
		if err := startOfficial(result.OfficialPath); err != nil {
			return true, err
		}
		return true, nil
	}

	return false, nil
}

