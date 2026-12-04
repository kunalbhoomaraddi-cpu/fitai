import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import { Logo, PageSkeleton } from './components/ui'
import ConsentGate from './components/ConsentGate'
import Login from './pages/Login/Login'
import Register from './pages/Register/Register'
import VerifyEmail from './pages/VerifyEmail/VerifyEmail'
import ForgotPassword from './pages/ForgotPassword/ForgotPassword'

const Landing = lazy(() => import('./pages/Landing/Landing'))
const Onboarding = lazy(() => import('./pages/Onboarding/Onboarding'))
const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard'))
const Buddies = lazy(() => import('./pages/Buddies/Buddies'))
const AICoach = lazy(() => import('./pages/AICoach/AICoach'))
const DietPlanner = lazy(() => import('./pages/DietPlanner/DietPlanner'))
const WorkoutPlanner = lazy(() => import('./pages/WorkoutPlanner/WorkoutPlanner'))
const NutritionTracker = lazy(() => import('./pages/NutritionTracker/NutritionTracker'))
const ProgressTracker = lazy(() => import('./pages/ProgressTracker/ProgressTracker'))
const ProgressPhotos = lazy(() => import('./pages/ProgressPhotos/ProgressPhotos'))
const Checkins = lazy(() => import('./pages/Checkins/Checkins'))
const Settings = lazy(() => import('./pages/Settings/Settings'))
const Timer = lazy(() => import('./pages/Timer/Timer'))
const Report = lazy(() => import('./pages/Report/Report'))
const Privacy = lazy(() => import('./pages/Legal/Legal').then(m => ({ default: m.Privacy })))
const Terms = lazy(() => import('./pages/Legal/Legal').then(m => ({ default: m.Terms })))

function Splash() {
  return <div className="flex min-h-screen items-center justify-center"><div className="animate-pulse"><Logo /></div></div>
}

function Protected({ children, needsProfile = true }: { children: ReactNode; needsProfile?: boolean }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Splash />
  if (!user) {
    // Keep a buddy invite code through sign-in or sign-up (the Buddies page picks it up)
    const code = loc.pathname === '/buddies' ? new URLSearchParams(loc.search).get('code') : null
    if (code) { try { sessionStorage.setItem('fitai.buddy-code', code) } catch { /* storage blocked */ } }
    return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  }
  if (!user.email_verified) return <Navigate to="/verify-email" replace />
  if (needsProfile && !user.onboarding_complete) return <Navigate to="/onboarding" replace />
  return <>{children}<ConsentGate /></>
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (user) return <Navigate to={!user.email_verified ? '/verify-email' : user.onboarding_complete ? '/dashboard' : '/onboarding'} replace />
  return <>{children}</>
}

function VerifyRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  if (user.email_verified) return <Navigate to={user.onboarding_complete ? '/dashboard' : '/onboarding'} replace />
  return <VerifyEmail />
}

export default function App() {
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        {/* The landing page always opens first; signed-in users see "Open dashboard" on it instead of sign-up buttons. */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
        <Route path="/verify-email" element={<VerifyRoute />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/onboarding" element={<Protected needsProfile={false}><Onboarding /></Protected>} />
        <Route path="/report" element={<Protected><Report /></Protected>} />
        <Route element={<Protected><AppLayout /></Protected>}>
          <Route path="/dashboard" element={<Suspense fallback={<PageSkeleton />}><Dashboard /></Suspense>} />
          <Route path="/coach" element={<Suspense fallback={<PageSkeleton />}><AICoach /></Suspense>} />
          <Route path="/diet" element={<Suspense fallback={<PageSkeleton />}><DietPlanner /></Suspense>} />
          <Route path="/workouts" element={<Suspense fallback={<PageSkeleton />}><WorkoutPlanner /></Suspense>} />
          <Route path="/timer" element={<Suspense fallback={<PageSkeleton />}><Timer /></Suspense>} />
          <Route path="/nutrition" element={<Suspense fallback={<PageSkeleton />}><NutritionTracker /></Suspense>} />
          <Route path="/progress" element={<Suspense fallback={<PageSkeleton />}><ProgressTracker /></Suspense>} />
          <Route path="/photos" element={<Suspense fallback={<PageSkeleton />}><ProgressPhotos /></Suspense>} />
          <Route path="/checkins" element={<Suspense fallback={<PageSkeleton />}><Checkins /></Suspense>} />
          <Route path="/buddies" element={<Suspense fallback={<PageSkeleton />}><Buddies /></Suspense>} />
          <Route path="/settings" element={<Suspense fallback={<PageSkeleton />}><Settings /></Suspense>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
