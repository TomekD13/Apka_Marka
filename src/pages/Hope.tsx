import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { AppIcon } from '../components/AppNavigation'
import { BackLink } from '../components/BackLink'

export function Hope() {
  const { lang, t } = useI18n()
  return <section className="mx-auto max-w-xl">
    <BackLink to={`/${lang}`} className="mb-4">{t('nav.topics', 'Menu główne')}</BackLink>
    <div className="overflow-hidden rounded-2xl border border-slate-300 bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-100 shadow-lg dark:border-slate-700 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950"><img src={`${import.meta.env.BASE_URL}jestnadzieja-transparent-small.png`} alt="#JestNadzieja" className="block w-full" /></div>
    <p className="mt-5 text-slate-600 dark:text-slate-300">{t('hope.intro', 'Czytania, modlitwa i materiały, które pomagają dzielić się nadzieją.')}</p>

    <div className="mt-6 space-y-3">
      <Link to={`/${lang}/seria`} viewTransition className="gradient-panel flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md dark:hover:border-sky-300/60">
        <span className="rounded-xl bg-brand/10 p-3 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="lesson" className="h-7 w-7" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-slate-900 dark:text-white">Człowiek Nadziei</span><span className="mt-1 block text-sm leading-relaxed text-slate-600 dark:text-slate-300"><strong className="font-bold">{t('hope.eduTileStart', 'Nadziei można się uczyć!')}</strong> {t('hope.eduTile', 'Codzienny materiał uczy ją odkrywać i przekazywać dalej.')}</span></span>
        <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
      </Link>

      <Link to={`/${lang}/modlitwa/10dni_2027`} viewTransition className="gradient-panel flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md dark:hover:border-sky-300/60">
        <span className="rounded-xl bg-brand/10 p-3 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="prayer" className="h-7 w-7" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-slate-900 dark:text-white">{t('dni10.title', '10 Dni Modlitwy 2027')}</span><span className="mt-1 block text-sm leading-relaxed text-slate-600 dark:text-slate-300"><strong className="font-bold">{t('dni10.tileStart', 'Zaczynamy 7 stycznia 2027!')}</strong> {t('dni10.tile', 'Wszystko nowe: tu zaczyna się nadzieja. Przewodnik modlitewny na każdy z dziesięciu dni.')}</span></span>
        <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
      </Link>

      <Link to={`/${lang}/grupy-nadziei`} viewTransition className="gradient-panel flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md dark:hover:border-sky-300/60">
        <span className="rounded-xl bg-brand/10 p-3 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="group" className="h-7 w-7" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-slate-900 dark:text-white">{t('groups.title', 'Grupy Nadziei')}</span><span className="mt-1 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t('groups.tile', 'Gotowe spotkania biblijne dla grup domowych, w trzech poziomach.')}</span></span>
        <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
      </Link>

      <Link to={`/${lang}/40-dni`} viewTransition className="gradient-panel flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md dark:hover:border-sky-300/60">
        <span className="rounded-xl bg-brand/10 p-3 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="prayer" className="h-7 w-7" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-slate-900 dark:text-white">{t('pray40.title', '40 dni modlitwy')}</span><span className="mt-1 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t('hope.pray40Tile', 'Codzienna droga przez historie nadziei. Wybierz dzień z pełnej listy.')}</span></span>
        <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
      </Link>

      <Link to={`/${lang}/audiobooki`} viewTransition className="gradient-panel flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md dark:hover:border-sky-300/60">
        <span className="rounded-xl bg-brand/10 p-3 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="headphones" className="h-7 w-7" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-slate-900 dark:text-white">{t('audiobooks.title', 'Pozytywne Audio')}</span><span className="mt-1 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t('audiobooks.tile', 'Książki czytane przez lektora. Słuchaj tutaj – aplikacja zapamięta, gdzie przerwiesz.')}</span></span>
        <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
      </Link>
    </div>
  </section>
}
