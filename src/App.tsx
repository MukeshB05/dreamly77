import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AuthProvider } from '@/contexts/AuthContext';
import { OneFlixCompanion, AdBlockNoticeModal } from '@/components/ui';
import { HomePage } from '@/pages/HomePage';
import { MoviesPage } from '@/pages/MoviesPage';
import { TVShowsPage } from '@/pages/TVShowsPage';
import {
  CategoriesPage,
  AllCategoriesPage,
  AllStudiosPage,
  AllLanguagesPage,
  AllGenresPage,
} from '@/pages/CategoriesPages';
import {
  GenrePage,
  TVGenrePage,
  LanguagePage,
  StudioPage,
  NetworkPage,
} from '@/pages/BrowseListPages';
import { MovieDetailPage, TVDetailPage } from '@/pages/DetailPages';
import { SearchPage } from '@/pages/SearchPage';
import { PlayPage } from '@/pages/PlayPage';
import { LoginPage } from '@/pages/LoginPage';
import { MyListPage } from '@/pages/MyListPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <div className="font-sans antialiased bg-background text-white min-h-screen flex flex-col">
          <Header />
          <main className="flex-1">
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
