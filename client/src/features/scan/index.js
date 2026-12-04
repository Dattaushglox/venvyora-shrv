import { lazy } from 'react'
import { ScanLine } from 'lucide-react'

export default {
  disabled: true, // finance-tracker screen, off for the startup-validation build
  id: 'scan',
  path: 'scan',
  label: 'Scan receipt',
  icon: ScanLine,
  section: 'workspace',
  order: 50,
  page: lazy(() => import('./Scan.jsx')),
}
