import { useEffect, useState } from 'react';
import { CategoryRow } from '@/components/ui/CategoryRow';
import { CategoryGrid } from '@/components/ui/CategoryGrid';
import { AllCategoriesClient } from '@/components/ui/AllCategoriesClient';
import {
  BROWSE_CATEGORIES,
  STUDIO_CATEGORIES,
  LANGUAGE_CATEGORIES,
  GENRE_CATEGORIES,
  type CategoryItem,
} from '@/lib/categories-data';
import { fetchCachedJson, getCachedJson } from '@/lib/client-cache';
import { site_brand } from '../../config.js';

interface CategoriesData {
  browseCategories: CategoryItem[];
  studioCategories: CategoryItem[];
  languageCategories: CategoryItem[];
  genreCategories: CategoryItem[];
}

const DEFAULT_DATA: CategoriesData = {
  browseCategories: BROWSE_CATEGORIES,
  studioCategories: STUDIO_CATEGORIES,
  languageCategories: LANGUAGE_CATEGORIES,
  genreCategories: GENRE_CATEGORIES,
};

const CATEGORIES_URL = '/api/page/categories';

function useCategoriesData(): CategoriesData {
  const [data, setData] = useState<CategoriesData>(
    () => getCachedJson<CategoriesData>(CATEGORIES_URL) || DEFAULT_DATA
  );

  useEffect(() => {
    if (getCachedJson<CategoriesData>(CATEGORIES_URL)) return;
    let active = true;
    fetchCachedJson<CategoriesData>(CATEGORIES_URL, 10 * 60 * 1000).then((json) => {
      if (active && json) setData(json);
    });
    return () => {
      active = false;
    };
  }, []);

  return data;
}

export function CategoriesPage() {
  const data = useCategoriesData();
  useEffect(() => {
    document.title = `Categories | ${site_brand}`;
  }, []);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-20 space-y-10 md:space-y-12">
      <div className="px-4 md:px-8 lg:px-12">
        <div className="relative max-w-4xl">
          <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative z-10 space-y-2">
            <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight">Categories</h1>
            <p className="text-base md:text-lg text-white/60 font-medium">
              Studios, languages, genres and more — pick a lane.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-10 md:space-y-14">
        <CategoryRow title="Browse" items={data.browseCategories} viewAllHref="/categories/all" />
        <CategoryRow title="Studios" items={data.studioCategories} viewAllHref="/categories/all/studios" />
        <CategoryRow title="Popular Languages" items={data.languageCategories} viewAllHref="/categories/all/languages" />
        <CategoryRow title="Popular Genres" items={data.genreCategories} viewAllHref="/categories/all/genres" />
      </div>
    </div>
  );
}

export function AllCategoriesPage() {
  const data = useCategoriesData();
  useEffect(() => {
    document.title = `All Categories | ${site_brand}`;
  }, []);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-20">
      <div className="px-4 md:px-8 lg:px-12">
        <AllCategoriesClient initialData={data} />
      </div>
    </div>
  );
}

export function AllStudiosPage() {
  const { studioCategories } = useCategoriesData();
  useEffect(() => {
    document.title = `Studios & Networks | ${site_brand}`;
  }, []);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-20">
      <div className="px-4 md:px-8 lg:px-12">
        <CategoryGrid
          title="Studios & Networks"
          subtitle="Explore blockbusters and series produced by top studios and streaming providers"
          items={studioCategories}
          searchPlaceholder="Search studios (e.g., Netflix, Disney+, Marvel)..."
        />
      </div>
    </div>
  );
}

export function AllLanguagesPage() {
  const { languageCategories } = useCategoriesData();
  useEffect(() => {
    document.title = `Popular Languages | ${site_brand}`;
  }, []);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-20">
      <div className="px-4 md:px-8 lg:px-12">
        <CategoryGrid
          title="Popular Languages"
          subtitle="Explore cinema and shows in Indian regional and global languages"
          items={languageCategories}
          searchPlaceholder="Search languages (e.g., Hindi, Telugu, Korean)..."
        />
      </div>
    </div>
  );
}

export function AllGenresPage() {
  const { genreCategories } = useCategoriesData();
  useEffect(() => {
    document.title = `Popular Genres | ${site_brand}`;
  }, []);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-20">
      <div className="px-4 md:px-8 lg:px-12">
        <CategoryGrid
          title="Popular Genres"
          subtitle="Explore all movie and TV genres across every theme and mood"
          items={genreCategories}
          searchPlaceholder="Search genres (e.g., Action, Sci-Fi, Horror)..."
        />
      </div>
    </div>
  );
}
