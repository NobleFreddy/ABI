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

export function App() {
  return (
    <HashRouter>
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </HashRouter>
  )
}
