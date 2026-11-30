package main

import (
	"os"
	"path/filepath"
	"testing"
)

func writeExe(t *testing.T, path, body string) {
	t.Helper()
	if err := os.WriteFile(path, append([]byte("MZ"), []byte(body)...), 0o755); err != nil {
		t.Fatal(err)
	}
}

func readBody(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(data) < 2 {
		t.Fatalf("file too short: %s", path)
	}
	return string(data[2:])
}

func TestHasApplyUpdateFlag(t *testing.T) {
	if hasApplyUpdateFlag(nil) || hasApplyUpdateFlag([]string{"mido.exe"}) {
		t.Fatal("unexpected flag")
	}
	if !hasApplyUpdateFlag([]string{"mido.exe.new", midoApplyFlag}) {
		t.Fatal("expected apply flag")
	}
}

func TestApplyPendingUpdateRenamesAndCleansIdentical(t *testing.T) {
	dir := t.TempDir()
	official, pending, backup := updatePaths(dir)
	writeExe(t, official, "old")
	writeExe(t, pending, "new")

	result, err := applyPendingUpdate(dir, official)
	if err != nil {
		t.Fatal(err)
	}
	if !result.Applied || !result.SelfIsOfficial || result.SelfIsPending {
		t.Fatalf("unexpected result: %+v", result)
	}
	if readBody(t, official) != "new" {
		t.Fatalf("official should be the new file, got %q", readBody(t, official))
	}
	if fileExists(pending) {
		t.Fatal("pending should have been renamed onto official")
	}
	if !fileExists(backup) {
		t.Fatal("old official should have been moved to the backup")
	}
	if readBody(t, backup) != "old" {
		t.Fatalf("backup should keep the old bytes, got %q", readBody(t, backup))
	}

	// 再跑一次：正式文件已经是新内容，再放一份相同的 .new，应删除而不再替换。
	writeExe(t, pending, "new")
	result, err = applyPendingUpdate(dir, official)
	if err != nil {
		t.Fatal(err)
	}
	if result.Applied {
		t.Fatal("identical pending file should not count as a new apply")
	}
	if fileExists(pending) {
		t.Fatal("identical pending file should be removed")
	}
}

func TestApplyPendingUpdateCopiesWhenSelfIsPending(t *testing.T) {
	dir := t.TempDir()
	official, pending, backup := updatePaths(dir)
	writeExe(t, official, "old")
	writeExe(t, pending, "new")

	result, err := applyPendingUpdate(dir, pending)
	if err != nil {
		t.Fatal(err)
	}
	if !result.Applied || !result.SelfIsPending {
		t.Fatalf("unexpected result: %+v", result)
	}
	if readBody(t, official) != "new" {
		t.Fatalf("official should receive a copy, got %q", readBody(t, official))
	}
	if !fileExists(pending) {
		t.Fatal("running pending file must stay in place")
	}
	if readBody(t, backup) != "old" {
		t.Fatalf("backup should keep the old bytes, got %q", readBody(t, backup))
	}
}

func TestApplyPendingUpdateRollsBackWhenInstallFails(t *testing.T) {
	dir := t.TempDir()
	official, pending, backup := updatePaths(dir)
	writeExe(t, official, "old")
	writeExe(t, pending, "new")
	t.Cleanup(func() { applyInstallHook = nil })
	applyInstallHook = func(pendingPath, officialPath string, selfIsPending bool) error {
		if pendingPath != pending || officialPath != official || selfIsPending {
			t.Fatalf("hook paths: %s %s self=%v", pendingPath, officialPath, selfIsPending)
		}
		return os.ErrPermission
	}

	_, err := applyPendingUpdate(dir, official)
	if err == nil {
		t.Fatal("expected install failure")
	}
	if !fileExists(official) {
		t.Fatal("official should have been rolled back")
	}
	if readBody(t, official) != "old" {
		t.Fatalf("rollback should restore old official, got %q", readBody(t, official))
	}
	if fileExists(backup) {
		t.Fatal("backup should not remain after rollback")
	}
	if !fileExists(pending) {
		t.Fatal("pending file should stay when install fails")
	}
}

func TestApplyPendingUpdateInstallsWhenOfficialMissing(t *testing.T) {
	dir := t.TempDir()
	official, pending, _ := updatePaths(dir)
	writeExe(t, pending, "new")

	result, err := applyPendingUpdate(dir, pending)
	if err != nil {
		t.Fatal(err)
	}
	if !result.Applied {
		t.Fatal("pending file should become official")
	}
	if readBody(t, official) != "new" {
		t.Fatalf("official should be the new file, got %q", readBody(t, official))
	}
}

func TestLooksLikeWindowsExe(t *testing.T) {
	dir := t.TempDir()
	okPath := filepath.Join(dir, "ok.bin")
	badPath := filepath.Join(dir, "bad.bin")
	writeExe(t, okPath, "payload")
	if err := os.WriteFile(badPath, []byte("no"), 0o644); err != nil {
		t.Fatal(err)
	}
	if !looksLikeWindowsExe(okPath) {
		t.Fatal("MZ file should be accepted")
	}
	if looksLikeWindowsExe(badPath) {
		t.Fatal("non-exe should be rejected")
	}
}

func TestHasApplyUpdateFlagAndNames(t *testing.T) {
	if midoOfficialName != "mido.exe" || midoPendingName != "mido.exe.new" || midoBackupName != "mido.exe.old" {
		t.Fatalf("unexpected names: %s %s %s", midoOfficialName, midoPendingName, midoBackupName)
	}
	if !sameBaseName("MIDO.EXE.NEW", midoPendingName) {
		t.Fatal("pending name should be case-insensitive")
	}
}
