import { createBrowserRouter, createHashRouter, RouterProvider } from 'react-router'
import { AppProviders } from './providers/AppProviders'
import { createAppRoutes } from './routing/routes'

const createRouter = import.meta.env.DEV ? createBrowserRouter : createHashRouter
const router = createRouter(createAppRoutes())

export function App() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  )
}
