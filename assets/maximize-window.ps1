# dsh-easy-style — maximize the DSH desktop window once it appears.
#
# Wired up by lib/index.js when the user switches on 启动后窗口最大化, and run
# on demand from the settings page. Uses Win32 directly through Add-Type so it
# works without registering any module; logs every step next to the state file
# so the settings page can show what happened.
param(
	[string]$Log = "",
	[string]$Process = "DeepSeek Harness"
)

$ErrorActionPreference = "SilentlyContinue"

# Namespaced away from the standalone 清宵 package's type name: both plugins can
# run the helper in the same PowerShell session, and Add-Type refuses a second
# definition of an identical type name.
Add-Type -Namespace EasyStyleWin32 -Name Window -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool ShowWindow(System.IntPtr hWnd, int nCmdShow);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool IsZoomed(System.IntPtr hWnd);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool IsWindowVisible(System.IntPtr hWnd);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool SetForegroundWindow(System.IntPtr hWnd);
'@

function Note([string]$Text) {
	if ([string]::IsNullOrWhiteSpace($Log)) { return }
	$line = (Get-Date).ToString("HH:mm:ss") + "  " + $Text
	try {
		# Keep the log from growing without bound.
		if ((Test-Path $Log) -and ((Get-Item $Log).Length -gt 32768)) {
			Remove-Item $Log -Force
		}
		Add-Content -Path $Log -Value $line -Encoding UTF8
	} catch { }
}

function Find-DshWindow {
	foreach ($p in Get-Process -ErrorAction SilentlyContinue) {
		if ($p.MainWindowHandle -eq 0) { continue }
		if ($p.ProcessName -notmatch [regex]::Escape($Process)) { continue }
		if (-not [EasyStyleWin32.Window]::IsWindowVisible($p.MainWindowHandle)) { continue }
		return $p.MainWindowHandle
	}
	return [System.IntPtr]::Zero
}

function Maximize-Dsh([System.IntPtr]$Handle) {
	if ($Handle -eq [System.IntPtr]::Zero) { return $false }
	if ([EasyStyleWin32.Window]::IsZoomed($Handle)) {
		Note "window already maximized"
		return $true
	}
	# 9 = SW_RESTORE, 3 = SW_MAXIMIZE: restoring first beats maximizing a
	# window that the shell has just hidden into the tray.
	[void][EasyStyleWin32.Window]::ShowWindow($Handle, 9)
	Start-Sleep -Milliseconds 60
	[void][EasyStyleWin32.Window]::ShowWindow($Handle, 3)
	[void][EasyStyleWin32.Window]::SetForegroundWindow($Handle)
	Start-Sleep -Milliseconds 260
	if ([EasyStyleWin32.Window]::IsZoomed($Handle)) {
		Note "maximized"
		return $true
	}
	Note "maximize did not stick"
	return $false
}

Note "helper started (process: $Process)"

# DSH creates its main window a second or two after boot; poll for up to 60s.
$handle = [System.IntPtr]::Zero
for ($i = 0; $i -lt 120; $i++) {
	$handle = Find-DshWindow
	if ($handle -ne [System.IntPtr]::Zero) { break }
	Start-Sleep -Milliseconds 500
}

if ($handle -eq [System.IntPtr]::Zero) {
	Note "no visible window found within 60s"
	exit 1
}

[void](Maximize-Dsh $handle)

# The shell sometimes restores its saved bounds a moment later; check briefly.
for ($i = 0; $i -lt 20; $i++) {
	Start-Sleep -Milliseconds 300
	$handle = Find-DshWindow
	if ($handle -eq [System.IntPtr]::Zero) { continue }
	if (-not [EasyStyleWin32.Window]::IsZoomed($handle)) {
		[void][EasyStyleWin32.Window]::ShowWindow($handle, 3)
		Note "re-maximized after revert"
	}
}

Note "helper finished"
exit 0
