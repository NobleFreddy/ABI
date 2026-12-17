import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { Heute } from './pages/Heute'
import { Dashboard as AbiUebersicht } from './pages/Dashboard'
import { Noten } from './pages/Noten'
import { Rechner } from './pages/Rechner'
import { Simulation } from './pages/Simulation'
import { Lernplan } from './pages/Lernplan'
import { Karteikarten } from './pages/Karteikarten'
import { Quiz } from './pages/Quiz'
import { Timer } from './pages/Timer'
import { Kalender } from './pages/Kalender'
import { Aufgaben } from './pages/Aufgaben'
import { Stufe } from './pages/Stufe'
import { Einstellungen } from './pages/Einstellungen'
import { KonzertUebersicht } from './pages/konzert/Uebersicht'
import { KonzertProgramm } from './pages/konzert/Programm'
import { KonzertProben } from './pages/konzert/Proben'
import { KonzertAufgaben } from './pages/konzert/Aufgaben'
import { KonzertKasse } from './pages/konzert/Kasse'
import { KonzertMaterial } from './pages/konzert/Material'
import { KonzertLive } from './pages/konzert/Live'
import { SchuleUebersicht } from './pages/schule/Uebersicht'
import { Stundenplan } from './pages/schule/Stundenplan'
import { Hausaufgaben } from './pages/schule/Hausaufgaben'
import { Klausuren } from './pages/schule/Klausuren'
import { Fehlzeiten } from './pages/schule/Fehlzeiten'
import { Gewohnheiten } from './pages/Gewohnheiten'
import { Journal } from './pages/Journal'
import { Notizen } from './pages/Notizen'
import { Mitglieder } from './pages/Mitglieder'
import { Einladung, Login, NoAccess, Setup, Splash } from './pages/Zugang'
import { MemberApp } from './member/MemberApp'
import { MemberPreview } from './member/Preview'
import { useAuth } from './lib/auth'
import { startCloud, stopCloud } from './lib/cloud'
import { startAdmin, stopAdmin } from './lib/publish'

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/einladung/:token" element={<Einladung />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="*" element={<Gate />} />
      </Routes>
    </HashRouter>
  )
}

/** Wer darf was: abgemeldet → Anmelden, Admin → alles, Mitglied → nur Freigaben. */
function Gate() {
  const status = useAuth((s) => s.status)
  const me = useAuth((s) => s.me)
  if (status === 'loading') return <Splash />
  if (status === 'signedOut') return <Login />
  if (status === 'noAccess' || !me) return <NoAccess />
  return me.isAdmin ? <AdminApp userId={me.userId} /> : <MemberApp />
}

function AdminApp({ userId }: { userId: string }) {
  useEffect(() => {
    startCloud(userId)
    startAdmin()
    return () => {
      stopAdmin()
      stopCloud()
    }
  }, [userId])
  return (
    <Routes>
      <Route path="/vorschau/*" element={<MemberPreview />} />
      <Route path="*" element={<AdminRoutes />} />
    </Routes>
  )
}

function AdminRoutes() {
  return (
      <Layout>
        <Routes>
          <Route path="/" element={<Heute />} />
          <Route path="/kalender" element={<Kalender />} />
          <Route path="/aufgaben" element={<Aufgaben />} />
          {/* Abi */}
          <Route path="/abi" element={<AbiUebersicht />} />
          <Route path="/noten" element={<Noten />} />
          <Route path="/rechner" element={<Rechner />} />
          <Route path="/simulation" element={<Simulation />} />
          <Route path="/lernplan" element={<Lernplan />} />
          <Route path="/karteikarten" element={<Karteikarten />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/timer" element={<Timer />} />
          {/* Abikonzert */}
          <Route path="/konzert" element={<KonzertUebersicht />} />
          <Route path="/konzert/programm" element={<KonzertProgramm />} />
          <Route path="/konzert/proben" element={<KonzertProben />} />
          <Route path="/konzert/aufgaben" element={<KonzertAufgaben />} />
          <Route path="/konzert/kasse" element={<KonzertKasse />} />
          <Route path="/konzert/material" element={<KonzertMaterial />} />
          <Route path="/konzert/live" element={<KonzertLive />} />
          {/* Stufe */}
          <Route path="/stufe" element={<Stufe />} />
          {/* Schule */}
          <Route path="/schule" element={<SchuleUebersicht />} />
          <Route path="/schule/stundenplan" element={<Stundenplan />} />
          <Route path="/schule/hausaufgaben" element={<Hausaufgaben />} />
          <Route path="/schule/klausuren" element={<Klausuren />} />
          <Route path="/schule/fehlzeiten" element={<Fehlzeiten />} />
          {/* Ich */}
          <Route path="/gewohnheiten" element={<Gewohnheiten />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/notizen" element={<Notizen />} />
          <Route path="/einstellungen" element={<Einstellungen />} />
          <Route path="/mitglieder" element={<Mitglieder />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
  )
}
