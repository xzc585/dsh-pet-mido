package main

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// 桌面上的入口文件名：正式文件、待替换文件、替换过程中的备份。
const (
	midoOfficialName = "mido.exe"
	midoPendingName  = "mido.exe.new"
	midoBackupName   = "mido.exe.old"
	midoApplyFlag    = "--apply-update"
)

// UpdateResult 描述一次待替换文件的处理结果。
type UpdateResult struct {
	// Applied 表示已经把待替换文件接到了正式入口上。
	Applied bool
	// OfficialPath 是正式入口的完整路径（无论这次有没有替换）。
	OfficialPath string
	// PendingPath 是待替换文件的完整路径。
	PendingPath string
	// SelfIsPending 表示当前进程就是待替换文件（例如用户双击了 mido.exe.new）。
	SelfIsPending bool
	// SelfIsOfficial 表示当前进程是（或曾经是）正式入口。
	SelfIsOfficial bool
}

func updatePaths(dir string) (official, pending, backup string) {
	return filepath.Join(dir, midoOfficialName),
		filepath.Join(dir, midoPendingName),
		filepath.Join(dir, midoBackupName)
}

func hasApplyUpdateFlag(args []string) bool {
	for _, arg := range args {
		if arg == midoApplyFlag {
			return true
		}
	}
	return false
}

func sameBaseName(path, name string) bool {
	return strings.EqualFold(filepath.Base(path), name)
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

// applyInstallHook 仅测试用：在正式入口已被挪走之后、写入新文件之前插入失败。
var applyInstallHook func(pending, official string, selfIsPending bool) error

func looksLikeWindowsExe(path string) bool {
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	var hdr [2]byte
	n, err := f.Read(hdr[:])
	return err == nil && n == 2 && hdr[0] == 'M' && hdr[1] == 'Z'
}

func fileDigest(path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return nil, err
	}
	return h.Sum(nil), nil
}

func sameFileContent(left, right string) (bool, error) {
	leftInfo, err := os.Stat(left)
	if err != nil {
		return false, err
	}
	rightInfo, err := os.Stat(right)
	if err != nil {
		return false, err
	}
	if leftInfo.Size() != rightInfo.Size() {
		return false, nil
	}
	leftSum, err := fileDigest(left)
	if err != nil {
		return false, err
	}
	rightSum, err := fileDigest(right)
	if err != nil {
		return false, err
	}
	return bytes.Equal(leftSum, rightSum), nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	tmp := dst + ".part"
	out, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(out, in)
	closeErr := out.Close()
	if copyErr != nil {
		_ = os.Remove(tmp)
		return copyErr
	}
	if closeErr != nil {
		_ = os.Remove(tmp)
		return closeErr
	}
	if err := os.Rename(tmp, dst); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return nil
}

func removeIfExists(path string) {
	if fileExists(path) {
		_ = os.Remove(path)
	}
}

func currentExePath() string {
	exe, err := os.Executable()
	if err != nil {
		return ""
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		return resolved
	}
	return exe
}

// inspectUpdate 只看目录和当前进程路径，不改文件。
func inspectUpdate(dir, selfPath string) UpdateResult {
	official, pending, _ := updatePaths(dir)
	result := UpdateResult{
		OfficialPath:   official,
		PendingPath:    pending,
		SelfIsPending:  selfPath != "" && sameBaseName(selfPath, midoPendingName),
		SelfIsOfficial: selfPath != "" && sameBaseName(selfPath, midoOfficialName),
	}
	return result
}

// applyPendingUpdate 把 dir 里的 mido.exe.new 接到正式的 mido.exe。
// 若正式入口正在运行，Windows 允许先把它改名为 .old，再写入新的正式文件；当前进程可以继续从 .old 运行。
// 失败时尽量把备份改回正式入口。
func applyPendingUpdate(dir, selfPath string) (UpdateResult, error) {
	result := inspectUpdate(dir, selfPath)
	official, pending, backup := updatePaths(dir)
	if !fileExists(pending) {
		// 成功换上之后，顺手清掉不再需要的备份。
		if result.SelfIsOfficial {
			removeIfExists(backup)
		}
		return result, nil
	}
	info, err := os.Stat(pending)
	if err != nil {
		return result, err
	}
	if info.Size() == 0 {
		return result, errors.New("待替换的 mido.exe.new 是空文件，已放弃替换")
	}
	if fileExists(official) {
		same, cmpErr := sameFileContent(pending, official)
		if cmpErr != nil {
			return result, cmpErr
		}
		if same {
			if !result.SelfIsPending {
				removeIfExists(pending)
			}
			if result.SelfIsOfficial {
				removeIfExists(backup)
			}
			return result, nil
		}
	}

	// 先挪走旧备份，以免这次改名被挡住。失败不视为致命：后面改名失败会一并回滚。
	if fileExists(backup) {
		_ = os.Remove(backup)
	}

	officialMoved := false
	if fileExists(official) {
		if err := os.Rename(official, backup); err != nil {
			return result, err
		}
		officialMoved = true
	}

	rollback := func(installErr error) error {
		if officialMoved {
			if err := os.Rename(backup, official); err != nil {
				return errors.Join(installErr, err)
			}
		}
		return installErr
	}

	if hook := applyInstallHook; hook != nil {
		if err := hook(pending, official, result.SelfIsPending); err != nil {
			return result, rollback(err)
		}
	} else if result.SelfIsPending {
		if err := copyFile(pending, official); err != nil {
			return result, rollback(err)
		}
	} else {
		if err := os.Rename(pending, official); err != nil {
			return result, rollback(err)
		}
	}
	result.Applied = true
	return result, nil
}
