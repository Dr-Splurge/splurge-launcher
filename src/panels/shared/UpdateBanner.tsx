import { Button, Icon, Progress } from '../../ui'
import { useUpdate } from '../../core/useUpdate'

// Mount once, in the frame: mounting it asks for the update check.
export function UpdateBanner() {
  const { state, version, percent, error, download, restart, dismiss } = useUpdate()
  if (state === 'idle') return null
  return (
    <div className="p-update-banner flex items-center gap-3 px-4 py-2">
      <Icon name="downloads" />
      {state === 'available' && <>
        <span className="flex-1">Version <strong>{version}</strong> is available!</span>
        <Button kind="main" size="small" onClick={download}>Update</Button>
        <Button kind="quiet" size="small" onClick={dismiss}>Later</Button>
      </>}
      {state === 'downloading' && <>
        <span className="flex-1">Downloading update... {percent}%</span>
        <Progress value={percent / 100} label="Update" className="w-32" />
      </>}
      {state === 'ready' && <>
        <span className="flex-1">Update ready! Restart to install.</span>
        <Button kind="main" size="small" onClick={restart}>Restart Now</Button>
        <Button kind="quiet" size="small" onClick={dismiss}>Later</Button>
      </>}
      {state === 'error' && <>
        <span className="flex-1">Update failed{error ? `: ${error}` : ''}</span>
        <Button kind="quiet" size="small" onClick={dismiss}>Dismiss</Button>
      </>}
    </div>
  )
}
