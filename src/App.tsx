import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AuthProvider } from '@/contexts/AuthContext';
import { OneFlixCompanion, AdBlockNoticeModal } from '@/components/ui';
import { HomePage } from '@/pages/HomePage';

const MoviesPage = lazy(() => import('@/pages/MoviesPage').then((m) => ({ default: m.MoviesPage })));
const TVShowsPage = lazy(() => import('@/pages/TVShowsPage').then((m) => ({ default: m.TVShowsPage })));
const CategoriesPage = lazy(() => import('@/pages/CategoriesPages').then((m) => ({ default: m.CategoriesPage })));
const AllCategoriesPage = lazy(() => import('@/pages/CategoriesPages').then((m) => ({ default: m.AllCategoriesPage })));
const AllStudiosPage = lazy(() => import('@/pages/CategoriesPages').then((m) => ({ default: m.AllStudiosPage })));
const AllLanguagesPage = lazy(() => import('@/pages/CategoriesPages').then((m) => ({ default: m.AllLanguagesPage })));
const AllGenresPage = lazy(() => import('@/pages/CategoriesPages').then((m) => ({ default: m.AllGenresPage })));
const GenrePage = lazy(() => import('@/pages/BrowseListPages').then((m) => ({ default: m.GenrePage })));
const TVGenrePage = lazy(() => import('@/pages/BrowseListPages').then((m) => ({ default: m.TVGenrePage })));
const LanguagePage = lazy(() => import('@/pages/BrowseListPages').then((m) => ({ default: m.LanguagePage })));
const StudioPage = lazy(() => import('@/pages/BrowseListPages').then((m) => ({ default: m.StudioPage })));
const NetworkPage = lazy(() => import('@/pages/BrowseListPages').then((m) => ({ default: m.NetworkPage })));
const MovieDetailPage = lazy(() => import('@/pages/DetailPages').then((m) => ({ default: m.MovieDetailPage })));
const TVDetailPage = lazy(() => import('@/pages/DetailPages').then((m) => ({ default: m.TVDetailPage })));
const SearchPage = lazy(() => import('@/pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const PlayPage = lazy(() => import('@/pages/PlayPage').then((m) => ({ default: m.PlayPage })));
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const MyListPage = lazy(() => import('@/pages/MyListPage').then((m) => ({ default: m.MyListPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

function PageFallback() {
  return <div className="min-h-screen bg-black" />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <div className="font-sans antialiased bg-background text-white min-h-screen flex flex-col">
          <Header />
          <main className="flex-1">
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/movie" element={<MoviesPage />} />
                <Route path="/movie/:id" element={<MovieDetailPage />} />
                <Route path="/tv" element={<TVShowsPage />} />
                <Route path="/tv/genre/:id" element={<TVGenrePage />} />
                <Route path="/tv/:id" element={<TVDetailPage />} />
                <Route path="/genre/:id" element={<GenrePage />} />
                <Route path="/language/:code" element={<LanguagePage />} />
                <Route path="/studio/:id" element={<StudioPage />} />
                <Route path="/network/:id" element={<NetworkPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/categories/all" element={<AllCategoriesPage />} />
                <Route path="/categories/all/studios" element={<AllStudiosPage />} />
                <Route path="/categories/all/languages" element={<AllLanguagesPage />} />
                <Route path="/categories/all/genres" element={<AllGenresPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/play" element={<PlayPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/my-list" element={<MyListPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </main>
          <Footer />
          <OneFlixCompanion />
          <AdBlockNoticeModal />
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
