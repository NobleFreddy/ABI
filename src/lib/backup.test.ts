import { describe, expect, it } from 'vitest'
import { applyBackup, buildBackup, parseBackup } from './backup'
import { defaultData, useStore } from '../store/store'
import { useCore } from '../store/core'
import { useStufe } from '../store/stufe'
import { useKonzert } from '../store/konzert'

describe('Backup', () => {
  it('Export → Import ergibt dieselben Daten in allen Bereichen', () => {
    useStore.getState().replaceAll(defaultData())
    useStore.getState().setSemester('geo', 'Q1.1', { points: 13 })
    useStore.getState().setSemesterOverride('mathe|Q2.1', 10.667)
    useCore.getState().resetAll()
    useCore.getState().addTask({ title: 'Altklausur 2024', area: 'abi', priority: 1 })
    useStufe.getState().resetAll()
    const anna = useStufe.getState().addPerson('Anna')
    useKonzert.getState().resetAll()
    useKonzert.getState().addAct({ title: 'Opener', performers: [anna] })

    const restored = parseBackup(JSON.stringify(buildBackup()))

    expect(restored.abi!.courses.find((c) => c.id === 'geo')!.semesters['Q1.1'].points).toBe(13)
    expect(restored.abi!.simulation.semesterOverrides['mathe|Q2.1']).toBe(10.667)
    expect(restored.core!.tasks[0].title).toBe('Altklausur 2024')
    expect(restored.stufe!.people[0].name).toBe('Anna')
    expect(restored.konzert!.acts[0].performers).toEqual([anna])

    useKonzert.getState().resetAll()
    applyBackup(restored)
    expect(useKonzert.getState().acts[0].title).toBe('Opener')
  })

  it('liest alte Abi-Cockpit-Backups weiterhin ein', () => {
    const old = { app: 'abi-cockpit', schema: 1, data: { courses: [], settings: { name: 'Alex' } } }
    const d = parseBackup(JSON.stringify(old))
    expect(d.abi!.settings.name).toBe('Alex')
    expect(d.abi!.settings.roundingMode).toBe('floor')
    expect(d.core).toBeUndefined()
  })

  it('lehnt fremde oder kaputte Dateien mit verständlicher Meldung ab', () => {
    expect(() => parseBackup('kein json')).toThrow(/keine gültige JSON/)
    expect(() => parseBackup(JSON.stringify({ app: 'etwas-anderes', data: {} }))).toThrow(/keine Backup-Datei/)
    expect(() => parseBackup(JSON.stringify({ app: 'abi-cockpit', schema: 1, data: {} }))).toThrow(/Kursdaten/)
    expect(() => parseBackup(JSON.stringify({ app: 'kompass', schema: 2, data: {} }))).toThrow(/keine Daten/)
  })
})
