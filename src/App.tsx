import { useEffect } from 'react'
import { createBrowserRouter, Navigate, Outlet, useLocation, useParams, type RouteObject } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { I18nProvider } from './i18n'
import { PlaceProvider } from './place'
import { ThemeProvider } from './theme'
import { AppNavigation } from './components/AppNavigation'
import { AddNoteFab } from './components/AddNoteFab'
import { PlanBar } from './components/PlanBar'
import { SelectionNote } from './components/SelectionNote'
import { HighlightOnArrival } from './components/NoteSource'
import { usePinchFontScale } from './components/FontScale'
import { LangGate } from './pages/LangGate'
import { Home } from './pages/Home'
import { CategoryPage } from './pages/CategoryPage'
import { SearchPage } from './pages/SearchPage'
import { Reader } from './pages/Reader'
import { About } from './pages/About'
import { Flashcards } from './pages/Flashcards'
import { Occasions } from './pages/Occasions'
import { SongsPage, SongPage } from './pages/Songs'
import { Notes, NoteEdit } from './pages/Notes'
import { Prayers } from './pages/Prayers'
import { Dni10Page, Dni10DayPage } from './pages/Dni10'
import { PrayerTexts } from './pages/PrayerTexts'
import { TimelineRules } from './pages/TimelineRules'
import { PrayerMusic } from './pages/PrayerMusic'
import { MusicMiniBar } from './components/MusicMiniBar'
import { AudiobookMiniBar } from './components/AudiobookMiniBar'
import { Pray40, Pray40DayPage } from './pages/Pray40'
import { Edu, EduItemPage } from './pages/Edu'
import { Groups, GroupItemPage } from './pages/Groups'
import { Account } from './pages/Account'
import { BibleBookmarksPage, BibleChapterPage, BiblePage } from './pages/Bible'
import { BibleSearchPage } from './pages/BibleSearch'
import { BibleModulesPage } from './pages/BibleModules'
import { Hope } from './pages/Hope'
import { AudiobookPage, Audiobooks } from './pages/Audiobooks'
import { Downloads } from './pages/Downloads'
import { Settings } from './pages/Settings'
import { Contact } from './pages/Contact'
import { BibleHub, BibleStudies, PrayerHub, SongsHub } from './pages/SectionHubs'
import { BibleLessons, SabbathExtraPage } from './pages/BibleLessons'
import { OldPath } from './components/OldPath'
import { Favorites } from './pages/Favorites'
import { ReadingPlanSetup, ReadingPlanView, ReadingPlansPage } from './pages/ReadingPlans'
import { BETA } from './lib/beta'
import { initAppInstall } from './lib/installApp'
import { trackPageView } from './lib/analytics'
import { bootAccount } from './lib/accountGate'

registerSW({ immediate: true })
initAppInstall()
bootAccount()

