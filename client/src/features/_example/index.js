import { lazy } from 'react'
import { Box } from 'lucide-react'

/*
 * Copy this folder to start a feature:  cp -r _example my-feature
 * Then change id / path / label / icon / order and delete `disabled`.
 * It appears in the sidebar and router automatically. No shared file to edit.
 *
 *   id        unique, kebab-case; also the folder name
 *   path      URL under /app ('' = /app itself)
 *   label     sidebar text and page title
 *   icon      any lucide-react icon
 *   section   'workspace' (main menu) or 'system' (bottom menu)
 *   order     sidebar position; leave gaps of 10
 *   nav       false = routable but hidden from the sidebar
 *   page      lazy(() => import('./YourPage.jsx'))
 */
export default {
  disabled: true, // remove this line to switch the feature on
  id: 'example',
  path: 'example',
  label: 'Example',
  icon: Box,
  section: 'workspace',
  order: 999,
  page: lazy(() => import('./ExamplePage.jsx')),
}
