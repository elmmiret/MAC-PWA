import { Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { AuthProvider } from './contexts/AuthContext';
import { queryClient } from './lib/queryClient';
import { AppLayout } from './components/layout/AppLayout';
import { useAuth } from './hooks/useAuth';
import { LoadingSkeleton } from './components/ui/QueryFeedback';
import type { ReactNode } from 'react';

const LoginPage = lazy(() => import('./pages/LoginPage').then(({ LoginPage }) => ({ default: LoginPage })));
const HomePage = lazy(() => import('./pages/HomePage').then(({ HomePage }) => ({ default: HomePage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(({ ProfilePage }) => ({ default: ProfilePage })));
const PagamentsPage = lazy(() => import('./pages/PagamentsPage').then(({ PagamentsPage }) => ({ default: PagamentsPage })));
const RankingsPage = lazy(() => import('./pages/RankingsPage').then(({ RankingsPage }) => ({ default: RankingsPage })));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage').then(({ CategoriesPage }) => ({ default: CategoriesPage })));
const QuotesConfigPage = lazy(() => import('./pages/QuotesConfigPage').then(({ QuotesConfigPage }) => ({ default: QuotesConfigPage })));
const UsuarisPage = lazy(() => import('./pages/UsuarisPage').then(({ UsuarisPage }) => ({ default: UsuarisPage })));
const RemesesPage = lazy(() => import('./pages/RemesesPage').then(({ RemesesPage }) => ({ default: RemesesPage })));
const NoticiesPage = lazy(() => import('./pages/NoticiesPage').then(({ NoticiesPage }) => ({ default: NoticiesPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(({ NotFoundPage }) => ({ default: NotFoundPage })));

function ProtectedRoute({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, isLoading, isCompletingRedirect } = useAuth();

  // Mentre es completa el retorn del redireccionament de Google no es navega:
  // una ruta nova esborraria els paràmetres de la URL i el resultat es perdria.
  if (isLoading || isCompletingRedirect) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center px-4">
        <div className="w-full">
          <LoadingSkeleton label="Comprovant la sessió…" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Un usuari que no és administrador no pot veure les seccions d'administració:
  // el portem a les notícies (la seva pàgina d'inici).
  if (adminOnly && !user.admin) {
    return <Navigate to="/noticies" replace />;
  }

  return children;
}

function HomeRedirect() {
  const { user, isAdmin, isCompletingRedirect } = useAuth();

  // Mentre es completa el retorn del redireccionament de Google no es navega:
  // una ruta nova esborraria els paràmetres de la URL i el resultat es perdria.
  if (isCompletingRedirect) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center px-4">
        <div className="w-full">
          <LoadingSkeleton label="Comprovant la sessió…" />
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  // L'inici de l'administrador és el panell; la resta d'usuaris entra a les
  // notícies del club.
  return isAdmin ? <HomePage /> : <Navigate to="/noticies" replace />;
}

function AppRouter() {
  return (
    <Suspense fallback={<div className="mx-auto flex min-h-screen max-w-3xl items-center px-4"><div className="w-full"><LoadingSkeleton label="Carregant la pàgina…" /></div></div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/perfil" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/pagaments" element={<ProtectedRoute><PagamentsPage /></ProtectedRoute>} />
          <Route path="/rankings" element={<ProtectedRoute><RankingsPage /></ProtectedRoute>} />
          <Route path="/usuaris" element={<ProtectedRoute adminOnly><UsuarisPage /></ProtectedRoute>} />
          <Route path="/categories" element={<ProtectedRoute adminOnly><CategoriesPage /></ProtectedRoute>} />
          <Route path="/quotes-config" element={<ProtectedRoute adminOnly><QuotesConfigPage /></ProtectedRoute>} />
          <Route path="/remeses" element={<ProtectedRoute adminOnly><RemesesPage /></ProtectedRoute>} />
          <Route path="/noticies" element={<ProtectedRoute><NoticiesPage /></ProtectedRoute>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
