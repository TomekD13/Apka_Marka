/**
 * Jeden glos naraz: muzyka do modlitwy (lib/prayerMusic.ts) i audiobooki (lib/audiobook.ts) maja osobne
 * odtwarzacze, ale nie moga grac jednoczesnie. Kto zaczyna grac, wola claimAudio(), a pozostali dostaja
 * sygnal, zeby sie zatrzymac. Osobny modul, zeby oba odtwarzacze nie importowaly sie nawzajem.
 */
export type AudioOwner = 'music' | 'book'

const releasers = new Map<AudioOwner, () => void>()

export function onAudioRelease(owner: AudioOwner, fn: () => void) {
  releasers.set(owner, fn)
}

export function claimAudio(owner: AudioOwner) {
  releasers.forEach((fn, o) => {
    if (o !== owner) fn()
  })
}