function LangLayout() {
  const { lang = 'pl' } = useParams()
  const location = useLocation()
  // szczypanie dwoma palcami w tresci do czytania zmienia wielkosc tekstu
  usePinchFontScale()
  useEffect(() => {
    trackPageView(location.pathname)
  }, [location.pathname])
  return (
    <ThemeProvider>
      <I18nProvider lang={lang} sections={SECTIONS}>
        <PlaceProvider>
          <div className="min-h-full flex flex-col">
            <AppNavigation />
            <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 pb-24">
              <Outlet />
            </main>
            <PlanBar />
            <MusicMiniBar />
            <AudiobookMiniBar />
            <AddNoteFab />
            <SelectionNote />
            {BETA && <HighlightOnArrival />}
          </div>
        </PlaceProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}

const langRoutes: RouteObject[] = [
  { index: true, element: <Home /> },
  { path: 'c/:category', element: <CategoryPage /> },
  { path: 'search', element: <SearchPage /> },
  { path: 's/:id', element: <Reader /> },
  { path: 'about', element: <About /> },
  { path: 'biblia', element: <BibleHub /> },
  { path: 'biblia/czytaj', element: <BiblePage /> },
  { path: 'biblia/szukaj', element: <BibleSearchPage /> },
  { path: 'biblia/zakladki', element: <BibleBookmarksPage /> },
  { path: 'biblia/przeklady', element: <BibleModulesPage /> },
  // plany czytania - na razie tylko beta
  ...(BETA
    ? [
        { path: 'biblia/plany', element: <ReadingPlansPage /> },
        { path: 'biblia/plany/nowy/:planId', element: <ReadingPlanSetup /> },
        { path: 'biblia/plany/moje/:id', element: <ReadingPlanView /> },
        { path: 'ulubione', element: <Favorites /> },
        { path: 'instalacja', element: <Settings installOnly /> },
      ]
    : []),
  { path: 'biblia/:book/:chapter', element: <BibleChapterPage /> },
  { path: 'fiszki', element: <Flashcards /> },
  { path: 'okazje', element: <Occasions /> },
  { path: 'spiewnik', element: <SongsPage collection="hymnal" /> },
  { path: 'spiewnik/:nr', element: <SongPage collection="hymnal" /> },
  { path: 'piesni-mlodziezowe', element: <SongsPage collection="youth" /> },
  { path: 'piesni-mlodziezowe/:nr', element: <SongPage collection="youth" /> },
  { path: 'piesni', element: <SongsHub /> },
  { path: 'modlitwa', element: <PrayerHub /> },
  { path: 'modlitwa/teksty', element: <PrayerTexts /> },
  { path: 'modlitwa/muzyka', element: <PrayerMusic /> },
  { path: 'modlitwa/10dni_2027', element: <Dni10Page /> },
  { path: 'modlitwa/10dni_2027/:day', element: <Dni10DayPage /> },
  { path: 'modlitwy', element: <Prayers /> },
  { path: '40-dni', element: <Pray40 /> },
  { path: '40-dni/:day', element: <Pray40DayPage /> },
  // Czlowiek Nadziei od 2026-11-20 pod /seria (decyzja autora); stare /edukacja zostaje
  // jako przekierowanie - linki w telefonach, ulubione z zapisana sciezka, udostepnienia
  { path: 'seria', element: <Edu /> },
  { path: 'seria/:nr', element: <EduItemPage /> },
  { path: 'edukacja', element: <OldEduPath /> },
  { path: 'edukacja/:nr', element: <OldEduPath /> },
  { path: 'grupy-nadziei', element: <Groups /> },
  { path: 'grupy-nadziei/:id', element: <GroupItemPage /> },
  // krotsze adresy od 2027-01-01 (decyzja Marka); stare zostaja jako przekierowania
  { path: 'poznaj-biblie', element: <BibleStudies /> },
  { path: 'szkola-biblijna', element: <BibleLessons /> },
  { path: 'szkola-biblijna/:quarter/:id', element: <SabbathExtraPage /> },
  { path: 'poznaj-boga-i-biblie', element: <OldPath from="poznaj-boga-i-biblie" to="poznaj-biblie" /> },
  { path: 'lekcje-biblijne/*', element: <OldPath from="lekcje-biblijne" to="szkola-biblijna" /> },
  { path: 'jest-nadzieja', element: <Hope /> },
  // audiobooki Pozytywnego Audio (2026-12-01) - nagrania z ich serwera, odtwarzacz nasz
  { path: 'audiobooki', element: <Audiobooks /> },
  { path: 'audiobooki/:slug', element: <AudiobookPage /> },
  // pobrane na telefon: audiobooki i muzyka do modlitwy, z usuwaniem (2026-12-11)
  { path: 'pobrane', element: <Downloads /> },
  { path: 'ustawienia', element: <Settings /> },
  { path: 'kontakt', element: <Contact /> },
  // zasady gry „Biblijny Timeline” – kod QR z karty z instrukcją, bez linku w menu (2026-11-19)
  { path: 'biblijnytimeline', element: <TimelineRules /> },
  { path: 'konto', element: <Account /> },
  { path: 'notatki', element: <Notes /> },
  { path: 'notatki/:id', element: <NoteEdit /> },
  // nieznany adres: przy zlym kodzie jezyka (/edukacja/3) I18nProvider najpierw przekieruje
  // pod /pl/..., przy dobrym - strona glowna zamiast pustego bledu routera
  { path: '*', element: <ToHome /> }
]

/** /pl/edukacja[/:nr][?sluchaj] -> /pl/seria[/:nr][?sluchaj] */
function OldEduPath() {
  const { lang = 'pl', nr } = useParams()
  const { search } = useLocation()
  return <Navigate to={`/${lang}/seria${nr ? `/${nr}` : ''}${search}`} replace />
}

function ToHome() {
  const { lang = 'pl' } = useParams()
  return <Navigate to={`/${lang}`} replace />
}

// pierwsze czlony tras (biblia, edukacja, 40-dni...) - po nich I18nProvider poznaje
// adres bez kodu jezyka, np. /edukacja/edukacja zbudowane z menu na /edukacja
const SECTIONS = [...new Set(langRoutes.map((r) => r.path?.split('/')[0] ?? '').filter((s) => /^[a-z0-9-]+$/i.test(s)))]

export const router = createBrowserRouter(
  [
    { path: '/', element: <LangGate /> },
    { path: '/:lang', element: <LangLayout />, children: langRoutes }
  ],
  { basename: import.meta.env.BASE_URL }
)
