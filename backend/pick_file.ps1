param(
    [string]$Title = "Select Game Executable",
    [string]$InitialDir = "",
    [string]$FilterMode = "exe",
    [switch]$CompileOnly
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Windows.Forms
Add-Type -Language CSharp -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public sealed class DmmForegroundOwner : IWin32Window {
    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    public IntPtr Handle { get; private set; }

    public DmmForegroundOwner() {
        Handle = GetForegroundWindow();
    }
}
"@ -ReferencedAssemblies System.Windows.Forms

if ($CompileOnly) {
    Write-Output "COMPILED_OK"
    exit 0
}

$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = $Title
if ($FilterMode -eq "all") {
    $dlg.Filter = "All Files (*.*)|*.*|DLL / Config Files (*.dll;*.ini;*.json)|*.dll;*.ini;*.json"
} else {
    $dlg.Filter = "Game Executables (*.exe)|*.exe|All Files (*.*)|*.*"
}
$dlg.Multiselect = $false
$dlg.CheckFileExists = $true
$dlg.DereferenceLinks = $true

if ($InitialDir -and (Test-Path -LiteralPath $InitialDir)) {
    $dlg.InitialDirectory = $InitialDir
}

$owner = New-Object DmmForegroundOwner
if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.FileName) {
    [Console]::Out.Write($dlg.FileName)
}
