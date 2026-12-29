import { Toast } from '../../ui'
import { useToasts } from '../../core/useToasts'

// Installs started from a website's "Mod Manager Download" link can finish on any page, so they report here.
export function ModToast() {
  const msg = useToasts().modToast
  if (!msg) return null
  return <div className="p-mod-toast"><Toast>{msg}</Toast></div>
}
