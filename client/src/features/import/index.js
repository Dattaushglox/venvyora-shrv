import { lazy } from 'react'
import { UploadCloud } from 'lucide-react'

export default {
  disabled: true, // finance-tracker screen, off for the startup-validation build
  id: 'import',
  path: 'import',
  label: 'Import',
  icon: UploadCloud,
  section: 'workspace',
  order: 40,
  page: lazy(() => import('./Import.jsx')),
}
