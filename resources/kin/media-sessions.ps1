# Kin media helper: reads the Windows media session (what plays in Chrome, Spotify, ...)
# and runs play/pause/next/previous and mute. Windows PowerShell 5.1 only (needs WinRT).
# Output: one JSON line per change on stdout. Input: one command per line on stdin.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
# The thumbnail stream comes back as a bare COM object; this .NET bridge reads it.
$asStreamForRead = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@([Windows.Storage.Streams.IInputStream]))

# Per-app mute through the Windows audio sessions of the default output device.
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IKinDeviceEnumerator { int NotImpl1(); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IKinDevice device); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IKinDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IKinSessionManager2 { int NotImpl1(); int NotImpl2(); [PreserveSig] int GetSessionEnumerator(out IKinSessionEnumerator e); }
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IKinSessionEnumerator { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, out IKinSessionControl2 s); }
[ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IKinSessionControl2 {
  int N1(); int N2(); int N3(); int N4(); int N5(); int N6(); int N7(); int N8(); int N9();
  int N10(); int N11();
  [PreserveSig] int GetProcessId(out uint pid);
}
[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IKinSimpleVolume {
  int N1(); int N2();
  [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
  [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class KinDeviceEnumeratorCom { }

public static class KinAudio {
  static readonly Dictionary<uint, string> names = new Dictionary<uint, string>();
  static string NameOf(uint pid) {
    string name;
    if (names.TryGetValue(pid, out name)) return name;
    try { name = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant(); } catch { name = ""; }
    names[pid] = name;
    return name;
  }
  static List<IKinSimpleVolume> Volumes(string process) {
    var found = new List<IKinSimpleVolume>();
    var enumerator = (IKinDeviceEnumerator)new KinDeviceEnumeratorCom();
    IKinDevice device;
    if (enumerator.GetDefaultAudioEndpoint(0, 1, out device) != 0) return found;
    var iid = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
    object o;
    if (device.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return found;
    IKinSessionEnumerator sessions;
    if (((IKinSessionManager2)o).GetSessionEnumerator(out sessions) != 0) return found;
    int count;
    sessions.GetCount(out count);
    for (int i = 0; i < count; i++) {
      IKinSessionControl2 control;
      if (sessions.GetSession(i, out control) != 0) continue;
      uint pid;
      if (control.GetProcessId(out pid) != 0 || pid == 0) continue;
      if (NameOf(pid) == process) found.Add((IKinSimpleVolume)control);
    }
    return found;
  }
  /** 1 muted, 0 not muted, -1 the app has no audio session. */
  public static int GetMute(string process) {
    var volumes = Volumes(process);
    if (volumes.Count == 0) return -1;
    foreach (var v in volumes) { bool m; v.GetMute(out m); if (!m) return 0; }
    return 1;
  }
  public static void SetMute(string process, bool mute) {
    var ctx = Guid.Empty;
    foreach (var v in Volumes(process)) v.SetMute(mute, ref ctx);
  }
}
'@

# "Chrome._crx_<id>.UserData.Profile1", "Spotify.exe", "SpotifyAB.SpotifyMusic_x!Spotify" -> process name.
function Get-AudioProcess([string]$aumid) {
  $id = $aumid.ToLowerInvariant()
  # Kin registers its pages under the app id it inherited from Orca; its audio runs in Kin.exe.
  if ($id.Contains('stablyai')) { return 'kin' }
  foreach ($known in 'chrome', 'msedge', 'firefox', 'brave', 'opera', 'spotify', 'vlc') {
    if ($id.Contains($known)) { return $known }
  }
  return (($id -split '!')[-1] -replace '\.exe$', '' -split '[._]')[0]
}
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
  $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait(4000)) { throw 'timeout' }
  $task.Result
}
function AwaitBool($op) { Await $op ([bool]) }

$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

function Read-Thumb($ref) {
  if (-not $ref) { return $null }
  try {
    $stream = Await ($ref.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $net = $asStreamForRead.Invoke($null, @($stream))
    $buffer = New-Object IO.MemoryStream
    $net.CopyTo($buffer)
    $net.Dispose()
    if ($buffer.Length -eq 0 -or $buffer.Length -gt 2097152) { return $null }
    $bytes = $buffer.ToArray()
    # The stream reports no content type; read it from the first bytes.
    $type = if ($bytes[0] -eq 0x89) { 'image/png' } elseif ($bytes[0] -eq 0x52) { 'image/webp' } else { 'image/jpeg' }
    return "data:$type;base64," + [Convert]::ToBase64String($bytes)
  } catch { return $null }
}

$lastKey = ''; $lastThumbKey = ''; $thumb = $null; $lastLine = ''
# Console.In.ReadLineAsync blocks in .NET Framework; a StreamReader on the raw stream reads on a pool thread.
$stdin = New-Object IO.StreamReader([Console]::OpenStandardInput())
$pending = $stdin.ReadLineAsync()
while ($true) {
  if ($pending.IsCompleted) {
    $cmd = $pending.Result
    if ($null -eq $cmd) { break }
    $s = $manager.GetCurrentSession()
    if ($s) {
      try {
        switch ($cmd.Trim()) {
          'toggle' { $null = AwaitBool ($s.TryTogglePlayPauseAsync()) }
          'next' { $null = AwaitBool ($s.TrySkipNextAsync()) }
          'previous' { $null = AwaitBool ($s.TrySkipPreviousAsync()) }
          'mute' { [KinAudio]::SetMute((Get-AudioProcess $s.SourceAppUserModelId), $true) }
          'unmute' { [KinAudio]::SetMute((Get-AudioProcess $s.SourceAppUserModelId), $false) }
        }
      } catch {}
    }
    $pending = $stdin.ReadLineAsync()
  }
  $out = @{ kind = 'none' }
  try {
    $s = $manager.GetCurrentSession()
    if ($s) {
      $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $info = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
      $thumbKey = "$($s.SourceAppUserModelId)|$($p.Title)|$($p.Artist)"
      $muteState = try { [KinAudio]::GetMute((Get-AudioProcess $s.SourceAppUserModelId)) } catch { -1 }
      if ($thumbKey -ne $lastThumbKey) { $thumb = Read-Thumb $p.Thumbnail; $lastThumbKey = $thumbKey }
      $out = @{
        kind = 'session'; app = $s.SourceAppUserModelId; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle
        status = "$($info.PlaybackStatus)"; canNext = $info.Controls.IsNextEnabled; canPrevious = $info.Controls.IsPreviousEnabled
        canToggle = $info.Controls.IsPlayPauseToggleEnabled
        positionMs = [int64]$tl.Position.TotalMilliseconds; durationMs = [int64]$tl.EndTime.TotalMilliseconds
        updatedAt = $tl.LastUpdatedTime.ToUnixTimeMilliseconds(); thumbKey = $thumbKey
        muted = $muteState
      }
    }
  } catch { $out = @{ kind = 'error'; message = "$($_.Exception.Message)" } }
  $line = $out | ConvertTo-Json -Compress
  if ($line -ne $lastLine) {
    $lastLine = $line
    if ($out.kind -eq 'session' -and $thumb -and $out.thumbKey -ne $lastKey) {
      @{ kind = 'thumb'; thumbKey = $out.thumbKey; dataUrl = $thumb } | ConvertTo-Json -Compress | Write-Output
      $lastKey = $out.thumbKey
    }
    Write-Output $line
  }
  Start-Sleep -Milliseconds 700
}
