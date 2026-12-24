/** "Control+Shift+Space" as "Ctrl+Shift+Space". A Mac keyboard says Option and Cmd. */
export function kinKeyLabelFor(accelerator: string, platform: string): string {
  const label = accelerator.replace(/\bControl\b/g, 'Ctrl')
  return platform === 'darwin'
    ? label.replace(/\bAlt\b/g, 'Option').replace(/\bCommand\b/g, 'Cmd')
    : label
}
