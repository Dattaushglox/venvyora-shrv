import { lazy } from 'react'
import { Palette } from 'lucide-react'

export default {
  id: 'design',
  path: 'design',
  label: 'Design system',
  icon: Palette,
  section: 'system',
  order: 910,
  page: lazy(() => import('./DesignSystem.jsx')),
}
