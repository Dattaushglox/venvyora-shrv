import { lazy } from 'react'
import { UsersRound } from 'lucide-react'

export default {
  id: 'panel',
  path: 'panel',
  label: 'Customer panel',
  icon: UsersRound,
  section: 'workspace',
  order: 25,
  page: lazy(() => import('./Panel.jsx')),
}
