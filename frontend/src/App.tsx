import { createBrowserRouter, RouterProvider } from 'react-router';
import { VitrinaCartPage, VitrinaLayout, VitrinaProductPage } from './features/vitrina/VitrinaPages';
import { useApplyPreferences } from './hooks/useApplyPreferences';
import { useGuideSync } from './features/floating-guide/useGuideSync';
import { MainLayout } from './layouts/MainLayout';
import { AccessibilityPage } from './pages/AccessibilityPage';
import { ComparePage } from './pages/ComparePage';
import { ExplorePage } from './pages/ExplorePage';
import { GuidePage, GuideWindowPage } from './pages/GuidePage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { SafetyPage } from './pages/SafetyPage';

function GuideWindowShell() {
  useApplyPreferences();
  useGuideSync();
  return <GuideWindowPage />;
}

export const routes = [
  {
    path: '/',
    element: <MainLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'explorar', element: <ExplorePage /> },
      { path: 'comparar', element: <ComparePage /> },
      { path: 'comprar-seguro', element: <SafetyPage /> },
      { path: 'accesibilidad', element: <AccessibilityPage /> },
      { path: 'guia', element: <GuidePage /> },
      { path: 'privacidad', element: <PrivacyPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '/guia-ventana', element: <GuideWindowShell /> },
  {
    path: '/vitrina',
    element: <VitrinaLayout />,
    children: [
      { path: 'p/:id', element: <VitrinaProductPage /> },
      { path: 'carro', element: <VitrinaCartPage /> },
    ],
  },
];

const router = createBrowserRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}
