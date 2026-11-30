import { useState } from 'react'
import { TIPI, STATI } from './config'

const EMPTY = {
  nome: '', cognome: '', email: '', matricola: '', tipo: 'magistrale', stato: 'attivo',
  corsoDiStudio: '', argomento: '', correlatori: '', dataInizio: '', dataFinePrevista: '', note: '',
}

export default function StudentForm({ initial, onSave, onCancel, saving }) {
  const [s, setS] = useState({ ...EMPTY, ...(initial || {}) })
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value })

  const submit = (e) => {
    e.preventDefault()
    onSave({ ...s, nome: s.nome.trim(), cognome: s.cognome.trim(), email: s.email.trim() })
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <form className="modal" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h2>{initial ? 'Modifica studente' : 'Nuovo studente'}</h2>
        <div className="grid">
          <label>Nome *<input required value={s.nome} onChange={set('nome')} autoFocus /></label>
          <label>Cognome *<input required value={s.cognome} onChange={set('cognome')} /></label>
          <label>Email<input type="email" value={s.email} onChange={set('email')} /></label>
          <label>Matricola<input value={s.matricola} onChange={set('matricola')} /></label>
          <label>Tipo *
            <select value={s.tipo} onChange={set('tipo')}>
              {TIPI.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label>Stato
            <select value={s.stato} onChange={set('stato')}>
              {STATI.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="wide">Corso di studio / Dottorato<input value={s.corsoDiStudio} onChange={set('corsoDiStudio')} /></label>
          <label className="wide">Argomento / titolo provvisorio<input value={s.argomento} onChange={set('argomento')} /></label>
          <label className="wide">Correlatori / co-supervisori<input value={s.correlatori} onChange={set('correlatori')} /></label>
          <label>Data inizio<input type="date" value={s.dataInizio} onChange={set('dataInizio')} /></label>
          <label>Fine prevista<input type="date" value={s.dataFinePrevista} onChange={set('dataFinePrevista')} /></label>
          <label className="wide">Note<textarea rows={4} value={s.note} onChange={set('note')} /></label>
        </div>
        <div className="actions">
          <button type="button" className="secondary" onClick={onCancel} disabled={saving}>Annulla</button>
          <button type="submit" disabled={saving}>{saving ? 'Salvataggio…' : 'Salva'}</button>
        </div>
      </form>
    </div>
  )
}
