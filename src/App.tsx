import { useEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import Navbar from '@/components/common/Navbar'
import WelcomeModal from '@/components/common/WelcomeModal'
import Home         from '@/pages/Home'
import Subjects     from '@/pages/Subjects'
import Quiz         from '@/pages/Quiz'
// Páginas secundarias se cargan bajo demanda para aligerar la primera carga
const Results      = lazy(() => import('@/pages/Results'))
const Stats        = lazy(() => import('@/pages/Stats'))
const Profile      = lazy(() => import('@/pages/Profile'))
const Achievements = lazy(() => import('@/pages/Achievements'))
const Settings     = lazy(() => import('@/pages/Settings'))
const Ranking      = lazy(() => import('@/pages/Ranking'))
const Admin        = lazy(() => import('@/pages/Admin'))

function Cargando() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center" role="status" aria-label="Cargando">
      <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}
import { useAppStore } from '@/context/AppStore'

// Rutas donde NO se muestra la navbar
const QUIZ_ROUTES = ['/quiz']

function AppRoutes() {
  const { pathname } = useLocation()
  const hideNav = QUIZ_ROUTES.some(r => pathname.startsWith(r))

  return (
    <>
      <WelcomeModal />
      {!hideNav && <Navbar />}
      <AnimatePresence mode="wait">
        <Suspense fallback={<Cargando />} key={pathname}>
        <Routes location={{ pathname }}>
          <Route path="/"                element={<Home />} />
          <Route path="/subjects"        element={<Subjects />} />
          <Route path="/quiz/:subject"   element={<Quiz />} />
          <Route path="/results/:id"     element={<Results />} />
          <Route path="/stats"           element={<Stats />} />
          <Route path="/profile"         element={<Profile />} />
          <Route path="/achievements"    element={<Achievements />} />
          <Route path="/settings"        element={<Settings />} />
          <Route path="/ranking"         element={<Ranking />} />
          <Route path="/admin"           element={<Admin />} />
          <Route path="*"                element={<Home />} />
        </Routes>
        </Suspense>
      </AnimatePresence>
    </>
  )
}

function ThemeSync() {
  const tema = useAppStore(s => s.config.tema)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', tema === 'dark')
  }, [tema])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeSync />
      <AppRoutes />
    </BrowserRouter>
  )
}
