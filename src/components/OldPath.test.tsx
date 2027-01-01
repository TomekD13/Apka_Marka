import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { OldPath } from './OldPath'

function Where() {
  const { pathname, search, hash } = useLocation()
  return <p>{pathname + search + hash}</p>
}

describe('OldPath', () => {
  it.each([
    ['/pl/lekcje-biblijne', '/pl/szkola-biblijna'],
    ['/pl/lekcje-biblijne/2027-1/2?x=1#dzien', '/pl/szkola-biblijna/2027-1/2?x=1#dzien'],
    ['/pl/lekcje-biblijne#materialy-2027-1', '/pl/szkola-biblijna#materialy-2027-1']
  ])('%s prowadzi na %s', (from, to) => {
    render(<MemoryRouter initialEntries={[from]}><Routes>
      <Route path="/:lang/lekcje-biblijne/*" element={<OldPath from="lekcje-biblijne" to="szkola-biblijna" />} />
      <Route path="*" element={<Where />} />
    </Routes></MemoryRouter>)
    expect(screen.getByText(to)).toBeTruthy()
  })
})
