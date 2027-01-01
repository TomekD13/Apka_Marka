import { Navigate, useLocation } from 'react-router-dom'

/** Dawny adres działu: ta sama podstrona pod nową nazwą, z zapytaniem i kotwicą. */
export function OldPath({ from, to }: { from: string; to: string }) {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={`${pathname.replace(`/${from}`, `/${to}`)}${search}${hash}`} replace />
}
