// Windows: command lines in which nothing from a name or a launch option is read as a command, and starting
// a program as administrator (only ever on the user's click; Windows asks them as well).
import { spawn } from 'node:child_process'
import path from 'node:path'

const system = (...rest: string[]) => path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...rest)

// One argument as programs read it back (CommandLineToArgvW).
export function winArg(a: string) {
  if (/[\0\r\n]/.test(a)) throw new Error("A launch option holds a line break, so it can't be passed on.")
  return a && !/[\s"]/.test(a) ? a : `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`
}

// The line after `cmd /c`. cmd expands % even inside quotes, so what can't be passed safely is refused.
export function batchLine(file: string, args: string[]) {
  if (/["%!\r\n\0]/.test(file) || args.some(a => /["%!&|<>^\r\n\0]/.test(a)))
    throw new Error("The script's path or a launch option has characters that can't be passed to a .bat or .cmd file safely.")
  return `"${[file, ...args].map(x => `"${x}"`).join(' ')}"`
}

export const batchCommand = (file: string, args: string[]) => ({ command: system('cmd.exe'), args: ['/d', '/v:off', '/s', '/c', batchLine(file, args)] })

// A constant script: the program and its arguments arrive in environment variables, never inside it.
// Exit 2: the user said no to Windows' question.
export const ELEVATE = [
  "$ErrorActionPreference = 'Stop'",
  "try {",
  "  $o = @{ FilePath = $env:SPLURGE_FILE; WorkingDirectory = [WildcardPattern]::Escape($env:SPLURGE_DIR); Verb = 'RunAs'; PassThru = $true }",
  "  if ($env:SPLURGE_ARGS) { $o.ArgumentList = $env:SPLURGE_ARGS }",
  "  $p = Start-Process @o",
  "  if ($env:SPLURGE_WAIT) { $p.WaitForExit() }",
  "} catch {",
  "  if ($_.Exception.Message.Contains((New-Object ComponentModel.Win32Exception 1223).Message)) { exit 2 }",
  "  [Console]::Error.WriteLine($_.Exception.Message)",
  "  exit 1",
  "}",
].join('\n')

export function elevation(file: string, args: string[], wait = false) {
  return {
    command: system('WindowsPowerShell', 'v1.0', 'powershell.exe'),
    args: ['-NoProfile', '-NonInteractive', '-Command', ELEVATE],
    env: { SPLURGE_FILE: file, SPLURGE_DIR: path.win32.dirname(file), SPLURGE_ARGS: args.map(winArg).join(' '), SPLURGE_WAIT: wait ? '1' : '' },
  }
}

export type Elevated = 'done' | 'declined'
// `wait`: until the program has closed, not just started.
export function runElevated(file: string, args: string[], wait = false) {
  const c = elevation(file, args, wait)
  return new Promise<Elevated>((ok, no) => {
    const child = spawn(c.command, c.args, { env: { ...process.env, ...c.env }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let said = ''
    child.stderr!.on('data', d => { said = (said + d).slice(-500) })
    child.on('error', no)
    child.on('close', code => code === 0 ? ok('done') : code === 2 ? ok('declined') : no(new Error(`Windows couldn't start it as administrator. ${said.trim()}`.trim())))
  })
}
